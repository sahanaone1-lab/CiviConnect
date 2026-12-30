from . import authority as auth
from . import workflow as wf
import base64
import hashlib
import hmac
import io
import os
import re
import secrets
import sqlite3
import time
from threading import BoundedSemaphore
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

root = Path(__file__).resolve().parents[1]
data = Path(os.getenv("CIVIC_DATA", root / "data"))
data.mkdir(mode=0o700, exist_ok=True)
key_file = data / "identity.key"
if not key_file.exists():
    with key_file.open("xb") as f:
        f.write(secrets.token_bytes(32))
key = key_file.read_bytes()
database = data / "civic.sqlite"
with sqlite3.connect(database) as init:
    init.execute("PRAGMA foreign_keys=ON")
    legacy = not init.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='authority_scope'"
    ).fetchone()
    init.executescript((root.parent / "database/schema.sql").read_text())
    if legacy:
        auth.grant_coordinator(init)
    auth.route_existing(init)
init.close()
router = APIRouter(prefix="/api")
departments = {
    "Roads & Potholes": "Roads",
    "Garbage & Sanitation": "Sanitation",
    "Water Leakage": "Water supply",
    "Streetlights": "Electrical",
    "Drainage & Waterlogging": "Drainage",
    "Footpaths & Parks": "Public works",
    "Other": "Civic services",
}


def db():
    conn = sqlite3.connect(database, check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def token(value):
    return hmac.digest(key, value.encode(), "sha256").hex()


def identity(value):
    if not re.fullmatch(r"0000 ?[0-9]{4} ?[0-9]{4}", value):
        raise HTTPException(400, "Use a synthetic 12-digit ID beginning with 0000.")
    return token(value.replace(" ", ""))


_hash_slots = BoundedSemaphore(2)


def password(value, salt=None):
    if salt is None:
        if not 12 <= len(value) <= 128 or not value.strip():
            raise HTTPException(400, "Choose a password of 12–128 characters.")
        salt = secrets.token_hex(16)
    with _hash_slots:
        return (
            salt
            + ":"
            + hashlib.scrypt(
                value.encode(),
                salt=bytes.fromhex(salt),
                n=2**17,
                r=8,
                p=1,
                maxmem=256 * 1024**2,
            ).hex()
        )


def current(request: Request, conn=Depends(db)):
    row = conn.execute(
        "SELECT citizens.id, citizens.staff FROM sessions JOIN citizens ON citizen=id WHERE token=? AND expires>unixepoch()",
        (token(request.cookies.get("civic", "")),),
    ).fetchone()
    if not row:
        raise HTTPException(401, "Please sign in again.")
    return row


class Credentials(BaseModel):
    username: str = Field(max_length=32)
    password: str = Field(max_length=128)
    remember: bool = False


class Registration(Credentials):
    name: str = Field(max_length=80)
    aadhaar: str = Field(max_length=14)
    confirm: str


@router.post("/register")
def register(body: Registration, conn=Depends(db)):
    handle = body.username.lower()
    if not body.name.strip() or not re.fullmatch("[a-z][a-z0-9_]{2,23}", handle):
        raise HTTPException(
            400,
            "Enter your name and a username of 3–24 letters, digits or underscores, starting with a letter.",
        )
    if body.confirm != body.password:
        raise HTTPException(400, "Passwords must match.")
    recovery = secrets.token_urlsafe(20)
    try:
        conn.execute(
            "INSERT INTO citizens(name,handle,identity_token,password_hash,recovery) VALUES(?,?,?,?,?)",
            (
                body.name.strip(),
                handle,
                identity(body.aadhaar),
                password(body.password),
                token(recovery),
            ),
        )
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Username or test ID already registered.")
    return {"recovery": recovery}


class Reset(Credentials):
    code: str = Field(max_length=80)


@router.post("/reset")
def reset(body: Reset, conn=Depends(db)):
    recovery = secrets.token_urlsafe(20)
    conn.execute("BEGIN IMMEDIATE")
    user = conn.execute(
        "SELECT id FROM citizens WHERE handle=? AND recovery=?",
        (body.username.lower(), token(body.code)),
    ).fetchone()
    if not user:
        raise HTTPException(400, "Invalid username or recovery code.")
    conn.execute(
        "UPDATE citizens SET password_hash=?,recovery=? WHERE id=?",
        (password(body.password), token(recovery), user[0]),
    )
    conn.execute("DELETE FROM sessions WHERE citizen=?", (user[0],))
    return {"recovery": recovery}


@router.post("/login")
def login(body: Credentials, response: Response, request: Request, conn=Depends(db)):
    name = body.username.strip().lower()
    if name[:1].isdigit():
        row = conn.execute(
            "SELECT * FROM citizens WHERE identity_token=?", (identity(name),)
        ).fetchone()
    else:
        row = conn.execute("SELECT * FROM citizens WHERE handle=?", (name,)).fetchone()
    stored = row["password_hash"] if row else "00" * 16 + ":"
    if not hmac.compare_digest(password(body.password, stored.split(":")[0]), stored):
        raise HTTPException(401, "Incorrect username, test ID or password.")
    sid = secrets.token_urlsafe(32)
    ttl = 2592000 if body.remember else 43200
    conn.execute(
        "DELETE FROM sessions WHERE expires<=unixepoch() OR token=?",
        (token(request.cookies.get("civic", "")),),
    )
    conn.execute(
        "INSERT INTO sessions SELECT ?,id,unixepoch()+? FROM citizens WHERE id=? AND password_hash=?",
        (token(sid), ttl, row["id"], stored),
    )
    response.set_cookie(
        "civic",
        sid,
        max_age=ttl if body.remember else None,
        httponly=True,
        samesite="lax",
        secure=os.getenv("CIVIC_HTTPS") == "1",
    )
    return {"ok": True, "authority": bool(auth.scope(conn, row["id"]))}


@router.post("/logout")
def logout(request: Request, response: Response, conn=Depends(db)):
    conn.execute(
        "DELETE FROM sessions WHERE token=?", (token(request.cookies.get("civic", "")),)
    )
    response.delete_cookie("civic")


def photo(value):
    try:
        raw = base64.b64decode(value.split(",", 1)[1], validate=True)
        if len(raw) > 5242880:
            raise ValueError()
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as im:
            if im.width * im.height > 20000000:
                raise ValueError()
            im.thumbnail((1920, 1920))
            out = io.BytesIO()
            ImageOps.exif_transpose(im).convert("RGB").save(out, "JPEG", quality=88)
            return out.getvalue()
    except (ValueError, IndexError, OSError, Image.DecompressionBombError, SyntaxError):
        raise HTTPException(
            400, "Choose a valid JPG, PNG or WebP up to 5 MB and 20 megapixels."
        )


@router.get("/image/{kind}/{item}")
def image(
    kind: Literal["avatar", "photo", "completion"],
    item: int,
    user=Depends(current),
    conn=Depends(db),
):
    if kind != "avatar" and auth.scope(conn, user["id"]):
        source = "photos" if kind == "photo" else "activity"
        ref = conn.execute(
            f"SELECT report FROM {source} WHERE id=?", (item,)
        ).fetchone()
        if not ref or user["id"] not in auth.recipients(conn, ref[0]):
            raise HTTPException(404)
    row = conn.execute(
        (
            "SELECT avatar FROM citizens WHERE id=?"
            if kind == "avatar"
            else (
                "SELECT image FROM completion_photos WHERE event=?"
                if kind == "completion"
                else "SELECT image FROM photos WHERE id=?"
            )
        ),
        (item,),
    ).fetchone()
    if not row or not row[0]:
        raise HTTPException(404)
    return Response(row[0], media_type="image/jpeg")


class Profile(BaseModel):
    bio: str = Field(max_length=240)
    locality: str = Field(max_length=100)
    avatar: str | None = None


@router.post("/profile")
def profile(body: Profile, user=Depends(current), conn=Depends(db)):
    conn.execute(
        "UPDATE citizens SET locality=?,bio=?,avatar=coalesce(?,avatar) WHERE id=?",
        (
            body.locality.strip(),
            body.bio.strip(),
            photo(body.avatar) if body.avatar else None,
            user["id"],
        ),
    )


class Report(BaseModel):
    title: str = Field(max_length=150)
    description: str = Field(max_length=3000)
    locality: str = Field(max_length=150)
    category: str
    images: list[str] = Field(min_length=1, max_length=4)


@router.post("/reports")
def report(body: Report, user=Depends(current), conn=Depends(db)):
    if (
        len(body.title.strip()) < 5
        or len(body.description.strip()) < 15
        or len(body.locality.strip()) < 3
        or body.category not in departments
    ):
        raise HTTPException(400, "Check the title, description, location and category.")
    images = [photo(value) for value in body.images]
    rid = conn.execute(
        "INSERT INTO reports(author,title,description,locality,category) VALUES(?,?,?,?,?)",
        (user["id"], body.title, body.description, body.locality, body.category),
    ).lastrowid
    conn.executemany(
        "INSERT INTO photos(report,image) VALUES(?,?)", [(rid, img) for img in images]
    )
    result = {"ticketCode": f"CC-{rid:05}"}
    result["demo"] = wf.classify(conn, rid, user["id"], body.category, body.title)
    return result


@router.post("/follow/{handle}")
def follow(handle: str, user=Depends(current), conn=Depends(db)):
    target = conn.execute(
        "SELECT id FROM citizens WHERE handle=? AND id!=?", (handle, user["id"])
    ).fetchone()
    if not target:
        raise HTTPException(404)
    args = (user["id"], target[0])
    if not conn.execute(
        "DELETE FROM follows WHERE citizen=? AND target=?", args
    ).rowcount:
        conn.execute("INSERT INTO follows VALUES(?,?)", args)


@router.post("/read")
def read(user=Depends(current), conn=Depends(db)):
    conn.execute("UPDATE alerts SET unread=0 WHERE citizen=?", (user["id"],))


@router.post("/read/{event}")
def read_one(event: int, user=Depends(current), conn=Depends(db)):
    conn.execute(
        "UPDATE alerts SET unread=0 WHERE event=? AND citizen=?", (event, user["id"])
    )


class Action(BaseModel):
    images: list[str] = Field(default_factory=list, max_length=4)
    confirmed: bool = False
    department: str = Field(default="", max_length=100)
    officer: int | None = None
    kind: Literal[
        "affected",
        "bookmark",
        "follow",
        "share",
        "comment",
        "status",
        "remark",
        "assign",
        "priority",
        "confirm",
        "reopen",
        "feedback",
    ]
    text: str = Field(default="", max_length=1500)
    status: Literal["reported", "verified", "in_progress", "resolved", "awaiting"] = (
        "reported"
    )
    priority: Literal["low", "medium", "high", "critical"] = "medium"


@router.post("/reports/{rid}")
def action(rid: int, body: Action, user=Depends(current), conn=Depends(db)):
    uid, kind = user["id"], body.kind
    if kind in ("status", "remark", "assign", "priority") and not user["staff"]:
        raise HTTPException(403, "Authority access required.")
    if body.images and (kind != "status" or body.status != "awaiting"):
        raise HTTPException(400, "Attach images only when resolving work.")
    images = [photo(value) for value in body.images]
    conn.execute("BEGIN IMMEDIATE")
    report_row = conn.execute("SELECT * FROM reports WHERE id=?", (rid,)).fetchone()
    if not report_row:
        raise HTTPException(404)
    if auth.scope(conn, uid) and uid not in auth.recipients(conn, rid):
        raise HTTPException(403, "This complaint is outside your department.")
    if kind == "affected" and user["staff"]:
        raise HTTPException(403, "Only citizens can register as affected.")
    if kind == "share":
        conn.execute("UPDATE reports SET shares=shares+1 WHERE id=?", (rid,))
        return
    text = body.text.strip()
    if kind in ("status", "remark", "assign", "priority"):
        return auth.manage(conn, report_row, uid, body, images)
    if kind in ("confirm", "reopen", "feedback"):
        return auth.respond(conn, report_row, uid, body)
    elif kind == "comment":
        if not text:
            raise HTTPException(400, "Write a comment first.")
    else:
        args = (uid, rid, kind)
        if conn.execute(
            "DELETE FROM reactions WHERE citizen=? AND report=? AND kind=?", args
        ).rowcount:
            return
        conn.execute("INSERT INTO reactions(citizen,report,kind) VALUES(?,?,?)", args)
        if kind != "affected":
            return
        text = "also marked this issue as affected"
    event = conn.execute(
        "INSERT INTO activity(citizen,report,kind,body) VALUES(?,?,?,?)",
        (uid, rid, kind, text),
    ).lastrowid
    if kind == "comment":
        conn.executemany(
            "INSERT OR IGNORE INTO alerts(citizen,event) VALUES(?,?)",
            [(target, event) for target in auth.recipients(conn, rid) - {uid}],
        )
    conn.execute(
        """INSERT OR IGNORE INTO alerts(citizen,event) SELECT id,? FROM citizens WHERE id!=? AND
    (id=(SELECT author FROM reports WHERE id=?) OR id IN (SELECT citizen FROM reactions WHERE report=? AND kind='follow'))""",
        (event, uid, rid, rid),
    )


def ago(timestamp):
    seconds = int(time.time()) - timestamp
    for unit, label in [(86400, "d"), (3600, "h"), (60, "m")]:
        if seconds >= unit:
            return f"{seconds//unit}{label} ago"
    return "Just now"


@router.get("/state")
def state(request: Request, conn=Depends(db)):
    try:
        user = current(request, conn)
    except HTTPException:
        return None
    uid = user["id"]
    conn.execute("BEGIN")
    demo_users = dict(conn.execute("SELECT citizen,city FROM demo_accounts"))
    cases = {r["report"]: r for r in conn.execute("SELECT * FROM demo_cases")}
    completions = {r[0] for r in conn.execute("SELECT event FROM completion_photos")}
    accounts = {
        r["id"]: dict(
            id=str(r["id"]),
            handle=r["handle"],
            city=demo_users.get(r["id"]),
            demo=r["id"] in demo_users,
            followers=0,
            following=0,
            reports=0,
            name=r["name"],
            ward="",
            bio=r["bio"],
            locality=r["locality"],
            joinedLabel="Joined " + r["joined"],
            avatar=f"/api/image/avatar/{r['id']}" if r["pic"] else None,
        )
        for r in conn.execute(
            "SELECT id,handle,name,bio,locality,joined,avatar IS NOT NULL pic FROM citizens"
        )
    }
    for source, target in conn.execute("SELECT citizen,target FROM follows"):
        accounts[source]["following"] += 1
        accounts[target]["followers"] += 1
    staff = auth.scope(conn, uid)
    assignments = {a["report"]: a for a in conn.execute("SELECT * FROM assignments")}
    issues = {}
    affected = []
    for r in conn.execute("SELECT * FROM reports ORDER BY created DESC,id DESC"):
        rid = r["id"]
        author = accounts[r["author"]]
        author["reports"] += 1
        demo = cases.get(rid)
        assignment = assignments[rid]
        dept = assignment["department"]
        if staff and not auth.allowed(staff, dept, author["demo"]):
            continue
        issues[rid] = dict(
            id=str(rid),
            demo=wf.describe(demo) if demo else None,
            originalPriority=assignment["original_priority"],
            officer=assignment["officer"],
            ticketCode=f"CC-{rid:05}",
            title=r["title"],
            description=r["description"],
            category=r["category"],
            department=dept,
            priority=r["priority"],
            status=r["status"],
            authorName=author["name"],
            authorHandle=author["handle"],
            avatar=author["avatar"],
            locality=r["locality"],
            ward="",
            createdAtMs=r["created"] * 1000,
            timeAgo=ago(r["created"]),
            isMine=r["author"] == uid,
            images=[],
            comments=[],
            updates=[
                dict(
                    id="start",
                    actor=author["name"],
                    actorId=author["id"],
                    at=r["created"] * 1000,
                    label="Submitted",
                    detail=r["title"],
                    status="reported",
                    department=dept,
                    timestamp=wf.stamp(r["created"]),
                )
            ],
            shareCount=r["shares"],
            affectedCount=0,
            isAffectedByMe=False,
            isBookmarked=False,
            isFollowing=False,
        )
    for pid, rid in conn.execute("SELECT id,report FROM photos ORDER BY id"):
        if rid not in issues:
            continue
        issue = issues[rid]
        issue["images"].append(dict(url=f"/api/image/photo/{pid}", alt=issue["title"]))
        issue["imageUrl"] = issue["images"][0]["url"]
    for actor, rid, kind, created in conn.execute(
        "SELECT * FROM reactions WHERE kind IN ('affected','follow','bookmark') ORDER BY created DESC"
    ):
        if rid not in issues:
            continue
        issue = issues[rid]
        if kind == "affected":
            issue["affectedCount"] += 1
        if actor == uid:
            issue[
                {
                    "affected": "isAffectedByMe",
                    "bookmark": "isBookmarked",
                    "follow": "isFollowing",
                }[kind]
            ] = True
        elif kind == "affected" and issue["isMine"]:
            affected.append(
                dict(
                    userHandle=accounts[actor]["handle"],
                    issueId=str(rid),
                    issueTicketCode=issue["ticketCode"],
                    issueTitle=issue["title"],
                    markedAgo=ago(created),
                )
            )
    authority_ids = {
        row[0]
        for row in conn.execute(
            "SELECT citizen FROM authority_scope JOIN citizens ON citizens.id=citizen WHERE staff=1"
        )
    }
    notifications = []
    for event, actor, rid, kind, body, created, unread in conn.execute(
        "SELECT a.*,b.unread FROM activity a LEFT JOIN alerts b ON b.event=a.id AND b.citizen=? WHERE a.kind IN ('affected','comment','status') ORDER BY a.created,a.id",
        (uid,),
    ):
        if rid not in issues:
            continue
        issue = issues[rid]
        name = accounts[actor]["name"]
        if kind == "comment":
            issue["comments"].append(
                dict(
                    id=str(event),
                    authorName=name,
                    isAuthority=actor in authority_ids,
                    authorHandle=accounts[actor]["handle"],
                    avatar=accounts[actor]["avatar"],
                    ward="",
                    timeAgo=ago(created),
                    text=body,
                )
            )
        if kind == "status":
            status, body = body.split("|", 1)
            if status == "classified":
                body = re.sub(r" \(\d+%\)$", "", body)

            label = wf.LABELS.get(status, status.replace("_", " ").title())
            if status == "classified" and not issue["demo"]:
                label = "Rule-based classification"
            if status == "reopened":
                label = "Resolution rejected · Complaint reopened"
            issue["updates"].append(
                dict(
                    id=str(event),
                    label=label,
                    actor=name,
                    actorId=str(actor),
                    at=created * 1000,
                    completion=(
                        f"/api/image/completion/{event}"
                        if event in completions
                        else None
                    ),
                    detail=body,
                    department=issue["department"],
                    status=status,
                    timestamp=wf.stamp(created),
                )
            )
        if unread is not None:
            notifications.append(
                dict(
                    id=str(event),
                    type=kind,
                    title=issue["ticketCode"] + " · " + issue["title"],
                    description=(
                        (("Demo · " if issue["demo"] else "") + label + " · " + body)
                        if kind == "status"
                        else name + " · " + body
                    ),
                    timeAgo=wf.stamp(created),
                    issueId=str(rid),
                    unread=bool(unread),
                )
            )
    if staff:
        for issue in issues.values():
            issue["rank"] = auth.rank(issue)
            if not issue["demo"]:
                detection, _, dept, _, reason = wf.prediction(
                    issue["category"], issue["title"]
                )
                issue["classification"] = dict(
                    detection=detection, department=dept, reason=reason
                )

    return dict(
        me=accounts[uid],
        staff=bool(staff),
        authority=(
            dict(
                **dict(staff),
                departments=(
                    list(wf.OFFICERS)
                    if staff["department"] == "*"
                    else [staff["department"]]
                ),
                directory=(
                    auth.directory(conn, staff["demo"]) if staff["supervisor"] else []
                ),
            )
            if staff
            else None
        ),
        accounts=list(accounts.values()),
        issues=list(issues.values()),
        notifications=notifications[::-1],
        affectedByUsers=affected,
        followingHandles=[
            accounts[row[0]]["handle"]
            for row in conn.execute(
                "SELECT target FROM follows WHERE citizen=?", (uid,)
            )
        ],
    )
