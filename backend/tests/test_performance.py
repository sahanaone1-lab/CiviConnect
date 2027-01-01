"""Offline contract checks for Supabase requests. No database or Storage writes."""

from base64 import b64encode
from datetime import datetime, timezone
from io import BytesIO
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock, patch
from uuid import uuid4
from PIL import Image
from fastapi import HTTPException
from app import api, performance


def photo():
    out = BytesIO()
    Image.new("RGB", (1200, 600), "teal").save(out, "JPEG")
    return out.getvalue()


class PortalTests(TestCase):
    def test_private_object_paths(self):
        with patch.object(performance, "get_config", return_value=SimpleNamespace(host="test.supabase.co")):
            url = "https://test.supabase.co/storage/v1/object/sign/photos/a%20b.jpg?token=expired"
            self.assertEqual(performance.object_path("photos", url), "a b.jpg")
            self.assertEqual(performance.object_path("photos", "/photos/abc.jpg"), "abc.jpg")
            for invalid in (url.replace("test.", "other."), url.replace("/photos/", "/other/"), "../x"):
                with self.assertRaises(HTTPException):
                    performance.object_path("photos", invalid)

    def test_history_preserves_each_resolution_once(self):
        user = dict(id="user", staff=False, supervisor=False, profile={})
        stamp = "2026-12-10T08:00:00+00:00"
        c = dict(
            id="case",
            is_demo=False,
            user_id="user",
            title="Broken path",
            submitted_at=stamp,
            resolution_image_url="legacy-after2.jpg",
            resolution_notes="Repaired",
            complaint_images=[
                dict(
                    id=str(n),
                    storage_path=f"after{n}.jpg",
                    storage_provider="s3",
                    s3_key=f"resolutions/case/after{n}.jpg",
                    thumbnail_key=f"thumbnails/resolutions/case/after{n}.webp",
                    etag=f"etag-{n}",
                    alt_text="",
                    image_kind="resolution",
                    created_at=stamp,
                )
                for n in [1, 2]
            ],
            complaint_updates=[
                dict(id="review", event_type="awaiting", actor_id="team", detail="", created_at=stamp),
                dict(id="work", event_type="completed", actor_id="team", detail="Repaired", created_at=stamp),
                dict(
                    id="event",
                    event_type="photo",
                    actor_id="team",
                    detail="Photo",
                    created_at=stamp,
                    image_path="legacy-after1.jpg",
                    image_provider="s3",
                    image_s3_key="resolutions/case/after1.jpg",
                ),
            ],
        )
        with patch.object(api.s3, "get_public_url", side_effect=lambda k, version=None: f"https://cf.test/{k}?v={version}"):
            updates = api._history(c, user, {"team": {"name": "Officer"}}, "Roads")
        self.assertEqual(
            [u["status"] for u in updates], ["reported", "completed", "photo", "awaiting", "photo"]
        )
        self.assertEqual(updates[1]["actor"], "Officer")
        self.assertEqual(updates[1]["detail"], "Repaired")
        self.assertEqual(
            [u["completion"] for u in updates if u.get("completion")],
            [
                "https://cf.test/resolutions/case/after1.jpg?v=etag-1",
                "https://cf.test/resolutions/case/after2.jpg?v=etag-2",
            ],
        )

    def test_pictures_deduplicates_legacy_and_s3_and_keeps_multi_image(self):
        user = dict(id="user", staff=False, supervisor=False, profile={})
        stamp = "2026-12-10T08:00:00+00:00"
        c = dict(
            id="case",
            image_url="complaints/legacy-uuid.jpg",
            complaint_images=[
                dict(
                    id="1",
                    storage_path="complaints/legacy-uuid.jpg",
                    storage_provider="s3",
                    s3_key="complaints/case/migrated-1.jpg",
                    thumbnail_key="thumbnails/complaints/case/migrated-1.webp",
                    etag="hash-1",
                    alt_text="Photo 1",
                    image_kind="evidence",
                    created_at=stamp,
                ),
                # Duplicate row pointing at same content ETag
                dict(
                    id="2",
                    storage_path="complaints/legacy-dup.jpg",
                    storage_provider="s3",
                    s3_key="complaints/case/migrated-dup.jpg",
                    thumbnail_key="thumbnails/complaints/case/migrated-dup.webp",
                    etag="hash-1",
                    alt_text="Dup",
                    image_kind="evidence",
                    created_at=stamp,
                ),
                # Genuine second photo with different ETag
                dict(
                    id="3",
                    storage_path="complaints/legacy-2.jpg",
                    storage_provider="s3",
                    s3_key="complaints/case/migrated-2.jpg",
                    thumbnail_key="thumbnails/complaints/case/migrated-2.webp",
                    etag="hash-2",
                    alt_text="Photo 2",
                    image_kind="evidence",
                    created_at=stamp,
                ),
            ],
        )
        with patch.object(api.s3, "get_public_url", side_effect=lambda k, version=None: f"https://cf.test/{k}?v={version}"):
            pics = list(api._pictures(c, "photo", user).values())
        self.assertEqual(len(pics), 2)
        self.assertEqual(
            [p["url"] for p in pics],
            [
                "https://cf.test/complaints/case/migrated-1.jpg?v=hash-1",
                "https://cf.test/complaints/case/migrated-2.jpg?v=hash-2",
            ],
        )
        self.assertTrue(all("/api/image/" not in p["url"] for p in pics))

    def test_progress_scopes_complaint_before_reading_history(self):
        user = dict(id=str(uuid4()), staff=False)
        with patch.object(api, "get_supabase_admin_client") as admin:
            query = admin.return_value.table.return_value.select.return_value
            scoped = query.is_.return_value.or_.return_value
            scoped.eq.return_value.eq.return_value.maybe_single.return_value.execute.return_value = None
            with self.assertRaises(HTTPException) as missing:
                api.progress(uuid4(), user)
            self.assertEqual(missing.exception.status_code, 404)
            query.is_.assert_called_once_with("deleted_at", "null")
            query.is_.return_value.or_.assert_called_once_with("is_public.eq.true,user_id.eq." + user["id"])

    def test_thumbnail_cache(self):
        payload = photo()
        with patch.object(performance, "get_supabase_admin_client") as client:
            download = client.return_value.storage.from_.return_value.download
            download.return_value = payload
            path = str(uuid4())
            for width in (480, 960, 480):
                result = performance.media("bucket", path, width)
                with Image.open(BytesIO(result)) as im:
                    self.assertEqual(im.size, (width, width // 2))
                    self.assertEqual(im.format, "WEBP")
            self.assertEqual(performance.media("bucket", path, 0), payload)
            download.assert_called_once_with(path)

    def test_scoped_statistics(self):
        stamp = "2026-12-10T08:00:00+00:00"

        def item(assigned, status, *events):
            return dict(
                assigned_officer_id=assigned,
                status=status,
                submitted_at=stamp,
                complaint_updates=[
                    dict(actor_id=actor, event_type=event, created_at=stamp) for actor, event in events
                ],
            )

        self.assertEqual(
            performance.statistics(
                [
                    item("A", "Submitted"),
                    item("A", "In Progress", ("A", "viewed"), ("A", "in_progress")),
                    item(None, "Awaiting Citizen Confirmation", ("A", "photo"), ("A", "completed")),
                    item(
                        None, "Confirmed Resolved", ("A", "completed"), ("A", "awaiting"), ("B", "resolved")
                    ),
                    item(None, "Viewed", ("A", "viewed"), ("A", "completed")),
                    item("B", "In Progress", ("B", "in_progress")),
                    item(None, "Submitted", ("A", "classified")),
                ],
                "A",
            ),
            dict(handled=5, progress=1, solved=2, pending=3, awaiting=1, confirmed=1, averageHours=0),
        )

    def test_handoff_and_empty_statistics(self):
        events = [
            dict(actor_id="A", event_type="viewed", created_at="2026-12-01T11:00:00+00:00"),
            dict(actor_id="B", event_type="in_progress", created_at="2026-12-01T12:00:00+00:00"),
        ]
        rows = [dict(status="In Progress", complaint_updates=events)]
        self.assertEqual(performance.statistics(rows, "A")["handled"], 1)
        self.assertEqual(performance.statistics(rows, "A")["pending"], 0)
        self.assertEqual(performance.statistics(rows, "B")["progress"], 1)
        self.assertEqual(performance.statistics(rows, "C"), performance.statistics([], "C"))

    def test_thumbnail_failure_does_not_hide_original(self):
        path = str(uuid4())
        with patch.object(performance, "get_supabase_admin_client") as client:
            download = client.return_value.storage.from_.return_value.download
            download.side_effect = [OSError(), photo()]
            with self.assertRaises(HTTPException) as error:
                performance.media("bucket", path, 480)
            self.assertEqual(error.exception.status_code, 503)
            self.assertEqual(performance.media("bucket", path, 0), photo())

    def test_submit_work_confirm_reopen(self):
        # Exercise real route handlers with the Supabase SDK boundary mocked.
        db = MagicMock()
        tables = {
            name: MagicMock()
            for name in [
                "complaints",
                "departments",
                "complaint_images",
                "complaint_updates",
                "notifications",
                "users",
            ]
        }
        db.table.side_effect = tables.__getitem__
        now = datetime.now(timezone.utc).isoformat()
        cid = str(uuid4())
        dept = str(uuid4())
        complaint = dict(id=cid, complaint_number="CC-TEST", submitted_at=now, complaint_updates=[])

        def insert(values):
            complaint.update(values)
            return SimpleNamespace(execute=lambda: SimpleNamespace(data=[complaint]))

        def update(values):
            def apply():
                complaint.update(values)
                return SimpleNamespace(data=[complaint])

            return SimpleNamespace(eq=lambda *args: SimpleNamespace(execute=apply))

        def log(values):
            for entry in (values if isinstance(values, list) else [values]):
                complaint["complaint_updates"].append(
                    dict(entry, created_at=datetime.now(timezone.utc).isoformat())
                )
            return MagicMock()

        reports = tables["complaints"]
        reports.insert.side_effect = insert
        reports.update.side_effect = update
        reports.select.return_value.eq.return_value.is_.return_value.maybe_single.return_value.execute.return_value.data = (
            complaint
        )
        tables[
            "departments"
        ].select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
            "id": dept
        }
        tables["complaint_updates"].insert.side_effect = log
        officer = dict(
            id=str(uuid4()),
            staff=True,
            admin=False,
            supervisor=False,
            profile={"department_id": dept},
            access_token="test",
        )
        resident = dict(id=str(uuid4()), staff=False, profile={}, access_token="test")
        tables[
            "users"
        ].select.return_value.in_.return_value.eq.return_value.is_.return_value.execute.return_value.data = [
            dict(id=officer["id"], department_id=dept, role="authority", is_supervisor=False)
        ]
        picture = "data:image/jpeg;base64," + b64encode(photo()).decode()

        def change(user, kind="status", **fields):
            api.action(cid, api.Action(kind=kind, **fields), user)

        def stats():
            return performance.statistics([complaint], officer["id"])

        with patch.object(api, "get_supabase_admin_client", return_value=db), patch.object(
            api, "get_supabase_user_client", return_value=db
        ), patch.object(api.s3, "is_s3_ready", return_value=True), patch.object(
            api.s3, "upload_bytes", return_value={"etag": "mock-etag"}
        ), patch.object(
            api.s3, "ensure_thumbnail", return_value=("thumbnails/mock.webp", 100)
        ):
            api.report(
                api.Report(
                    title="Pothole on the road",
                    description="Road surface damaged by rain.",
                    locality="Test area",
                    category="Roads & Potholes",
                    images=[picture],
                ),
                resident,
            )
            self.assertEqual(complaint["status"], "Submitted")
            with self.assertRaises(HTTPException):
                change(resident, status="verified")
            with self.assertRaises(HTTPException):
                change(dict(officer, profile={}), status="verified")
            change(officer, status="verified")
            self.assertEqual(complaint["status"], "Viewed")
            change(officer, "remark", text="Crew dispatched")
            alert = tables["notifications"].insert.call_args.args[0]
            self.assertEqual(alert["user_id"], resident["id"])
            self.assertIn("Crew dispatched", alert["description"])
            change(officer, status="in_progress")
            self.assertEqual(stats()["progress"], 1)
            change(officer, status="awaiting", confirmed=True, text="Fixed", images=[picture])
            self.assertEqual(stats()["awaiting"], 1)
            self.assertEqual(stats()["solved"], 1)
            self.assertTrue(any(u.get("image_path") for u in complaint["complaint_updates"]))
            self.assertEqual(complaint["complaint_updates"][-1]["event_type"], "awaiting")
            with self.assertRaises(HTTPException) as denied:
                change(dict(resident, id=str(uuid4())), "confirm")
            self.assertEqual(denied.exception.status_code, 403)
            change(resident, "confirm")
            self.assertEqual(stats()["confirmed"], 1)
            change(resident, "reopen", text="Still damaged")
            self.assertEqual(stats()["pending"], 1)
            self.assertEqual(stats()["solved"], 0)
            self.assertEqual(tables["notifications"].insert.call_args.args[0][0]["user_id"], officer["id"])
            reports.insert.assert_called_once()

    def test_fast_comment_uses_cached_meta_and_queues_notification(self):
        from fastapi import BackgroundTasks
        from app import communication as comm

        rid = uuid4()
        owner_id = str(uuid4())
        commenter_id = str(uuid4())
        stamp = datetime.now(timezone.utc).isoformat()
        perf_meta = dict(
            id=str(rid),
            user_id=owner_id,
            department_id=None,
            ward_id=None,
            assigned_officer_id=None,
            complaint_number="CC-FAST",
            title="Fast comment test",
            is_public=True,
            deleted_at=None,
        )
        performance.complaint_meta.put(str(rid), perf_meta)
        db = MagicMock()
        db.table.return_value.insert.return_value.execute.return_value.data = [
            dict(id=str(uuid4()), created_at=stamp)
        ]
        tasks = BackgroundTasks()
        commenter = dict(id=commenter_id, staff=False, admin=False, supervisor=False, profile={})
        with patch.object(comm, "db", return_value=db):
            res = comm.post_comment(rid, comm.Message(text="Quick update"), tasks, commenter)
        self.assertIn("id", res)
        self.assertIn("timeAgo", res)
        # Only a single insert query was issued (no redundant complaints SELECT!)
        db.table.assert_called_once_with("complaint_comments")
        self.assertEqual(len(tasks.tasks), 1)
        performance.complaint_meta.delete(str(rid))

    def test_chat_access_for_assigned_and_unassigned_complaints(self):
        from app import communication as comm

        owner = dict(id="owner", staff=False, admin=False, supervisor=False, profile={})
        other = dict(id="other", staff=False, admin=False, supervisor=False, profile={})
        dept_officer = dict(
            id="off1", staff=True, admin=False, supervisor=False, profile={"department_id": "d1"}
        )
        other_dept = dict(
            id="off2", staff=True, admin=False, supervisor=False, profile={"department_id": "d2"}
        )
        assigned_c = dict(user_id="owner", department_id="d1", ward_id=None, assigned_officer_id="off1")
        unassigned_c = dict(user_id="owner", department_id="d1", ward_id=None, assigned_officer_id=None)

        self.assertTrue(comm.allowed(assigned_c, owner))
        self.assertFalse(comm.allowed(assigned_c, other))
        self.assertTrue(comm.allowed(assigned_c, dept_officer))
        self.assertFalse(comm.allowed(assigned_c, other_dept))

        self.assertTrue(comm.allowed(unassigned_c, owner))
        self.assertFalse(comm.allowed(unassigned_c, other))
        self.assertTrue(comm.allowed(unassigned_c, dept_officer))
        self.assertFalse(comm.allowed(unassigned_c, other_dept))

        threads = [
            dict(officer_id="off1", updated_at="2026-12-01T10:00:00Z", closed_at=None),
            dict(officer_id="sup1", updated_at="2026-12-01T12:00:00Z", closed_at=None),
        ]
        self.assertEqual(
            comm.active_thread(dict(unassigned_c, complaint_chats=threads), owner)["officer_id"], "sup1"
        )
        self.assertEqual(
            comm.active_thread(dict(unassigned_c, complaint_chats=threads), dept_officer)["officer_id"],
            "off1",
        )

    def test_deleted_comments_and_chat_audit_names_and_redaction(self):
        from app import communication as comm

        rid = uuid4()
        stamp = datetime.now(timezone.utc).isoformat()
        staff_user = dict(
            id="off1", staff=True, admin=False, supervisor=False, profile={"department_id": "d1"}
        )
        citizen_user = dict(id="cit1", staff=False, admin=False, supervisor=False, profile={})
        c_meta = dict(
            id=str(rid),
            user_id="cit1",
            department_id="d1",
            ward_id=None,
            assigned_officer_id="off1",
            complaint_number="CC-1",
            title="Test",
            is_public=True,
        )
        names = {"cit1": "Asha", "off1": "Officer Rao"}
        db = MagicMock()
        db.table.return_value.select.return_value.eq.return_value.not_.is_.return_value.order.return_value.execute.return_value.data = [
            dict(
                id="m1",
                user_id="cit1",
                body="Original deleted text",
                created_at=stamp,
                deleted_at=stamp,
                deleted_by="cit1",
                deletion_reason="Typo",
            )
        ]
        with patch.object(comm, "report", return_value=c_meta), patch.object(
            comm, "db", return_value=db
        ), patch.object(comm, "_account_names", return_value=names):
            audit = comm.history(rid, staff_user)
        self.assertEqual(audit[0]["sender_name"], "Asha")
        self.assertEqual(audit[0]["deleted_by_name"], "Asha")
        self.assertEqual(audit[0]["body"], "Original deleted text")

        msg_row = dict(
            id="cm1",
            sender_id="cit1",
            body="Secret deleted chat",
            created_at=stamp,
            deleted_at=stamp,
            deleted_by="cit1",
            deletion_reason="Private typo",
            has_photo=True,
        )
        with patch.object(
            comm, "thread", return_value=(c_meta, dict(id="t1", closed_at=None))
        ), patch.object(performance, "rows", return_value=[dict(msg_row)]), patch.object(
            comm, "_account_names", return_value=names
        ):
            citizen_view = comm.chat(rid, citizen_user)["messages"][0]
        self.assertEqual(citizen_view["body"], "")
        self.assertIsNone(citizen_view["photo"])
        self.assertIsNone(citizen_view["deletion_reason"])
        self.assertEqual(citizen_view["sender_name"], "Asha")

        with patch.object(
            comm, "thread", return_value=(c_meta, dict(id="t1", closed_at=None))
        ), patch.object(performance, "rows", return_value=[dict(msg_row)]), patch.object(
            comm, "_account_names", return_value=names
        ):
            staff_view = comm.chat(rid, staff_user)["messages"][0]
        self.assertEqual(staff_view["body"], "Secret deleted chat")
        self.assertIn("/chat-photo/cm1", staff_view["photo"])
        self.assertEqual(staff_view["deletion_reason"], "Private typo")
        self.assertEqual(staff_view["sender_name"], "Asha")
        self.assertEqual(staff_view["deleted_by_name"], "Asha")
