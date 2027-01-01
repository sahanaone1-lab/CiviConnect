"""Offline checks for the Vercel -> Render boundary and private media."""
import os
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException, Response
from fastapi.testclient import TestClient

from app import api, communication, media
from app.core import config
from app.main import app, origins
from app.services import s3_storage as s3


class DeploymentTests(TestCase):
    def test_production_requires_explicit_configuration(self):
        env = dict(RENDER="true", SUPABASE_URL="https://example.supabase.co",
                   SUPABASE_ANON_KEY="anon", SUPABASE_SERVICE_ROLE_KEY="private",
                   AWS_REGION="ap-south-1", AWS_S3_BUCKET_NAME="test-bucket",
                   AWS_ACCESS_KEY_ID="test", AWS_SECRET_ACCESS_KEY="test",
                   AWS_CLOUDFRONT_DOMAIN="example.cloudfront.net")
        with patch.dict(os.environ, env, clear=True):
            with self.assertRaisesRegex(RuntimeError, "IDENTITY_HASH_SECRET"):
                config.validate_production()
            os.environ["IDENTITY_HASH_SECRET"] = "x" * 48
            config.validate_production()
            self.assertTrue(config.secure_cookies())
            for bad in ("", "*", "https://*.vercel.app", "http://site.test", "https://site.test/path"):
                os.environ["CORS_ORIGINS"] = bad
                with self.assertRaises(RuntimeError):
                    config.allowed_origins()
            os.environ["CORS_ORIGINS"] = "https://site.vercel.app/, http://localhost:5173"
            self.assertEqual(config.allowed_origins(), ["https://site.vercel.app", "http://localhost:5173"])
            os.environ["AWS_REGION"] = "us-east-1"
            with self.assertRaisesRegex(RuntimeError, "ap-south-1"):
                config.validate_production()

    def test_health_preflight_and_csrf(self):
        with TestClient(app) as c:
            res = c.get("/health")
            self.assertEqual(res.json()["status"], "ok")
            self.assertEqual(res.headers["cache-control"], "no-store")
            headers = {"Origin": origins[0], "Access-Control-Request-Method": "POST",
                       "Access-Control-Request-Headers": "content-type,x-civic"}
            preflight = c.options("/api/logout", headers=headers)
            self.assertEqual(preflight.status_code, 200)
            self.assertEqual(preflight.headers["access-control-allow-origin"], origins[0])
            self.assertEqual(preflight.headers["access-control-allow-credentials"], "true")
            self.assertEqual(c.post("/api/logout", json={}, headers={"Origin": origins[0]}).status_code, 403)
            headers["Origin"] = "https://untrusted.invalid"
            self.assertEqual(c.options("/api/logout", headers=headers).status_code, 400)
            headers["X-Civic"] = "1"
            self.assertEqual(c.post("/api/logout", json={}, headers=headers).status_code, 403)

    def test_proxy_chunked_post_limits(self):
        headers = {"X-Civic": "1", "Content-Type": "application/json"}
        with TestClient(app, headers=headers) as client:
            valid = client.post("/api/login", content=iter([b"{", b"}"]))
            self.assertEqual(valid.status_code, 422)  # Reached the login schema.
            large = client.post("/api/login", content=iter([b"a" * 16384, b"b"]))
            self.assertEqual(large.status_code, 413)
            self.assertEqual(client.post("/api/login", content=b"a" * 16385).status_code, 413)

    def test_production_login_and_logout_cookies(self):
        headers = {"Origin": origins[0], "X-Civic": "1"}
        with (TestClient(app, base_url="https://site.test", headers=headers) as c,
              patch.dict(os.environ, APP_ENV="production", IDENTITY_HASH_SECRET="a" * 32),
              patch.object(api, "get_supabase_admin_client") as admin,
              patch.object(api, "get_supabase_user_client"),
              patch.object(api, "auth_client") as auth):
            query = admin.return_value.table.return_value.select.return_value.eq.return_value
            query.maybe_single.return_value.execute.return_value.data = {
                "email": "user@example.test", "role": "citizen"}
            session = auth.return_value.auth.sign_in_with_password.return_value.session
            session.access_token, session.refresh_token = "abc", "def"
            login = c.post("/api/login", json={"username": "citizen", "password": "demo", "remember": True})
            self.assertEqual(login.status_code, 200)
            self.assertEqual(c.cookies.get("civic_at"), "abc")
            self.assertEqual(c.cookies.get("civic_rt"), "def")
            logout = c.post("/api/logout", json={})
            self.assertEqual(logout.status_code, 200)
            self.assertFalse(c.cookies)
            for res in (login, logout):
                cookies = res.headers.get_list("set-cookie")
                self.assertEqual(len(cookies), 2)
                for cookie in cookies:
                    for flag in ("httponly", "secure", "samesite=lax", "path=/", "max-age="):
                        self.assertIn(flag, cookie.lower())
                    self.assertNotIn("domain=", cookie.lower())

    def test_private_attachment_scope_and_redirect(self):
        rid, item = uuid4(), uuid4()
        user = {"id": "citizen", "staff": False}
        with (patch.object(communication, "thread", return_value=({}, {"id": "chat"})),
              patch.object(communication, "db") as db,
              patch.object(s3, "is_s3_ready", return_value=True),
              patch.object(s3, "get_private_url", return_value="https://signed.test/file") as sign):
            query = db.return_value.table.return_value.select.return_value.eq.return_value.eq.return_value
            result = query.is_.return_value.execute.return_value
            response = Response()
            api._set_auth_cookies(response, "new", "refresh")
            for bad in ("complaints/test/a.jpg", "chat-attachments/other/a.jpg"):
                result.data = [{"photo": "s3:" + bad}]
                with self.assertRaises(HTTPException) as error:
                    communication.attachment(rid, item, response, user)
                self.assertEqual(error.exception.status_code, 404)
            sign.assert_not_called()
            key = f"chat-attachments/{rid}/private.jpg"
            result.data = [{"photo": "s3:" + key}]
            redirect = communication.attachment(rid, item, response, user)
            sign.assert_called_once_with(key)
            self.assertEqual(redirect.status_code, 307)
            self.assertEqual(redirect.headers["cache-control"], "private, no-store")
            self.assertEqual(len(redirect.headers.getlist("set-cookie")), 2)
            with self.assertRaises(ValueError):
                s3.make_thumbnail_key(key)
            with self.assertRaises(ValueError):
                s3.object_url(key)

    def test_chat_upload_disallows_nonparticipants(self):
        with patch.object(communication, "report", return_value={"user_id": "owner"}):
            with self.assertRaises(HTTPException) as error:
                media._authorize_upload("chat", uuid4(), {"id": "neighbour", "staff": False})
            self.assertEqual(error.exception.status_code, 403)

    def test_no_public_fallback_without_cloudfront(self):
        with patch.dict(os.environ, AWS_CLOUDFRONT_DOMAIN=""):
            self.assertFalse(s3.is_s3_ready())
            with self.assertRaises(RuntimeError):
                s3.get_public_url("complaints/case/test.jpg")
