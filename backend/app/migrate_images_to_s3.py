"""Resumable, idempotent migration from Supabase Storage to Amazon S3 + CloudFront.

Usage (from backend/):
  python -m app.migrate_images_to_s3 --dry-run
  python -m app.migrate_images_to_s3
  python -m app.migrate_images_to_s3 --verify-cloudfront --limit 50

Safety guarantees:
- NEVER deletes original files in Supabase Storage.
- NEVER replaces missing originals with dummy images.
- Idempotent: skips objects already verified in S3 and recorded in media_assets.
- Verifies S3 upload integrity via head_object byte-size match.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import sys
from typing import Any

import httpx

from . import performance as perf
from .core.supabase_client import get_config, get_supabase_admin_client
from .services import s3_storage as s3


def _guess_mime(path: str, raw: bytes) -> str:
    if raw.startswith(b"\x89PNG"):
        return "image/png"
    if raw[8:12] == b"WEBP":
        return "image/webp"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    guessed, _ = mimetypes.guess_type(path)
    return guessed if guessed in s3.ALLOWED_CONTENT_TYPES else "image/jpeg"


def _download_supabase(bucket: str, raw_ref: str) -> tuple[str, bytes] | None:
    try:
        clean_path = perf.object_path(bucket, raw_ref)
    except Exception:  # noqa: BLE001
        return None
    try:
        blob = get_supabase_admin_client().storage.from_(bucket).download(clean_path)
        return clean_path, blob
    except Exception:  # noqa: BLE001
        return None


def _migrate_one(
    *,
    bucket: str,
    raw_ref: str,
    kind: str,
    scope_id: str,
    user_id: str,
    complaint_id: str | None,
    dry_run: bool,
    verify_cf: bool,
    existing_by_source: dict[str, dict[str, Any]],
    stats: dict[str, int],
) -> dict[str, Any] | None:
    if not raw_ref:
        return None
    try:
        clean_path = perf.object_path(bucket, raw_ref)
    except Exception:  # noqa: BLE001
        stats["missing_source"] += 1
        return None

    source_id = f"{bucket}/{clean_path}"
    already = existing_by_source.get(source_id)
    if already and already.get("object_key"):
        key = already["object_key"]
        if not dry_run and s3.is_s3_ready() and s3.head_object(key):
            stats["skipped_existing"] += 1
            return already

    downloaded = _download_supabase(bucket, raw_ref)
    if not downloaded:
        print(f"MISSING source: {source_id}")
        stats["missing_source"] += 1
        return None

    _, data = downloaded
    mime = _guess_mime(clean_path, data)
    ext = s3.ALLOWED_CONTENT_TYPES[mime]
    # Deterministic key per source path makes retries completely idempotent
    digest = s3.sha256_hex(source_id.encode("utf-8"))[:24]
    object_key = f"{s3.PREFIXES[kind]}{scope_id}/migrated-{digest}.{ext}"
    thumb_key = s3.make_thumbnail_key(object_key)

    if dry_run:
        print(f"DRY-RUN would migrate {source_id} -> s3://{object_key} ({len(data)} bytes)")
        stats["migrated"] += 1
        return {"object_key": object_key, "thumbnail_key": thumb_key, "content_type": mime, "file_size": len(data)}

    existing_head = s3.head_object(object_key)
    if existing_head and existing_head["file_size"] == len(data):
        uploaded = {
            "object_key": object_key,
            "etag": existing_head["etag"],
            "file_size": len(data),
            "sha256": s3.sha256_hex(data),
            "content_type": mime,
        }
        stats["skipped_existing"] += 1
    else:
        uploaded = s3.upload_bytes(
            object_key,
            data,
            mime,
            cache_control=s3.PUBLIC_CACHE_CONTROL,
            metadata={"source": source_id},
        )
        check = s3.head_object(object_key)
        if not check or check["file_size"] != len(data):
            print(f"FAILED integrity check: {source_id} -> {object_key}")
            stats["failed"] += 1
            return None
        stats["migrated"] += 1

    if not s3.head_object(thumb_key):
        try:
            s3.ensure_thumbnail(object_key, raw_bytes=data)
        except Exception as exc:  # noqa: BLE001
            print(f"WARN thumbnail skipped for {object_key}: {exc}")
            thumb_key = ""

    if verify_cf and s3.get_s3_config().has_cloudfront:
        cf_url = s3.get_public_url(object_key, version=uploaded["etag"][:12])
        try:
            resp = httpx.head(cf_url, timeout=10)
            if resp.status_code == 200:
                stats["cloudfront_ok"] += 1
            else:
                print(f"WARN CloudFront {resp.status_code}: {cf_url}")
                stats["cloudfront_failed"] += 1
        except Exception as exc:  # noqa: BLE001
            print(f"WARN CloudFront error for {cf_url}: {exc}")
            stats["cloudfront_failed"] += 1

    record = {
        "object_key": object_key,
        "thumbnail_key": thumb_key or None,
        "storage_provider": "s3",
        "category": kind,
        "content_type": mime,
        "file_size": len(data),
        "sha256": uploaded["sha256"],
        "etag": uploaded["etag"],
        "complaint_id": complaint_id,
        "user_id": user_id,
        "is_private": False,
        "source_path": source_id,
    }
    get_supabase_admin_client().table("media_assets").upsert(record, on_conflict="object_key").execute()
    existing_by_source[source_id] = record
    return record


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Migrate CivicConnect images from Supabase Storage to S3.")
    parser.add_argument("--dry-run", action="store_true", help="Inspect and verify sources without uploading.")
    parser.add_argument("--verify-cloudfront", action="store_true", help="HEAD-check migrated CloudFront URLs.")
    parser.add_argument("--limit", type=int, default=0, help="Maximum number of image rows to process (0 = all).")
    args = parser.parse_args(argv)

    if not args.dry_run and not s3.is_s3_ready():
        print(
            "ERROR: S3 is not configured. Set AWS_S3_BUCKET_NAME, AWS_REGION, and IAM credentials in .env "
            "(or install boto3). Use --dry-run to inspect Supabase sources first.",
            file=sys.stderr,
        )
        return 1

    db = get_supabase_admin_client()
    cfg = get_config()
    stats = {
        "found": 0,
        "migrated": 0,
        "skipped_existing": 0,
        "missing_source": 0,
        "failed": 0,
        "cloudfront_ok": 0,
        "cloudfront_failed": 0,
    }

    existing_by_source: dict[str, dict[str, Any]] = {}
    if not args.dry_run:
        try:
            assets = perf.rows(
                lambda: db.table("media_assets")
                .select("object_key,thumbnail_key,content_type,file_size,etag,source_path")
                .order("id")
            )
            for row in assets:
                if row.get("source_path"):
                    existing_by_source[row["source_path"]] = row
        except Exception as exc:  # noqa: BLE001
            print(f"ERROR: Run migration 011_s3_cloudfront_media.sql before migrating: {exc}", file=sys.stderr)
            return 1

    processed = 0

    def take() -> bool:
        nonlocal processed
        if args.limit and processed >= args.limit:
            return False
        processed += 1
        stats["found"] += 1
        return True

    # 1. complaint_images
    img_rows = perf.rows(
        lambda: db.table("complaint_images")
        .select("id,complaint_id,storage_path,image_kind,uploaded_by,storage_provider,s3_key")
        .order("id")
    )
    for row in img_rows:
        if not take():
            break
        kind = "resolution" if row["image_kind"] == "resolution" else "complaint"
        bucket = cfg.resolution_bucket if kind == "resolution" else cfg.complaint_bucket
        res = _migrate_one(
            bucket=bucket,
            raw_ref=row["storage_path"],
            kind=kind,
            scope_id=row["complaint_id"],
            user_id=row["uploaded_by"],
            complaint_id=row["complaint_id"],
            dry_run=args.dry_run,
            verify_cf=args.verify_cloudfront,
            existing_by_source=existing_by_source,
            stats=stats,
        )
        if res and not args.dry_run:
            db.table("complaint_images").update(
                {
                    "storage_provider": "s3",
                    "s3_key": res["object_key"],
                    "thumbnail_key": res.get("thumbnail_key"),
                    "content_type": res["content_type"],
                    "file_size": res["file_size"],
                    "etag": res.get("etag"),
                }
            ).eq("id", row["id"]).execute()

    # 2. complaints primary & resolution legacy references
    comp_rows = perf.rows(
        lambda: db.table("complaints")
        .select("id,user_id,image_url,resolution_image_url,image_storage_provider,resolution_image_provider")
        .order("id")
    )
    for c in comp_rows:
        if c.get("image_url") and c.get("image_storage_provider") != "s3" and take():
            res = _migrate_one(
                bucket=cfg.complaint_bucket,
                raw_ref=c["image_url"],
                kind="complaint",
                scope_id=c["id"],
                user_id=c["user_id"],
                complaint_id=c["id"],
                dry_run=args.dry_run,
                verify_cf=args.verify_cloudfront,
                existing_by_source=existing_by_source,
                stats=stats,
            )
            if res and not args.dry_run:
                db.table("complaints").update(
                    {
                        "image_storage_provider": "s3",
                        "image_thumbnail_key": res.get("thumbnail_key"),
                    }
                ).eq("id", c["id"]).execute()

        if c.get("resolution_image_url") and c.get("resolution_image_provider") != "s3" and take():
            res = _migrate_one(
                bucket=cfg.resolution_bucket,
                raw_ref=c["resolution_image_url"],
                kind="resolution",
                scope_id=c["id"],
                user_id=c["user_id"],
                complaint_id=c["id"],
                dry_run=args.dry_run,
                verify_cf=args.verify_cloudfront,
                existing_by_source=existing_by_source,
                stats=stats,
            )
            if res and not args.dry_run:
                db.table("complaints").update(
                    {
                        "resolution_image_provider": "s3",
                        "resolution_thumbnail_key": res.get("thumbnail_key"),
                    }
                ).eq("id", c["id"]).execute()

    # 3. users profile images
    user_rows = perf.rows(
        lambda: db.table("users")
        .select("id,profile_image,profile_image_provider")
        .not_.is_("profile_image", "null")
        .order("id")
    )
    for u in user_rows:
        if u.get("profile_image") and u.get("profile_image_provider") != "s3" and take():
            res = _migrate_one(
                bucket=cfg.complaint_bucket,
                raw_ref=u["profile_image"],
                kind="profile",
                scope_id=u["id"],
                user_id=u["id"],
                complaint_id=None,
                dry_run=args.dry_run,
                verify_cf=args.verify_cloudfront,
                existing_by_source=existing_by_source,
                stats=stats,
            )
            if res and not args.dry_run:
                db.table("users").update(
                    {
                        "profile_image_provider": "s3",
                        "profile_image_key": res["object_key"],
                        "profile_thumbnail_key": res.get("thumbnail_key"),
                        "profile_image_version": (res.get("etag") or "")[:12] or None,
                    }
                ).eq("id", u["id"]).execute()

    print(json.dumps(stats, indent=2))
    return 0 if stats["failed"] == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
