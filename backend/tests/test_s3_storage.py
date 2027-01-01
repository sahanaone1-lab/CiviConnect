"""Offline unit tests for Amazon S3 + CloudFront integration.

Does NOT touch AWS or mutate Supabase.
"""

from __future__ import annotations

from io import BytesIO
from unittest import TestCase
from unittest.mock import MagicMock, patch

from PIL import Image

from app.services import s3_storage as s3


def sample_jpeg(width: int = 1200, height: int = 800) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (width, height), (62, 142, 126)).save(buf, format="JPEG")
    return buf.getvalue()


class S3StorageTests(TestCase):
    def setUp(self) -> None:
        self.cfg = s3.S3Config(
            region="ap-south-1",
            bucket="civic-test-bucket",
            cloudfront_domain="d123456.cloudfront.net",
            access_key_id="",
            secret_access_key="",
            session_token="",
            presign_expires=300,
            private_url_expires=120,
            enabled_mode="true",
        )

    def test_object_key_validation_and_prefixes(self) -> None:
        for kind, expected_prefix in [
            ("complaint", "complaints/"),
            ("resolution", "resolutions/"),
            ("profile", "profiles/"),
            ("chat", "chat-attachments/"),
        ]:
            key = s3.make_object_key(kind, "abc-123", "image/jpeg")
            self.assertTrue(key.startswith(f"{expected_prefix}abc-123/"))
            self.assertTrue(key.endswith(".jpg"))
            self.assertEqual(s3.validate_object_key(key), key)

        self.assertEqual(
            s3.make_thumbnail_key("complaints/u1/photo.png"),
            "thumbnails/complaints/u1/photo.webp",
        )

        for bad in ("../secret.jpg", "other/file.jpg", "complaints/../x.jpg", "complaints\\x.jpg"):
            with self.assertRaises(ValueError):
                s3.validate_object_key(bad)

    def test_public_cloudfront_url_and_private_chat_block(self) -> None:
        with patch.object(s3, "get_s3_config", return_value=self.cfg):
            pub = s3.get_public_url("complaints/u1/pic.jpg", version="v123")
            self.assertEqual(pub, "https://d123456.cloudfront.net/complaints/u1/pic.jpg?v=v123")
            # Private chat attachments must NEVER receive unrestricted CloudFront URLs
            with self.assertRaises(ValueError):
                s3.get_public_url("chat-attachments/c1/secret.jpg")

    def test_private_url_uses_short_lived_presigned_get(self) -> None:
        client = MagicMock()
        client.generate_presigned_url.return_value = "https://s3.ap-south-1.amazonaws.com/signed"
        with patch.object(s3, "get_s3_config", return_value=self.cfg), patch.object(
            s3, "get_s3_client", return_value=client
        ):
            url = s3.get_private_url("chat-attachments/c1/secret.jpg")
        self.assertEqual(url, "https://s3.ap-south-1.amazonaws.com/signed")
        kwargs = client.generate_presigned_url.call_args.kwargs
        self.assertEqual(kwargs["ClientMethod"], "get_object")
        self.assertEqual(kwargs["ExpiresIn"], 120)
        self.assertEqual(kwargs["Params"]["ResponseCacheControl"], "private, no-store")

    def test_presigned_upload_enforces_mime_size_and_cache(self) -> None:
        client = MagicMock()
        client.generate_presigned_url.return_value = "https://s3.ap-south-1.amazonaws.com/put-signed"
        with patch.object(s3, "get_s3_config", return_value=self.cfg), patch.object(
            s3, "get_s3_client", return_value=client
        ):
            pub = s3.create_presigned_upload(
                kind="complaint", scope_id="u1", content_type="image/webp", file_size=2048
            )
            self.assertTrue(pub["objectKey"].startswith("complaints/u1/"))
            self.assertTrue(pub["thumbnailKey"].startswith("thumbnails/complaints/u1/"))
            self.assertFalse(pub["isPrivate"])
            self.assertEqual(pub["headers"]["Cache-Control"], s3.PUBLIC_CACHE_CONTROL)

            priv = s3.create_presigned_upload(
                kind="chat", scope_id="c1", content_type="image/jpeg", file_size=1024
            )
            self.assertTrue(priv["objectKey"].startswith("chat-attachments/c1/"))
            self.assertIsNone(priv["thumbnailKey"])
            self.assertTrue(priv["isPrivate"])
            self.assertEqual(priv["headers"]["Cache-Control"], s3.PRIVATE_CACHE_CONTROL)

            with self.assertRaises(ValueError):
                s3.create_presigned_upload(
                    kind="complaint", scope_id="u1", content_type="image/svg+xml", file_size=1024
                )
            with self.assertRaises(ValueError):
                s3.create_presigned_upload(
                    kind="complaint", scope_id="u1", content_type="image/jpeg", file_size=6 * 1024 * 1024
                )

    def test_webp_thumbnail_generation_and_size_reduction(self) -> None:
        raw = sample_jpeg(1600, 1200)
        thumb = s3.make_webp_thumbnail(raw, max_size=480, quality=78)
        with Image.open(BytesIO(thumb)) as im:
            self.assertEqual(im.format, "WEBP")
            self.assertEqual(im.size, (480, 360))
        self.assertLess(len(thumb), len(raw))

    def test_public_status_exposes_no_aws_secrets(self) -> None:
        secret_cfg = s3.S3Config(
            region="ap-south-1",
            bucket="civic-test-bucket",
            cloudfront_domain="d123456.cloudfront.net",
            access_key_id="AKIASECRETEXAMPLE",
            secret_access_key="SUPERSECRETVALUE",
            session_token="SECRETTOKEN",
            presign_expires=300,
            private_url_expires=120,
            enabled_mode="true",
        )
        with patch.object(s3, "get_s3_config", return_value=secret_cfg), patch.object(
            s3, "is_s3_ready", return_value=True
        ):
            status = s3.public_status()
        serialized = str(status)
        self.assertNotIn("AKIASECRETEXAMPLE", serialized)
        self.assertNotIn("SUPERSECRETVALUE", serialized)
        self.assertNotIn("SECRETTOKEN", serialized)
        self.assertEqual(status["cloudfrontDomain"], "d123456.cloudfront.net")
        self.assertEqual(status["region"], "ap-south-1")

    def test_regional_endpoint_and_virtual_hosted_signing(self) -> None:
        from urllib.parse import parse_qs, urlsplit

        fake_creds = s3.S3Config(
            region="ap-south-1",
            bucket="civic-test-bucket",
            cloudfront_domain="d123456.cloudfront.net",
            access_key_id="AKIATEST",
            secret_access_key="SECRETTEST",
            session_token="",
            presign_expires=300,
            private_url_expires=120,
            enabled_mode="true",
        )
        old_client, old_sig = s3._s3_client, s3._s3_client_sig
        try:
            s3._s3_client = None
            s3._s3_client_sig = None
            with patch.object(s3, "get_s3_config", return_value=fake_creds):
                client = s3.get_s3_client()
                self.assertEqual(client.meta.endpoint_url, "https://s3.ap-south-1.amazonaws.com")
                self.assertEqual(client.meta.config.signature_version, "s3v4")
                self.assertEqual(client.meta.config.s3.get("addressing_style"), "virtual")
                presign = s3.create_presigned_upload(
                    kind="complaint",
                    scope_id="u1",
                    content_type="image/jpeg",
                    file_size=1024,
                )
                parsed = urlsplit(presign["url"])
                self.assertEqual(parsed.hostname, "civic-test-bucket.s3.ap-south-1.amazonaws.com")
                signed_headers = parse_qs(parsed.query)["X-Amz-SignedHeaders"][0]
                self.assertIn("content-type", signed_headers)
                self.assertIn("cache-control", signed_headers)
                get_url = s3.get_private_url("chat-attachments/c1/a.jpg")
                self.assertEqual(
                    urlsplit(get_url).hostname,
                    "civic-test-bucket.s3.ap-south-1.amazonaws.com",
                )
        finally:
            s3._s3_client = old_client
            s3._s3_client_sig = old_sig
