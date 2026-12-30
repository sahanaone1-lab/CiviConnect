import base64
import io
import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

storage = tempfile.TemporaryDirectory()
os.environ["CIVIC_DATA"] = storage.name
from app.main import app
from app.api import database
from contextlib import closing
import sqlite3


def client():
    return TestClient(app, headers={"X-Civic": "1"})


def account(name, number):
    return dict(
        name=name,
        username=name,
        aadhaar="0000 0000 " + number,
        password="Example!Passphrase",
        confirm="Example!Passphrase",
    )


def picture():
    stream = io.BytesIO()
    Image.new("RGB", (24, 24)).save(stream, "PNG")
    return "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode()


class CivicTest(unittest.TestCase):
    def test_authentication(self):
        c = client()
        data = account("reader", "1001")
        self.assertEqual(c.get("/health").status_code, 200)
        self.assertEqual(c.get("/api/state").json(), None)
        self.assertEqual(
            c.post(
                "/api/register", json={**data, "aadhaar": "1234 5678 9012"}
            ).status_code,
            400,
        )
        self.assertEqual(
            c.post("/api/register", json={**data, "confirm": "no"}).status_code, 400
        )
        self.assertEqual(
            c.post(
                "/api/register", json={**data, "password": "tiny", "confirm": "tiny"}
            ).status_code,
            400,
        )
        recovery = c.post("/api/register", json=data).json()["recovery"]
        for duplicate in (account("READER", "1002"), account("other", "1001")):
            self.assertEqual(c.post("/api/register", json=duplicate).status_code, 409)
        self.assertEqual(
            c.post("/api/login", json={**data, "password": "wrong"}).status_code, 401
        )
        result = c.post(
            "/api/login", json={**data, "username": data["aadhaar"], "remember": True}
        )
        self.assertIn("HttpOnly", result.headers["set-cookie"])
        self.assertIn("Max-Age", result.headers["set-cookie"])
        reset = dict(username="reader", password="Changed example!", code=recovery)
        self.assertEqual(c.post("/api/reset", json=reset).status_code, 200)
        self.assertEqual(c.post("/api/reset", json=reset).status_code, 400)
        self.assertIsNone(c.get("/api/state").json())
        self.assertEqual(c.post("/api/login", json=reset).status_code, 200)
        self.assertEqual(c.post("/api/logout", json={}).status_code, 200)
        self.assertIsNone(c.get("/api/state").json())
        for secret in (
            recovery,
            data["password"],
            data["aadhaar"].replace(" ", ""),
            reset["password"],
        ):
            self.assertNotIn(secret.encode(), Path(database).read_bytes())

    def test_reports(self):
        owner, neighbour = client(), client()
        for c, data in [
            (owner, account("author", "2001")),
            (neighbour, account("neighbour", "2002")),
        ]:
            self.assertEqual(c.post("/api/register", json=data).status_code, 200)
            self.assertEqual(c.post("/api/login", json=data).status_code, 200)
        payload = dict(
            title="Test issue",
            description="Location and hazard",
            category="Other",
            locality="Test Street",
            images=["bad"],
        )
        self.assertEqual(owner.post("/api/reports", json=payload).status_code, 400)
        payload["images"] = [picture()]
        self.assertEqual(owner.post("/api/reports", json=payload).status_code, 200)
        report = owner.get("/api/state").json()["issues"][0]
        url = "/api/reports/" + report["id"]
        self.assertEqual(client().get(report["imageUrl"]).status_code, 401)
        self.assertEqual(
            neighbour.get(report["imageUrl"]).headers["content-type"], "image/jpeg"
        )
        self.assertEqual(
            neighbour.post(
                "/api/profile",
                json=dict(locality="Test", bio="Test bio", avatar=picture()),
            ).status_code,
            200,
        )
        neighbour.post("/api/follow/author", json={})
        self.assertEqual(neighbour.post(url, json={"kind": "like"}).status_code, 422)
        for kind in ["share", "affected", "comment", "bookmark", "follow"]:
            self.assertEqual(
                neighbour.post(url, json=dict(kind=kind, text="A comment")).status_code,
                200,
            )
        state = neighbour.get("/api/state").json()
        self.assertEqual(state["followingHandles"], ["author"])
        self.assertEqual(neighbour.get(state["me"]["avatar"]).status_code, 200)
        issue = state["issues"][0]
        for key in [
            "isAffectedByMe",
            "isFollowing",
            "isBookmarked",
            "shareCount",
            "affectedCount",
        ]:
            self.assertTrue(issue[key])
        result = owner.get("/api/state").json()
        self.assertEqual(len(result["notifications"]), 3)
        self.assertEqual(result["affectedByUsers"][0]["userHandle"], "neighbour")
        owner.post("/api/read", json={})
        self.assertFalse(owner.get("/api/state").json()["notifications"][0]["unread"])
        change = dict(kind="status", text="Repairs complete", status="resolved")
        self.assertEqual(owner.post(url, json=change).status_code, 403)
        with closing(sqlite3.connect(database)) as db, db:
            db.execute("UPDATE citizens SET staff=1 WHERE handle='author'")
        self.assertEqual(owner.post(url, json=change).status_code, 403)
        self.assertEqual(
            neighbour.get("/api/state").json()["issues"][0]["status"], "forwarded"
        )
        for kind in ["affected", "bookmark", "follow"]:
            self.assertEqual(neighbour.post(url, json=dict(kind=kind)).status_code, 200)
        self.assertEqual(owner.get("/api/state").json()["affectedByUsers"], [])

    def test_seed_and_resolution(self):
        from app.seed_demo import seed
        from unittest.mock import patch
        from app import api

        with tempfile.TemporaryDirectory() as folder, patch.object(
            api, "data", Path(folder)
        ), patch.object(api, "database", Path(folder) / "qa.sqlite"):
            with closing(sqlite3.connect(api.database)) as db, db:
                db.executescript((api.root.parent / "database/schema.sql").read_text())
                seed()
                seed()
                self.assertEqual(
                    db.execute("select count(*) from demo_accounts").fetchone()[0], 16
                )
                self.assertEqual(
                    db.execute("select count(distinct image) from photos").fetchone()[
                        0
                    ],
                    15,
                )
                self.assertFalse(db.execute("pragma foreign_key_check").fetchall())
            passwords = dict(
                line.split(" | ")[:2]
                for line in (api.data / "demo-credentials.txt")
                .read_text()
                .splitlines()[3:]
            )
            owner, other, staff = client(), client(), client()
            for c, handle in [
                (owner, "priya_sharma"),
                (other, "arjun_k"),
                (staff, "demo_authority"),
            ]:
                self.assertEqual(
                    c.post(
                        "/api/login",
                        json=dict(username=handle, password=passwords[handle]),
                    ).status_code,
                    200,
                )
            report = dict(
                title="Road pothole",
                category="Roads & Potholes",
                description="Large hole on the junction",
                locality="Chennai",
                images=[picture()],
            )
            result = owner.post("/api/reports", json=report).json()
            self.assertEqual(result["demo"]["detection"], "Road pothole")
            url = "/api/reports/" + str(int(result["ticketCode"][3:]))
            change = dict(kind="status", status="awaiting", text="Repaired")
            self.assertEqual(owner.post(url, json=change).status_code, 403)
            self.assertEqual(staff.post(url, json=change).status_code, 400)
            ready = {**change, "images": [picture(), picture()], "confirmed": True}
            self.assertEqual(staff.post(url, json=ready).status_code, 409)
            for stage in ["verified", "verified", "in_progress"]:
                self.assertEqual(
                    staff.post(
                        url, json={"kind": "status", "status": stage}
                    ).status_code,
                    200,
                )
            self.assertEqual(
                staff.post(url, json={**ready, "confirmed": False}).status_code, 400
            )
            self.assertEqual(
                staff.post(url, json={**ready, "images": []}).status_code, 400
            )
            self.assertEqual(staff.post(url, json=ready).status_code, 200)
            self.assertEqual(staff.post(url, json=ready).status_code, 409)
            updates = owner.get("/api/state").json()["issues"][0]["updates"]
            self.assertEqual(sum(u["status"] == "verified" for u in updates), 1)
            self.assertEqual(sum(bool(u.get("completion")) for u in updates), 2)
            self.assertEqual(owner.post(url, json={"kind": "reopen"}).status_code, 409)
            self.assertEqual(other.post(url, json={"kind": "confirm"}).status_code, 403)
            for kind in ["feedback", "confirm", "reopen"]:
                self.assertEqual(
                    owner.post(
                        url, json={"kind": kind, "text": "Test response"}
                    ).status_code,
                    200,
                )
            issue = owner.get("/api/state").json()["issues"][0]
            self.assertEqual(issue["status"], "reopened")
            self.assertTrue(any(u.get("completion") for u in issue["updates"]))
