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
            change(officer, status="in_progress")
            self.assertEqual(stats()["progress"], 1)
            change(officer, status="awaiting", confirmed=True, text="Fixed", images=[picture])
            self.assertEqual(stats()["awaiting"], 1)
            self.assertEqual(stats()["solved"], 1)
            self.assertTrue(any(u.get("image_path") for u in complaint["complaint_updates"]))
            change(resident, "confirm")
            self.assertEqual(stats()["confirmed"], 1)
            change(resident, "reopen", text="Still damaged")
            self.assertEqual(stats()["pending"], 1)
            self.assertEqual(stats()["solved"], 0)
            self.assertEqual(tables["notifications"].insert.call_args.args[0][0]["user_id"], officer["id"])
            reports.insert.assert_called_once()
