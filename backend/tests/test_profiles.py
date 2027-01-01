"""Offline profile authorization, upload and pagination checks."""

from unittest import TestCase
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi import HTTPException

from app import api


class ProfileTests(TestCase):
    def setUp(self):
        self.viewer = {"id": str(uuid4()), "staff": False, "access_token": "session"}
        self.owner = self.viewer["id"]

    def test_update_uses_user_client_and_metadata_only(self):
        key = f"profiles/{self.owner}/photo.jpg"
        thumb = f"thumbnails/profiles/{self.owner}/photo.webp"
        details = api.Profile(
            name="  A. Kumar  ",
            locality="  Chennai ",
            bio="Resident",
            avatarKey=key,
            avatarThumbnailKey=thumb,
        )
        with (
            patch.object(api.s3, "is_s3_ready", return_value=True),
            patch.object(api.s3, "verify_uploaded_object", return_value={"etag": "abcdef"}) as verify,
            patch.object(api, "get_supabase_user_client") as client,
        ):
            api.profile(details, self.viewer)
            client.assert_called_once_with("session")
            verify.assert_called_once_with(key)
            update = client.return_value.table.return_value.update
            update.assert_called_once_with(
                dict(
                    full_name="A. Kumar",
                    locality="Chennai",
                    bio="Resident",
                    profile_image_provider="s3",
                    profile_image=key,
                    profile_image_key=key,
                    profile_thumbnail_key=thumb,
                    profile_image_version="abcdef",
                )
            )
            update.return_value.eq.assert_called_once_with("id", self.owner)

    def test_reject_blank_name_and_foreign_media_before_save(self):
        with (
            patch.object(api.s3, "is_s3_ready", return_value=True),
            patch.object(api, "get_supabase_user_client") as client,
            patch.object(api.s3, "verify_uploaded_object") as verify,
        ):
            for fields in (
                dict(name=" "),
                dict(avatarKey="profiles/foreign/photo.jpg"),
                dict(
                    avatarKey=f"profiles/{self.owner}/photo.jpg",
                    avatarThumbnailKey="thumbnails/profiles/foreign/photo.webp",
                ),
            ):
                with self.assertRaises(HTTPException) as error:
                    api.profile(api.Profile(bio="", locality="", **fields), self.viewer)
                self.assertEqual(error.exception.status_code, 400)
            client.assert_not_called()
            verify.assert_not_called()

    def test_only_reporter_can_see_reaction_previews(self):
        with patch.object(api, "get_supabase_admin_client") as db:
            with self.assertRaises(HTTPException) as denied:
                api.profile_reports(uuid4(), True, self.viewer)
            self.assertEqual(denied.exception.status_code, 403)
            db.assert_not_called()

    def test_reaction_page_filters_before_pagination(self):
        report = uuid4()
        query = MagicMock()
        for method in ("select", "eq", "is_", "order", "range"):
            getattr(query, method).return_value = query
        query.execute.return_value.data = [
            {
                "user_id": str(uuid4()),
                "created_at": "2026-12-20T02:00:00Z",
                "complaints": {"user_id": self.owner},
            }
            for _ in range(21)
        ]
        with patch.object(api, "get_supabase_admin_client") as db:
            db.return_value.table.return_value = query
            result = api.affected_page(report, 20, self.viewer)
            query.eq.assert_any_call("complaints.user_id", self.owner)
            query.eq.assert_any_call("complaint_id", str(report))
            query.eq.assert_any_call("kind", "affected")
            query.is_.assert_called_once_with("complaints.deleted_at", "null")
            query.range.assert_called_once_with(20, 40)
            self.assertTrue(result["hasMore"])
            self.assertEqual(len(result["items"]), 20)
            self.assertEqual(set(result["items"][0]), {"user_id", "created_at"})
