from unittest import TestCase
from unittest.mock import MagicMock, patch

from fastapi import HTTPException
from pydantic import ValidationError

from app import api


class PostActions(TestCase):
    def setUp(self):
        admin = self.enterContext(patch.object(api, "get_supabase_admin_client"))()
        self.tables = {
            name: MagicMock()
            for name in ("complaints", "complaint_reactions", "notifications")
        }
        admin.table.side_effect = self.tables.__getitem__
        self.reactions = self.tables["complaint_reactions"]
        self.reports = self.tables["complaints"]
        self.owner = dict(
            id="owner", staff=False, role="citizen", profile={"full_name": "Reporter"}
        )
        self.neighbour = dict(self.owner, id="neighbour")
        self.report = dict(
            user_id="owner",
            is_public=True,
            title="Broken sign",
            complaint_number="CC-1",
        )
        q = self.reports.select.return_value.eq.return_value.is_.return_value
        q.maybe_single.return_value.execute.return_value.data = self.report

    def test_reaction_uses_verified_citizen_and_only_notifies_once(self):
        key = dict(complaint_id="case", user_id="neighbour", kind="affected")
        write = self.reactions.upsert.return_value.execute.return_value
        write.data = [key]
        request = api.Action(kind="affected", affected=True)
        api.action("case", request, self.neighbour)
        self.reactions.upsert.assert_called_once_with(key, ignore_duplicates=True)
        write.data = []
        api.action("case", request, self.neighbour)
        self.tables["notifications"].insert.assert_called_once()
        api.action("case", api.Action(kind="affected", affected=False), self.neighbour)
        self.reactions.delete.return_value.match.assert_called_once_with(key)
        self.reports.update.assert_not_called()

    def test_private_report_and_staff_reject_reactions(self):
        self.report["is_public"] = False
        for user in (self.neighbour, dict(self.neighbour, staff=True, admin=True)):
            with self.assertRaises(HTTPException) as error:
                api.action("case", api.Action(kind="affected", affected=True), user)
            self.assertEqual(error.exception.status_code, 403)
        self.assertFalse(self.reactions.mock_calls)

    def test_delete_requires_both_owner_and_confirmation(self):
        for user, confirmed, code in (
            (self.neighbour, True, 403),
            (self.owner, False, 400),
        ):
            with self.assertRaises(HTTPException) as error:
                api.action("case", api.Action(kind="delete", confirmed=confirmed), user)
            self.assertEqual(error.exception.status_code, code)
        self.reports.update.assert_not_called()
        with patch.object(api.perf.complaint_meta, "delete") as invalidate:
            api.action("case", api.Action(kind="delete", confirmed=True), self.owner)
            invalidate.assert_called_once_with("case")
        self.assertEqual(list(self.reports.update.call_args.args[0]), ["deleted_at"])
        query = self.reports.update.return_value
        query.eq.assert_called_once_with("id", "case")
        query.eq.return_value.eq.assert_called_once_with("user_id", "owner")
        self.reports.delete.assert_not_called()

    def test_four_photo_limit_and_mixed_payload(self):
        values = dict(
            title="Broken sign",
            description="At the road junction",
            locality="Center",
            category="Other",
        )
        keys = [dict(objectKey=f"complaints/owner/{n}.jpg") for n in range(5)]
        self.assertEqual(len(api.Report(**values, imageKeys=keys[:4]).imageKeys), 4)
        with self.assertRaises(ValidationError):
            api.Report(**values, imageKeys=keys)
        for args in (
            dict(imageKeys=keys[:4], images=["extra"]),
            dict(imageKeys=keys[:1] * 2),
            {},
        ):
            with self.assertRaises(HTTPException) as error:
                api.report(api.Report(**values, **args), self.owner)
            self.assertEqual(error.exception.status_code, 400)
