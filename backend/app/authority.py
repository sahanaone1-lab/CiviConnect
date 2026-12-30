"""Municipal access and complaint workflow. Call writes inside a transaction."""

import os
import re
import time
from fastapi import HTTPException
from . import workflow as wf

TARGETS = {
    p: int(os.getenv("CIVIC_TARGET_" + p.upper(), h))
    for p, h in (("critical", 24), ("high", 72), ("low", 168))
}


def scope(conn, uid):
    return conn.execute(
        """SELECT s.*, d.citizen IS NOT NULL demo FROM authority_scope s
        JOIN citizens c ON c.id=s.citizen LEFT JOIN demo_accounts d ON d.citizen=c.id
        WHERE c.staff=1 AND c.id=?""",
        (uid,),
    ).fetchone()


def directory(conn, demo):
    return [
        dict(id=i, name=n, department=d)
        for i, n, d in conn.execute(
            """
        SELECT c.id,c.name,s.department FROM citizens c JOIN authority_scope s ON s.citizen=c.id
        LEFT JOIN demo_accounts a ON a.citizen=c.id WHERE c.staff=1 AND (a.citizen IS NOT NULL)=?""",
            (demo,),
        )
    ]


def recipients(conn, rid):
    return {
        row[0]
        for row in conn.execute(
            """
    SELECT s.citizen FROM assignments a JOIN reports r ON r.id=a.report
    JOIN authority_scope s ON s.department IN ('*',a.department)
    JOIN citizens c ON c.id=s.citizen
    WHERE a.report=? AND c.staff=1 AND
    (s.citizen IN (SELECT citizen FROM demo_accounts))=(r.author IN (SELECT citizen FROM demo_accounts))""",
            (rid,),
        )
    }


def allowed(scope, department, demo):
    return scope and scope["demo"] == demo and scope["department"] in ("*", department)


def grant_coordinator(conn):
    conn.execute(
        """INSERT OR IGNORE INTO authority_scope(citizen,department,supervisor,jurisdiction)
      SELECT c.id,'*',1,d.city FROM citizens c JOIN demo_accounts d ON d.citizen=c.id
      WHERE c.staff=1 AND d.seed_key='demo_authority'"""
    )


def route_existing(conn):
    for rid, cat, dept, priority in conn.execute(
        """SELECT r.id,r.category,d.department,r.priority FROM reports r
      LEFT JOIN demo_cases d ON d.report=r.id LEFT JOIN assignments a ON a.report=r.id WHERE a.report IS NULL"""
    ):
        conn.execute(
            "INSERT OR IGNORE INTO assignments VALUES(?,?,NULL,?)",
            (rid, dept or wf.EXAMPLES[cat][2], priority),
        )


def band(priority, category):
    if priority != "medium":
        return priority
    return "low" if category in ("Footpaths & Parks", "Other") else "high"


def rank(issue):
    level = band(issue["priority"], issue["category"])
    age = max(0, int(time.time() - issue["createdAtMs"] / 1000) // 3600)
    words = (
        issue["title"] + " " + issue["description"] + " " + issue["locality"]
    ).lower()
    risk = bool(
        re.search(
            r"open manhole|overflow|danger|injur|accident|deep pothole|exposed|traffic signal|burst",
            words,
        )
    )
    facility = bool(
        re.search(
            r"school|hospital|clinic|station|campus|market|bus (stop|depot|shelter)",
            words,
        )
    )
    severity = (issue["demo"] or {}).get("severity", issue["originalPriority"])
    factors = {
        "Severity": {"critical": 40, "high": 25, "medium": 15, "low": 5}[severity],
        "Safety keywords": 30 * int(risk),
        "Public facility mentioned": 15 * int(facility),
        "Affected residents": min(30, issue["affectedCount"]),
        "Age (days)": min(14, age // 24),
    }
    return dict(
        band=level,
        score=sum(factors.values()),
        factors=factors,
        target=TARGETS[level],
        hours=age,
    )


def manage(conn, r, uid, body, images):
    rid = r["id"]
    s = scope(conn, uid)
    a = conn.execute("SELECT * FROM assignments WHERE report=?", (rid,)).fetchone()
    if (
        not a
        or not allowed(s, a["department"], wf.demo_account(conn, r["author"]))
        or uid == r["author"]
    ):
        raise HTTPException(403, "This complaint is outside your authority.")
    current = r["status"]
    if current in ("resolved", "awaiting"):
        raise HTTPException(409, "Work is already complete.")
    text = body.text.strip()
    notify = {r["author"]} | {
        x[0]
        for x in conn.execute(
            "SELECT citizen FROM reactions WHERE report=? AND kind='follow'", (rid,)
        )
    }
    notify.discard(uid)

    def log(stage, detail, targets=(), image=None):
        wf.record(
            conn, rid, uid, "status", stage + "|" + detail, notify=targets, image=image
        )

    if body.kind in ("assign", "priority"):
        if not s["supervisor"]:
            raise HTTPException(403, "Supervisor access required.")
        if not text:
            raise HTTPException(400, "Give a reason for the change.")
        if body.kind == "priority":
            if body.priority not in TARGETS or body.priority == r["priority"]:
                raise HTTPException(400, "Choose a different priority.")
            conn.execute(
                "UPDATE reports SET priority=? WHERE id=?", (body.priority, rid)
            )
            log(
                "priority",
                f"{r['priority']} → {body.priority} · {text}",
                notify | (recipients(conn, rid) - {uid}),
            )
        else:
            dept = body.department
            if dept not in wf.OFFICERS or (
                s["department"] != "*" and dept != s["department"]
            ):
                raise HTTPException(403, "Department outside scope.")
            if dept == a["department"] and body.officer == a["officer"]:
                raise HTTPException(400, "Choose a different assignment.")
            name = "Department queue"
            if body.officer is not None:
                officer = scope(conn, body.officer)
                if not allowed(officer, dept, s["demo"]):
                    raise HTTPException(403, "Invalid officer for this department.")
                name = conn.execute(
                    "SELECT name FROM citizens WHERE id=?", (body.officer,)
                ).fetchone()[0]
            conn.execute(
                "UPDATE assignments SET department=?,officer=? WHERE report=?",
                (dept, body.officer, rid),
            )
            log(
                "assigned",
                f"{a['department']} → {dept} · {name} · {text}",
                notify | (recipients(conn, rid) - {uid}),
            )
        return
    if body.kind == "remark":
        if not text:
            raise HTTPException(400, "Write a remark.")
        log("remark", text, notify)
        return
    status = body.status
    if status == "verified" and current == "verified":
        return
    if status == "awaiting":
        if not text or not images or not body.confirmed:
            raise HTTPException(
                400, "Confirm the resolution with remarks and a photograph."
            )
        if current != "in_progress":
            raise HTTPException(409, "Start work before resolving.")
        for image in images:
            log("photo", "Resolution photograph uploaded", image=image)
        log("completed", text)
        text = "Please review the repair and confirm or reopen."
    elif status == "in_progress" and current == "verified":
        text = text or "Work started."
    elif status == "verified" and current in (
        "reported",
        "classified",
        "forwarded",
        "reopened",
    ):
        text = "Viewed by authority."
    else:
        raise HTTPException(409, "Refresh and check the current work stage.")
    conn.execute("UPDATE reports SET status=? WHERE id=?", (status, rid))
    log(status, text, notify)


def respond(conn, r, uid, body):
    if uid != r["author"]:
        raise HTTPException(403, "Only the reporting citizen may respond.")
    current = r["status"]
    text = body.text.strip()
    if body.kind == "confirm" and current == "awaiting":
        stage = "resolved"
        text = text or "Citizen confirmed resolution."
    elif body.kind == "reopen" and current in ("awaiting", "resolved") and text:
        stage = "reopened"
    elif (
        body.kind == "feedback"
        and current in ("awaiting", "resolved", "reopened")
        and text
    ):
        stage = "feedback"
    else:
        raise HTTPException(
            409, "Check the current status and provide a reason or feedback."
        )
    rid = r["id"]
    if stage != "feedback":
        conn.execute("UPDATE reports SET status=? WHERE id=?", (stage, rid))
    targets = recipients(conn, rid) | {
        x[0]
        for x in conn.execute(
            "SELECT citizen FROM reactions WHERE report=? AND kind='follow'", (rid,)
        )
    }
    wf.record(conn, rid, uid, "status", stage + "|" + text, notify=targets - {uid})
