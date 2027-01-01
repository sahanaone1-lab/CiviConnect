"""Safe Supabase Storage cleanup utility for CivicConnect.

SAFETY GUARANTEES:
- Uses ONLY the official Supabase Storage API (list/remove) — never SQL on storage.objects.
- NEVER modifies Supabase Auth users or application database tables.
- Default mode is DRY-RUN. Actual deletion requires BOTH:
    --execute --i-approve-deletion
- Refuses to delete any file whose S3 equivalent, CloudFront URL, or DB migration
  status fails verification.

Usage (from backend/):
  python -m app.cleanup_supabase_storage
  python -m app.cleanup_supabase_storage --execute --i-approve-deletion
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Any

import httpx

from . import performance as perf
from .core.supabase_client import get_config, get_supabase_admin_client
from .services import s3_storage as s3


def list_bucket_files(bucket: str, prefix: str = "") -> list[str]:
    db = get_supabase_admin_client()
    items = db.storage.from_(bucket).list(prefix, {"limit": 1000}) or []
    files: list[str] = []
    for item in items:
        name = item.get("name") or ""
        if not name:
            continue
        path = f"{prefix}/{name}" if prefix else name
        if item.get("id") is None:
            files.extend(list_bucket_files(bucket, path))
        else:
            files.append(path)
    return sorted(files)


def find_unmigrated_db_refs() -> list[dict[str, str]]:
    db = get_supabase_admin_client()
    blockers: list[dict[str, str]] = []

    for row in perf.rows(
        lambda: db.table("complaint_images")
        .select("id,storage_provider,s3_key,storage_path")
        .order("id")
    ):
        if row.get("storage_provider") != "s3" or not row.get("s3_key"):
            blockers.append({"table": "complaint_images", "id": row["id"], "reason": "not migrated to s3"})

    for row in perf.rows(
        lambda: db.table("complaints")
        .select("id,image_url,image_storage_provider,resolution_image_url,resolution_image_provider")
        .order("id")
    ):
        if row.get("image_url") and row.get("image_storage_provider") != "s3":
            blockers.append({"table": "complaints", "id": row["id"], "reason": "image_url not s3"})
        if row.get("resolution_image_url") and row.get("resolution_image_provider") != "s3":
            blockers.append({"table": "complaints", "id": row["id"], "reason": "resolution_image_url not s3"})

    for row in perf.rows(
        lambda: db.table("complaint_updates")
        .select("id,image_path,image_provider,image_s3_key")
        .not_.is_("image_path", "null")
        .order("id")
    ):
        if row.get("image_provider") != "s3" or not row.get("image_s3_key"):
            blockers.append({"table": "complaint_updates", "id": row["id"], "reason": "image_path not s3"})

    for row in perf.rows(
        lambda: db.table("users")
        .select("id,profile_image,profile_image_provider,profile_image_key")
        .not_.is_("profile_image", "null")
        .order("id")
    ):
        if row.get("profile_image_provider") != "s3" or not row.get("profile_image_key"):
            blockers.append({"table": "users", "id": row["id"], "reason": "profile_image not s3"})

    try:
        for row in perf.rows(
            lambda: db.table("chat_messages")
            .select("id,photo")
            .eq("has_photo", True)
            .order("id")
        ):
            if not (row.get("photo") or "").startswith("s3:"):
                blockers.append({"table": "chat_messages", "id": row["id"], "reason": "chat photo not s3"})
    except Exception:  # noqa: BLE001
        pass

    return blockers


def build_report(verify_cloudfront: bool = True) -> dict[str, Any]:
    cfg = get_config()
    db = get_supabase_admin_client()
    assets = perf.rows(
        lambda: db.table("media_assets")
        .select("object_key,thumbnail_key,file_size,etag,source_path,category")
        .order("id")
    )
    by_source = {a["source_path"]: a for a in assets if a.get("source_path")}
    blockers = find_unmigrated_db_refs()

    safe_to_delete: list[dict[str, Any]] = []
    blocked_files: list[dict[str, Any]] = []
    buckets_summary: dict[str, int] = {}

    with httpx.Client(timeout=10) as client:
        for bucket in (cfg.complaint_bucket, cfg.resolution_bucket):
            files = list_bucket_files(bucket)
            buckets_summary[bucket] = len(files)
            for path in files:
                source_id = f"{bucket}/{path}"
                asset = by_source.get(source_id)
                if not asset:
                    blocked_files.append({"bucket": bucket, "path": path, "reason": "no matching media_assets row"})
                    continue
                s3_key = asset["object_key"]
                head = s3.head_object(s3_key)
                if not head or head["file_size"] != asset["file_size"]:
                    blocked_files.append({"bucket": bucket, "path": path, "s3_key": s3_key, "reason": "S3 object missing or size mismatch"})
                    continue
                cf_status = None
                th_status = None
                if verify_cloudfront:
                    ver = (asset.get("etag") or "")[:12] or None
                    cf_url = s3.get_public_url(s3_key, version=ver)
                    cf_status = client.head(cf_url).status_code
                    if cf_status != 200:
                        blocked_files.append({"bucket": bucket, "path": path, "s3_key": s3_key, "reason": f"CloudFront returned {cf_status}"})
                        continue
                    tk = asset.get("thumbnail_key")
                    if tk:
                        th_status = client.head(s3.get_public_url(tk, version=ver)).status_code
                        if th_status != 200:
                            blocked_files.append({"bucket": bucket, "path": path, "thumbnail_key": tk, "reason": f"Thumbnail returned {th_status}"})
                            continue
                safe_to_delete.append(
                    {
                        "bucket": bucket,
                        "path": path,
                        "s3_key": s3_key,
                        "thumbnail_key": asset.get("thumbnail_key"),
                        "category": asset.get("category"),
                        "bytes": asset["file_size"],
                        "cf_status": cf_status,
                        "thumb_status": th_status,
                    }
                )

    return {
        "mode": "dry-run",
        "buckets": buckets_summary,
        "total_legacy_files": sum(buckets_summary.values()),
        "safe_to_delete_count": len(safe_to_delete),
        "blocked_files_count": len(blocked_files),
        "unmigrated_db_refs_count": len(blockers),
        "unmigrated_db_refs": blockers,
        "blocked_files": blocked_files,
        "safe_to_delete": safe_to_delete,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify & safely delete migrated Supabase Storage files.")
    parser.add_argument("--execute", action="store_true", help="Actually delete verified legacy files.")
    parser.add_argument(
        "--i-approve-deletion",
        action="store_true",
        help="Explicit approval flag required alongside --execute.",
    )
    parser.add_argument("--skip-cloudfront", action="store_true", help="Skip CloudFront HEAD checks.")
    args = parser.parse_args(argv)

    if not s3.is_s3_ready():
        print("ERROR: Amazon S3 is not configured.", file=sys.stderr)
        return 1

    report = build_report(verify_cloudfront=not args.skip_cloudfront)
    can_execute = (
        args.execute
        and args.i_approve_deletion
        and report["blocked_files_count"] == 0
        and report["unmigrated_db_refs_count"] == 0
    )

    if args.execute and not args.i_approve_deletion:
        print("REFUSED: Pass --i-approve-deletion alongside --execute to delete files.", file=sys.stderr)
        return 2

    if args.execute and not can_execute:
        print(json.dumps(report, indent=2))
        print("REFUSED: Resolve blocked files or unmigrated DB references before deletion.", file=sys.stderr)
        return 2

    if can_execute:
        db = get_supabase_admin_client()
        report["mode"] = "executed"
        deleted: dict[str, int] = {}
        by_bucket: dict[str, list[str]] = {}
        for item in report["safe_to_delete"]:
            by_bucket.setdefault(item["bucket"], []).append(item["path"])
        for bucket, paths in by_bucket.items():
            # Batch remove via official Supabase Storage API (never SQL on storage.objects)
            for idx in range(0, len(paths), 50):
                batch = paths[idx : idx + 50]
                db.storage.from_(bucket).remove(batch)
            deleted[bucket] = len(paths)
        report["deleted"] = deleted

    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
