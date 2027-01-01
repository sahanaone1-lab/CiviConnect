"""Idempotent Supabase demo data seeder for CivicConnect Phase 4.

Run from CiviConnect/backend AFTER applying database/migrations/001..008:
    python -m app.seed_supabase

Requires server-side credentials in CiviConnect/.env:
    SUPABASE_URL
    SUPABASE_ANON_KEY
    SUPABASE_SERVICE_ROLE_KEY

Never hardcodes passwords or raw Aadhaar numbers. Generated fictional demo
credentials are written privately to backend/data/supabase-demo-credentials.txt
(gitignored).
"""

from __future__ import annotations

import secrets
import sys
from pathlib import Path

from .core.supabase_client import (
    SupabaseNotConfiguredError,
    get_config,
    get_supabase_admin_client,
)
from .services.supabase_service import hash_fictional_identity

DEMO_USERS = [
    {
        "username": "demo_citizen_sb",
        "full_name": "Demo Citizen (Fictional)",
        "email": "demo.citizen@civicconnect.example",
        "role": "citizen",
        "department_code": None,
        "ward_number": "DEMO-01",
        "synthetic_id": "0000 0001 0001",
        "is_supervisor": False,
        "bio": "Fictional demo resident account for Supabase integration testing.",
    },
    {
        "username": "demo_roads_sb",
        "full_name": "Demo Roads Officer (Fictional)",
        "email": "demo.roads@civicconnect.example",
        "role": "authority",
        "department_code": "ROADS",
        "ward_number": "DEMO-01",
        "synthetic_id": "0000 0002 0001",
        "is_supervisor": False,
        "bio": "Fictional demo Roads Department officer for RLS verification.",
    },
    {
        "username": "demo_admin_sb",
        "full_name": "Demo Municipal Admin (Fictional)",
        "email": "demo.admin@civicconnect.example",
        "role": "admin",
        "department_code": None,
        "ward_number": "DEMO-01",
        "synthetic_id": "0000 0003 0001",
        "is_supervisor": True,
        "bio": "Fictional demo administrator account for testing.",
    },
]


def attach_demo_photo(admin, complaint_id: str) -> None:
    report = (
        admin.table("complaints")
        .select("user_id,image_url,complaint_images(id)")
        .eq("id", complaint_id)
        .eq("is_demo", True)
        .eq("title", "Demo pothole near central civic bus stop")
        .single().execute().data
    )
    if report["image_url"] or report["complaint_images"]:
        return
    asset = Path(__file__).resolve().parents[2] / "frontend/src/assets/pothole-mg-road.jpg"
    path = f"complaints/{complaint_id}/demo-pothole.jpg"
    bucket = admin.storage.from_(get_config().complaint_bucket)
    if not bucket.exists(path):
        bucket.upload(path, asset.read_bytes(), file_options={"content-type": "image/jpeg"})
    admin.table("complaint_images").insert({
        "complaint_id": complaint_id,
        "uploaded_by": report["user_id"],
        "image_kind": "evidence",
        "storage_path": path,
        "alt_text": "Demo illustration of a road pothole marked with traffic cones",
    }).execute()
    admin.table("complaints").update({"image_url": path}).eq("id", complaint_id).is_("image_url", "null").execute()


def seed() -> None:
    cfg = get_config()
    if not cfg.has_service_role:
        print(
            "ERROR: SUPABASE_URL, SUPABASE_ANON_KEY, and server-only "
            "SUPABASE_SERVICE_ROLE_KEY must be set in CiviConnect/.env before seeding."
        )
        sys.exit(2)

    admin = get_supabase_admin_client()

    # Fetch existing departments & demo wards
    depts = {
        row["department_code"]: row["id"]
        for row in (admin.table("departments").select("id,department_code").execute().data or [])
    }
    wards = {
        row["ward_number"]: row["id"]
        for row in (admin.table("wards").select("id,ward_number").execute().data or [])
    }

    required_codes = {"ROADS", "WATER", "DRAIN", "WASTE", "LIGHT", "PUBLIC"}
    missing = required_codes - set(depts)
    if missing:
        print(
            f"ERROR: Missing departments {sorted(missing)}. "
            "Run database/migrations/001..008 in Supabase SQL Editor first."
        )
        sys.exit(2)

    creds_path = Path(__file__).resolve().parents[1] / "data" / "supabase-demo-credentials.txt"
    creds_path.parent.mkdir(parents=True, exist_ok=True)
    generated_lines: list[str] = []

    created_users: dict[str, str] = {}
    for spec in DEMO_USERS:
        existing = (
            admin.table("users")
            .select("id")
            .eq("username", spec["username"])
            .maybe_single()
            .execute()
        )
        if existing and existing.data:
            created_users[spec["username"]] = existing.data["id"]
            print(f"[skip] User '{spec['username']}' already exists.")
            continue

        password = secrets.token_urlsafe(18)
        auth_res = admin.auth.admin.create_user(
            {
                "email": spec["email"],
                "password": password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": spec["full_name"],
                    "username": spec["username"],
                },
            }
        )
        user_id = auth_res.user.id
        created_users[spec["username"]] = user_id

        admin.table("users").upsert(
            {
                "id": user_id,
                "full_name": spec["full_name"],
                "username": spec["username"],
                "email": spec["email"],
                "role": spec["role"],
                "department_id": depts.get(spec["department_code"]) if spec["department_code"] else None,
                "ward_id": wards.get(spec["ward_number"]),
                "bio": spec["bio"],
                "locality": "Demo Central Civic Zone",
                "identity_ref_hash": hash_fictional_identity(spec["synthetic_id"]),
                "is_supervisor": spec["is_supervisor"],
                "is_active": True,
                "is_demo": True,
            },
            on_conflict="id",
        ).execute()

        generated_lines.append(
            f"{spec['role']} | {spec['username']} | {spec['email']} | {password}\n"
        )
        print(f"[created] {spec['role']} account '{spec['username']}' ({spec['email']})")

    # Seed one demo complaint if none exist for demo_citizen_sb
    citizen_id = created_users.get("demo_citizen_sb")
    if citizen_id:
        existing_c = (
            admin.table("complaints")
            .select("id,complaint_number")
            .eq("user_id", citizen_id)
            .eq("title", "Demo pothole near central civic bus stop")
            .maybe_single()
            .execute()
        )
        if existing_c and existing_c.data:
            print(f"[skip] Demo complaint {existing_c.data['complaint_number']} already exists.")
        else:
            inserted = (
                admin.table("complaints")
                .insert(
                    {
                        "user_id": citizen_id,
                        "department_id": depts["ROADS"],
                        "ward_id": wards.get("DEMO-01"),
                        "title": "Demo pothole near central civic bus stop",
                        "description": (
                            "Fictional sample complaint for Phase 4 Supabase integration testing. "
                            "Surface damage reported beside the demo bus shelter."
                        ),
                        "category": "Road pothole",
                        "priority": "high",
                        "status": "Submitted",
                        "locality_text": "Demo Central Civic Zone, Demo City",
                        "latitude": 13.0827,
                        "longitude": 80.2707,
                        "ai_classification": "Road pothole",
                        "ai_confidence": 96.00,
                        "is_demo": True,
                    }
                )
                .execute()
            )
            num = inserted.data[0]["complaint_number"]
            print(f"[created] Demo complaint {num}")
        row = existing_c.data if existing_c and existing_c.data else inserted.data[0]
        attach_demo_photo(admin, row["id"])

    if generated_lines:
        mode = "a" if creds_path.exists() else "w"
        with creds_path.open(mode, encoding="utf-8") as fh:
            if mode == "w":
                fh.write("# Fictional Supabase demo credentials (GITIGNORED – keep private)\n")
                fh.write("# role | username | email | password\n")
            fh.writelines(generated_lines)
        print(f"Saved newly generated demo credentials to: {creds_path}")

    print("Supabase demo seeding completed.")


if __name__ == "__main__":
    try:
        seed()
    except SupabaseNotConfiguredError as exc:
        print(f"NOT CONFIGURED: {exc}")
        sys.exit(2)
