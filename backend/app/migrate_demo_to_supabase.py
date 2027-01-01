"""One-shot idempotent migration of seed_demo.py, seed_authority.py, workflow.py
metadata, and all 40 images in backend/demo_media/ into Supabase PostgreSQL +
Supabase Storage (complaint-images & resolution-images).

Run from CiviConnect/backend:
    .\\.venv\\Scripts\\python.exe -m app.migrate_demo_to_supabase

Safe to re-run: skips already-existing users, complaints, and uploaded media.
Generated passwords are stored privately in backend/data/supabase-demo-credentials.txt
(gitignored).
"""

from __future__ import annotations

import random
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import authority as auth_mod
from . import seed_authority as sa
from . import seed_demo as sd
from . import workflow as wf
from .core.supabase_client import get_config, get_supabase_admin_client
from .services.supabase_service import UI_TO_DB_CATEGORY, hash_fictional_identity

DEPT_TO_CODE = {
    wf.ROADS: "ROADS",
    wf.WATER: "WATER",
    wf.DRAIN: "DRAIN",
    wf.WASTE: "WASTE",
    wf.LIGHT: "LIGHT",
    wf.PUBLIC: "PUBLIC",
}

STATUS_TO_DB = {
    "reported": "Submitted",
    "classified": "Submitted",
    "forwarded": "Submitted",
    "verified": "Viewed",
    "in_progress": "In Progress",
    "awaiting": "Awaiting Citizen Confirmation",
    "resolved": "Confirmed Resolved",
    "reopened": "Reopened",
}

CONFIDENCES = [96, 94, 92, 90, 93, 98, 95, 92, 91, 88, 94, 96, 89, 93, 90]
AGES_MINUTES = [
    75,
    118,
    184,
    260,
    320,
    405,
    570,
    780,
    1200,
    1700,
    2440,
    3290,
    4320,
    6000,
    8900,
]

MEDIA_DIR = Path(__file__).resolve().parents[1] / "demo_media"
CREDS_PATH = Path(__file__).resolve().parents[1] / "data" / "supabase-demo-credentials.txt"


def _upload_media(admin, bucket: str, path: str, image_key: str) -> str:
    data = (MEDIA_DIR / f"{image_key}.jpg").read_bytes()
    admin.storage.from_(bucket).upload(
        path,
        data,
        file_options={"content-type": "image/jpeg", "upsert": "true"},
    )
    return path


def _ensure_user(
    admin,
    *,
    username: str,
    full_name: str,
    email: str,
    role: str,
    department_id: str | None,
    ward_id: str | None,
    locality: str,
    bio: str,
    avatar_key: str | None,
    is_supervisor: bool,
    joined_iso: str | None,
    complaint_bucket: str,
    cred_lines: list[str],
) -> str:
    existing = (
        admin.table("users")
        .select("id")
        .eq("username", username)
        .maybe_single()
        .execute()
    )
    if existing and existing.data:
        return existing.data["id"]

    password = secrets.token_urlsafe(15)
    auth_res = admin.auth.admin.create_user(
        {
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {
                "full_name": full_name,
                "username": username,
            },
        }
    )
    uid = auth_res.user.id

    avatar_path = None
    if avatar_key and (MEDIA_DIR / f"{avatar_key}.jpg").exists():
        # Store inside non-PII UUID path under complaint-images
        avatar_path = _upload_media(
            admin,
            complaint_bucket,
            f"complaints/avatars/{uuid.uuid5(uuid.NAMESPACE_DNS, f'civic-{username}')}.jpg",
            avatar_key,
        )

    synthetic_id = f"0000{secrets.randbelow(100000000):08d}"
    row = {
        "id": uid,
        "full_name": full_name,
        "username": username,
        "email": email,
        "role": role,
        "department_id": department_id,
        "ward_id": ward_id,
        "profile_image": avatar_path,
        "bio": bio[:240],
        "locality": locality[:150],
        "identity_ref_hash": hash_fictional_identity(synthetic_id),
        "is_supervisor": is_supervisor,
        "is_active": True,
        "is_demo": True,
    }
    if joined_iso:
        row["created_at"] = joined_iso

    admin.table("users").upsert(row, on_conflict="id").execute()
    cred_lines.append(f"{role} | {username} | {email} | {password}\n")
    return uid


def run() -> None:
    cfg = get_config()
    admin = get_supabase_admin_client()
    rng = random.Random(3908)
    now = datetime.now(timezone.utc)

    # 1. Load departments & wards from Supabase
    depts = {
        r["department_code"]: r["id"]
        for r in (admin.table("departments").select("id,department_code").execute().data or [])
    }
    wards = (
        admin.table("wards")
        .select("id,ward_number")
        .order("ward_number")
        .execute()
        .data
        or []
    )
    ward_ids = [w["id"] for w in wards]
    default_ward_id = ward_ids[0] if ward_ids else None

    print(f"Loaded {len(depts)} departments and {len(wards)} wards from Supabase.")

    cred_lines: list[str] = []
    people_ids: list[str] = []

    # 2. Seed all 16 PEOPLE from seed_demo.py + avatars people0..people15
    print("Seeding 16 demo accounts and avatars from seed_demo.py...")
    for i, (name, handle, area, bio) in enumerate(sd.PEOPLE):
        is_authority = i == 15
        role = "authority" if is_authority else "citizen"
        joined_iso = (now - timedelta(days=45 + i * 13)).isoformat()
        uid = _ensure_user(
            admin,
            username=handle,
            full_name=name,
            email=f"{handle}@civicconnect.example",
            role=role,
            department_id=depts["PUBLIC"] if is_authority else None,
            ward_id=ward_ids[i % len(ward_ids)] if ward_ids else None,
            locality=f"{area}, Chennai",
            bio=bio,
            avatar_key=f"people{i}",
            is_supervisor=is_authority,
            joined_iso=joined_iso,
            complaint_bucket=cfg.complaint_bucket,
            cred_lines=cred_lines,
        )
        people_ids.append(uid)
    print(f"  -> {len(people_ids)} accounts ready.")

    # 3. Seed 2 extra department officers from seed_authority.py
    for handle, name, dept_name in [
        ("demo_roads", "Dev Narain", wf.ROADS),
        ("demo_water", "Hari Anand", wf.WATER),
    ]:
        _ensure_user(
            admin,
            username=handle,
            full_name=name,
            email=f"{handle}@civicconnect.example",
            role="authority",
            department_id=depts[DEPT_TO_CODE[dept_name]],
            ward_id=default_ward_id,
            locality="Chennai",
            bio=f"Fictional demo officer for {dept_name}.",
            avatar_key=None,
            is_supervisor=False,
            joined_iso=None,
            complaint_bucket=cfg.complaint_bucket,
            cred_lines=cred_lines,
        )
    print("  -> 2 extra department officers (demo_roads, demo_water) ready.")

    # 4. Seed citizen follow graph
    follow_rows = []
    for i, uid in enumerate(people_ids[:15]):
        choices = [x for x in people_ids[:15] if x != uid]
        targets = (
            [people_ids[j] for j in (1, 4, 5, 7, 10)]
            if i == 0
            else rng.sample(choices, 4 + i % 6)
        )
        for target in targets:
            follow_rows.append({"follower_id": uid, "following_id": target})
    if follow_rows:
        admin.table("user_follows").upsert(
            follow_rows, on_conflict="follower_id,following_id"
        ).execute()
    print(f"  -> {len(follow_rows)} follow relationships synced.")

    staff_id = people_ids[-1]
    category_keys = list(wf.EXAMPLES.keys())
    uploaded_complaint_images = 0
    uploaded_resolution_images = 0
    created_complaints = 0

    # 5. Seed all 15 POSTS from seed_demo.py + workflow.py classifications + media
    print("Seeding 15 demo complaints, workflow metadata, photos, updates, comments & reactions...")
    for index in reversed(range(len(sd.POSTS))):
        (
            key,
            person_idx,
            cat_idx,
            area,
            title,
            description,
            detection,
            dept_name,
            raw_priority,
            reason,
            raw_status,
            remark,
            replies,
        ) = sd.POSTS[index]

        author_id = people_ids[person_idx]
        dept_id = depts[DEPT_TO_CODE[dept_name]]
        ward_id = ward_ids[index % len(ward_ids)] if ward_ids else None
        ui_category = category_keys[cat_idx]
        db_category = UI_TO_DB_CATEGORY[ui_category]
        db_priority = auth_mod.band(raw_priority, ui_category)
        if db_priority not in ("critical", "high", "low"):
            db_priority = "high"
        db_status = STATUS_TO_DB[raw_status]
        submitted_at = now - timedelta(minutes=AGES_MINUTES[index])
        officer_name = wf.OFFICERS[dept_name]
        confidence = float(CONFIDENCES[index])

        existing_c = (
            admin.table("complaints")
            .select("id")
            .eq("title", title)
            .eq("user_id", author_id)
            .maybe_single()
            .execute()
        )
        if existing_c and existing_c.data:
            print(f"  [skip] {title}")
            continue

        # Upload complaint photo (non-PII deterministic UUID path)
        img_path = _upload_media(
            admin,
            cfg.complaint_bucket,
            f"complaints/{uuid.uuid5(uuid.NAMESPACE_DNS, f'civic-post-{key}')}.jpg",
            key,
        )
        uploaded_complaint_images += 1

        # Upload resolution ("after") photo if present in AFTER
        after_path = None
        if key in sd.AFTER:
            after_key = sd.AFTER[key]
            after_path = _upload_media(
                admin,
                cfg.resolution_bucket,
                f"resolutions/{uuid.uuid5(uuid.NAMESPACE_DNS, f'civic-after-{after_key}')}.jpg",
                after_key,
            )
            uploaded_resolution_images += 1

        res = (
            admin.table("complaints")
            .insert(
                {
                    "user_id": author_id,
                    "department_id": dept_id,
                    "ward_id": ward_id,
                    "title": title,
                    "description": description,
                    "category": db_category,
                    "image_url": img_path,
                    "priority": db_priority,
                    "status": db_status,
                    "ai_classification": detection,
                    "ai_confidence": confidence,
                    "locality_text": f"{area}, Chennai",
                    "resolution_notes": remark if raw_status in ("awaiting", "resolved") else None,
                    "resolution_image_url": after_path,
                    "share_count": rng.randint(1, 6),
                    "is_public": True,
                    "is_demo": True,
                    "submitted_at": submitted_at.isoformat(),
                }
            )
            .execute()
        )
        complaint_id = res.data[0]["id"]
        created_complaints += 1

        # complaint_images table
        ci_rows = [
            {
                "complaint_id": complaint_id,
                "storage_path": img_path,
                "alt_text": title,
                "image_kind": "evidence",
                "uploaded_by": author_id,
            }
        ]
        if after_path:
            ci_rows.append(
                {
                    "complaint_id": complaint_id,
                    "storage_path": after_path,
                    "alt_text": f"Resolution photo for {title}",
                    "image_kind": "resolution",
                    "uploaded_by": staff_id,
                }
            )
        admin.table("complaint_images").upsert(
            ci_rows, on_conflict="storage_path"
        ).execute()

        # Comments
        others = [x for x in people_ids[:15] if x != author_id]
        commenters = (
            [people_ids[1], people_ids[4], people_ids[5]]
            if index == 0
            else rng.sample(others, min(len(replies), len(others)))
        )
        comment_rows = [
            {
                "complaint_id": complaint_id,
                "user_id": commenter,
                "body": reply,
                "created_at": (
                    submitted_at + timedelta(minutes=AGES_MINUTES[index] * (j + 1) // 4)
                ).isoformat(),
            }
            for j, (commenter, reply) in enumerate(zip(commenters, replies))
        ]
        if comment_rows:
            admin.table("complaint_comments").insert(comment_rows).execute()

        # Reactions (affected triggers complaints.affected_count sync automatically!)
        reaction_rows = []
        affected_count = max(
            1,
            {"critical": 12, "high": 9, "medium": 6, "low": 3}[raw_priority] - index % 3,
        )
        for kind, count in [("affected", affected_count), ("bookmark", 3), ("follow", 4)]:
            for actor in rng.sample(others, min(count, len(others))):
                reaction_rows.append(
                    {"user_id": actor, "complaint_id": complaint_id, "kind": kind}
                )
        if reaction_rows:
            admin.table("complaint_reactions").upsert(
                reaction_rows, on_conflict="user_id,complaint_id,kind"
            ).execute()

        # Timeline updates (matching workflow.py stages)
        age_sec = AGES_MINUTES[index] * 60
        steps = [
            ("submitted", title),
            ("classified", f"Rule-based classification · {detection} ({confidence:.0f}%) · {reason}"),
            ("forwarded", f"{dept_name} received the complaint. Assigned to {officer_name}."),
            ("viewed", remark if raw_status == "verified" else f"{officer_name} reviewed the location and photo."),
            ("in_progress", remark if raw_status == "in_progress" else "Field crew started work at the reported location."),
            ("completed", remark),
            ("photo", "Completion photograph attached."),
            ("awaiting", "Please confirm the repair or reopen this complaint."),
            ("resolved", "I checked the site and can confirm the work is complete."),
        ]
        update_rows = []
        for j, (event_type, detail) in enumerate(steps):
            update_rows.append(
                {
                    "complaint_id": complaint_id,
                    "actor_id": author_id if event_type in ("submitted", "resolved") else staff_id,
                    "event_type": event_type,
                    "detail": detail[:2000],
                    "image_path": after_path if event_type == "photo" else None,
                    "created_at": (
                        submitted_at + timedelta(seconds=(60 if j == 1 else age_sec * j // 9))
                    ).isoformat(),
                }
            )
            if event_type == {"reported": "submitted", "verified": "viewed"}.get(raw_status, raw_status):
                break
        admin.table("complaint_updates").insert(update_rows).execute()

    # 6. Seed the 4 extra demo reports (q0..q3) from seed_authority.py
    print("Seeding 4 extra reports (q0..q3) from seed_authority.py...")
    for n, (title, description, area, cat_idx, _count) in enumerate(sa.EXTRA):
        key = f"q{n}"
        author_id = people_ids[n]
        existing_q = (
            admin.table("complaints")
            .select("id")
            .eq("title", title)
            .eq("user_id", author_id)
            .maybe_single()
            .execute()
        )
        if existing_q and existing_q.data:
            print(f"  [skip] {title}")
            continue
        ui_category = category_keys[cat_idx]
        detection, score, dept_name, raw_severity, reason = wf.prediction(ui_category, title)
        db_priority = auth_mod.band(raw_severity, ui_category)
        if "pothole" in title.lower() and "deep" in title.lower():
            db_priority = "critical"
        img_path = _upload_media(
            admin,
            cfg.complaint_bucket,
            f"complaints/{uuid.uuid5(uuid.NAMESPACE_DNS, f'civic-extra-{key}')}.jpg",
            key,
        )
        uploaded_complaint_images += 1
        res = (
            admin.table("complaints")
            .insert(
                {
                    "user_id": author_id,
                    "department_id": depts[DEPT_TO_CODE[dept_name]],
                    "ward_id": ward_ids[n % len(ward_ids)] if ward_ids else None,
                    "title": title,
                    "description": description,
                    "category": UI_TO_DB_CATEGORY[ui_category],
                    "image_url": img_path,
                    "priority": db_priority,
                    "status": "Submitted",
                    "ai_classification": detection,
                    "ai_confidence": float(score),
                    "locality_text": f"{area}, Chennai",
                    "is_public": True,
                    "is_demo": True,
                }
            )
            .execute()
        )
        cid = res.data[0]["id"]
        created_complaints += 1
        admin.table("complaint_images").upsert(
            [
                {
                    "complaint_id": cid,
                    "storage_path": img_path,
                    "alt_text": title,
                    "image_kind": "evidence",
                    "uploaded_by": author_id,
                }
            ],
            on_conflict="storage_path",
        ).execute()
        admin.table("complaint_updates").insert(
            [
                {"complaint_id": cid, "actor_id": author_id, "event_type": "submitted", "detail": title},
                {
                    "complaint_id": cid,
                    "actor_id": staff_id,
                    "event_type": "classified",
                    "detail": f"Rule-based classification · {detection} ({score}%) · {reason}",
                },
            ]
        ).execute()

    if cred_lines:
        CREDS_PATH.parent.mkdir(parents=True, exist_ok=True)
        mode = "a" if CREDS_PATH.exists() else "w"
        with CREDS_PATH.open(mode, encoding="utf-8") as fh:
            if mode == "w":
                fh.write("# Fictional Supabase demo credentials (GITIGNORED – keep private)\n")
                fh.write("# role | username | email | password\n")
            fh.writelines(cred_lines)
        print(f"Appended {len(cred_lines)} new demo account credentials to {CREDS_PATH}")

    print(
        f"DONE! Created {created_complaints} complaints, uploaded "
        f"{uploaded_complaint_images} complaint photos, "
        f"{uploaded_resolution_images} resolution photos, and synced avatars/comments/reactions/timelines."
    )


if __name__ == "__main__":
    run()
