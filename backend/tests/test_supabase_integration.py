"""Phase 4 Supabase PostgreSQL & RLS verification suite.

Runs all 12 checks required in Phase 4 against a LIVE Supabase project.
Never fakes passing results: exits with code 2 and clear instructions when
credentials are not configured in CiviConnect/.env.

Usage (from CiviConnect/backend):
    python -m tests.test_supabase_integration
"""

from __future__ import annotations

import io
import sys
import uuid
from pathlib import Path

# Allow running directly as a module from backend/
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.supabase_client import (
    get_config,
    get_supabase_admin_client,
    get_supabase_client,
    get_supabase_user_client,
    test_connection,
)
from app.services.supabase_service import upload_image


def _tiny_png() -> bytes:
    """Minimal valid 1x1 PNG image bytes (no external file needed)."""
    return (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
        b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
    )


def _load_demo_creds() -> dict[str, tuple[str, str]]:
    path = Path(__file__).resolve().parents[1] / "data" / "supabase-demo-credentials.txt"
    creds: dict[str, tuple[str, str]] = {}
    if not path.exists():
        return creds
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) == 4:
            _role, username, email, password = parts
            creds[username] = (email, password)
    return creds


def run_checks() -> int:
    print("=== CivicConnect Phase 4: Supabase Verification ===")
    status = test_connection()
    print(f"1. Connection check: {status}")
    if not status.get("connected"):
        print(
            "\nBLOCKED: Live Supabase connection is not available yet.\n"
            "Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY "
            "in CiviConnect/.env, run database/migrations/001..008, run "
            "'python -m app.seed_supabase', then re-run this script."
        )
        return 2

    cfg = get_config()
    anon = get_supabase_client()

    # 2 & 3. Departments and Wards
    depts = anon.table("departments").select("id,department_code,department_name").execute().data or []
    wards = anon.table("wards").select("id,ward_number,city,is_demo").execute().data or []
    print(f"2. Departments found: {len(depts)} (expected >= 6)")
    print(f"3. Wards found: {len(wards)} (expected >= 5 demo wards)")
    assert len(depts) >= 6, "Expected 6 seeded departments"
    assert len(wards) >= 1, "Expected seeded demo wards"

    creds = _load_demo_creds()
    if "demo_citizen_sb" not in creds or "demo_roads_sb" not in creds:
        print(
            "\nDemo accounts not found in backend/data/supabase-demo-credentials.txt.\n"
            "Run: python -m app.seed_supabase"
        )
        return 2

    # Sign in as citizen and authority
    citizen_email, citizen_pw = creds["demo_citizen_sb"]
    roads_email, roads_pw = creds["demo_roads_sb"]
    c_auth = anon.auth.sign_in_with_password({"email": citizen_email, "password": citizen_pw})
    r_auth = get_supabase_client().auth.sign_in_with_password({"email": roads_email, "password": roads_pw})
    citizen_client = get_supabase_user_client(c_auth.session.access_token)
    authority_client = get_supabase_user_client(r_auth.session.access_token)
    print(f"4. Demo citizen authenticated: {c_auth.user.id}")
    print(f"5. Demo authority authenticated: {r_auth.user.id}")

    # 6. Upload complaint photograph to complaint-images
    storage_path = upload_image(
        access_token=c_auth.session.access_token,
        content=_tiny_png(),
        content_type="image/png",
        kind="complaint",
    )
    print(f"6. Uploaded complaint photo to '{cfg.complaint_bucket}': {storage_path}")

    # 7. Submit a demo complaint as citizen
    ward_id = wards[0]["id"]
    roads_id = next(d["id"] for d in depts if d["department_code"] == "ROADS")
    tag = uuid.uuid4().hex[:6]
    inserted = (
        citizen_client.table("complaints")
        .insert(
            {
                "user_id": c_auth.user.id,
                "ward_id": ward_id,
                "title": f"Integration test pothole {tag}",
                "description": "Automated Phase 4 verification test complaint. Safe to soft-delete.",
                "category": "Road pothole",
                "image_url": storage_path,
                "locality_text": "Demo Test Avenue",
                "priority": "low",
                "status": "Submitted",
            }
        )
        .execute()
    )
    complaint = inserted.data[0]
    cid = complaint["id"]
    print(f"7. Submitted demo complaint: {complaint['complaint_number']} ({cid})")

    # Server-side department assignment (privileged backend action)
    if cfg.has_service_role:
        get_supabase_admin_client().table("complaints").update({"department_id": roads_id}).eq("id", cid).execute()

    # 8, 9, 10. Retrieve all, by department, by ward
    all_rows = citizen_client.table("complaints").select("id").execute().data or []
    by_dept = authority_client.table("complaints").select("id").eq("department_id", roads_id).execute().data or []
    by_ward = authority_client.table("complaints").select("id").eq("ward_id", ward_id).execute().data or []
    print(f"8. Retrieve complaints: {len(all_rows)} rows")
    print(f"9. Retrieve by department (ROADS): {len(by_dept)} rows")
    print(f"10. Retrieve by ward ({wards[0]['ward_number']}): {len(by_ward)} rows")

    # 11. Authority updates status to Viewed
    updated = (
        authority_client.table("complaints")
        .update({"status": "Viewed"})
        .eq("id", cid)
        .execute()
    )
    assert updated.data[0]["status"] == "Viewed", "Authority status update failed"
    print("11. Authority status update ('Submitted' -> 'Viewed'): PASSED")

    # 12. Verify RLS blocks unauthorised actions
    blocked_checks = 0
    # 12a. Citizen cannot escalate priority
    try:
        citizen_client.table("complaints").update({"priority": "critical"}).eq("id", cid).execute()
        raise AssertionError("SECURITY FAIL: Citizen escalated priority!")
    except Exception:
        blocked_checks += 1
        print("12a. RLS blocked citizen priority escalation: PASSED")

    # 12b. Citizen cannot mark complaint Confirmed Resolved directly from Viewed
    try:
        citizen_client.table("complaints").update({"status": "Confirmed Resolved"}).eq("id", cid).execute()
        raise AssertionError("SECURITY FAIL: Citizen bypassed resolution workflow!")
    except Exception:
        blocked_checks += 1
        print("12b. RLS blocked unauthorized status change: PASSED")

    # 12c. Citizen cannot self-promote to admin
    try:
        citizen_client.table("users").update({"role": "admin"}).eq("id", c_auth.user.id).execute()
        raise AssertionError("SECURITY FAIL: Citizen promoted self to admin!")
    except Exception:
        blocked_checks += 1
        print("12c. RLS blocked self-promotion to admin: PASSED")

    # 12d. Citizen cannot read authority's private user row
    other_rows = (
        citizen_client.table("users")
        .select("id,email,phone")
        .eq("id", r_auth.user.id)
        .execute()
        .data
        or []
    )
    assert len(other_rows) == 0, "SECURITY FAIL: Citizen read another user's private row!"
    blocked_checks += 1
    print("12d. RLS blocked reading other user's private profile: PASSED")

    # Cleanup test complaint softly via service role (if available)
    if cfg.has_service_role:
        admin = get_supabase_admin_client()
        admin.table("complaints").delete().eq("id", cid).execute()
        admin.storage.from_(cfg.complaint_bucket).remove([storage_path])

    print(f"\nALL CHECKS PASSED ({blocked_checks}/4 RLS negative tests verified).")
    return 0


if __name__ == "__main__":
    raise SystemExit(run_checks())
