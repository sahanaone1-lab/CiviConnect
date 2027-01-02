from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException, Response
from httpx import ReadTimeout

from app import api


class LoginTests(TestCase):
    def setUp(self):
        self.profile = dict(
            id="officer",
            email="staff@example.test",
            role="authority",
            department_id="roads",
            is_active=True,
            deleted_at=None,
        )
        admin = self.enterContext(patch.object(api, "get_supabase_admin_client"))()
        query = admin.table.return_value.select.return_value.eq.return_value
        query.maybe_single.return_value.execute.return_value.data = self.profile
        client = self.enterContext(patch.object(api, "auth_client"))()
        self.authenticate = client.auth.sign_in_with_password
        self.authenticate.return_value = SimpleNamespace(
            user=SimpleNamespace(id="officer"),
            session=SimpleNamespace(access_token="access", refresh_token="refresh"),
        )
        self.feed = self.enterContext(patch.object(api, "_feed_state"))
        self.cache = self.enterContext(patch.object(api.perf.sessions, "put"))
        self.response = Response()
        self.body = api.Login(username="staff", password="test", includeState=True)

    def test_combined_login_preserves_department_scope(self):
        self.feed.return_value = {"issues": []}
        result = api.login(self.body, self.response)
        self.assertEqual(
            result, {"ok": True, "authority": True, "state": {"issues": []}}
        )
        scope = self.feed.call_args.args[0]
        self.assertEqual(scope["profile"]["department_id"], "roads")
        self.assertNotIn("email", scope["profile"])
        self.assertTrue(scope["staff"])
        self.assertFalse(scope["supervisor"])
        self.assertEqual(self.cache.call_args.args[1], scope)
        self.assertEqual(len(self.response.headers.getlist("set-cookie")), 2)

    def test_inactive_account(self):
        self.profile["is_active"] = False
        with self.assertRaises(HTTPException) as exc:
            api.login(self.body, self.response)
        self.assertEqual(exc.exception.status_code, 401)
        self.authenticate.assert_not_called()
        self.feed.assert_not_called()

    def test_mismatched_identity_never_gets_feed_or_cookies(self):
        self.authenticate.return_value.user.id = "other"
        with self.assertRaises(HTTPException) as exc:
            api.login(self.body, self.response)
        self.assertEqual(exc.exception.status_code, 401)
        self.assertNotIn("set-cookie", self.response.headers)
        self.cache.assert_not_called()
        self.feed.assert_not_called()

    def test_legacy_login(self):
        self.body.includeState = False
        self.assertEqual(
            api.login(self.body, self.response), {"ok": True, "authority": True}
        )
        self.feed.assert_not_called()

    def test_feed_timeout_keeps_session(self):
        self.feed.side_effect = ReadTimeout("unavailable")
        self.assertEqual(
            api.login(self.body, self.response), {"ok": True, "authority": True}
        )
        self.assertIn("set-cookie", self.response.headers)
