"""Local simulations only. No model, dispatch or external authority is involved."""

from fastapi import HTTPException
from datetime import datetime, timezone, timedelta
import time

ROADS = "Roads and Infrastructure Department"
WASTE = "Solid Waste Management Department"
WATER = "Water Supply Department"
DRAIN = "Stormwater Drainage Department"
LIGHT = "Streetlight Maintenance Department"
PUBLIC = "Public Infrastructure Department"
OFFICERS = dict(
    zip(
        [ROADS, WASTE, WATER, DRAIN, LIGHT, PUBLIC],
        ["Dev Narain", "Leela Bose", "Hari Anand", "Iman Roy", "Tara Dev", "Veda Paul"],
    )
)

# Category-based examples for newly submitted demonstrations.
EXAMPLES = {
    "Roads & Potholes": (
        "Road damage",
        96,
        ROADS,
        "high",
        "Uneven surfaces put two-wheelers at risk.",
    ),
    "Garbage & Sanitation": (
        "Waste accumulation",
        92,
        WASTE,
        "medium",
        "Uncollected waste can attract pests.",
    ),
    "Water Leakage": (
        "Water leak",
        94,
        WATER,
        "medium",
        "Continuing water loss may undermine the pavement.",
    ),
    "Streetlights": (
        "Lighting failure",
        90,
        LIGHT,
        "high",
        "Low visibility puts pedestrians at risk after dark.",
    ),
    "Drainage & Waterlogging": (
        "Drainage obstruction",
        93,
        DRAIN,
        "high",
        "Overflow may cut off pedestrian access.",
    ),
    "Footpaths & Parks": (
        "Public space damage",
        89,
        PUBLIC,
        "medium",
        "Damaged surfaces can restrict accessible routes.",
    ),
    "Other": (
        "Public infrastructure issue",
        75,
        PUBLIC,
        "medium",
        "A site check is needed to assess public access.",
    ),
}
LABELS = {
    "reported": "Submitted",
    "classified": "AI classification completed",
    "forwarded": "Forwarded to department",
    "verified": "Viewed by authority",
    "in_progress": "In progress",
    "awaiting": "Awaiting citizen confirmation",
    "resolved": "Resolved",
    "reopened": "Reopened",
    "completed": "Work completed",
    "photo": "Resolution photograph uploaded",
    "feedback": "Citizen feedback",
}


def stamp(t):
    return datetime.fromtimestamp(t, timezone(timedelta(hours=5, minutes=30))).strftime(
        "%d %b %Y, %H:%M IST"
    )


def demo_account(conn, uid):
    return bool(
        conn.execute("SELECT 1 FROM demo_accounts WHERE citizen=?", (uid,)).fetchone()
    )


def case(conn, rid):
    return conn.execute("SELECT * FROM demo_cases WHERE report=?", (rid,)).fetchone()


def describe(row):
    return dict(
        detection=row["detection"],
        confidence=row["confidence"],
        officer=row["officer"],
        reason=row["rationale"],
        severity=row["severity"],
        department=row["department"],
    )


def record(conn, rid, actor, kind, text, created=None, notify=(), image=None):
    event = conn.execute(
        "INSERT INTO activity(citizen,report,kind,body,created) VALUES(?,?,?,?,?)",
        (actor, rid, kind, text, created or int(time.time())),
    ).lastrowid
    if image:
        conn.execute("INSERT INTO completion_photos VALUES(?,?)", (event, image))
    conn.executemany(
        "INSERT OR IGNORE INTO alerts(citizen,event) VALUES(?,?)",
        [(uid, event) for uid in notify],
    )
    return event


def classify(conn, rid, uid, category, title):
    example = EXAMPLES[category]
    lower = title.lower()
    if "manhole" in lower:
        example = (
            "Open manhole",
            97,
            DRAIN,
            "critical",
            "An uncovered opening poses an immediate fall risk.",
        )
    elif "pothole" in lower:
        example = (
            "Road pothole",
            96,
            ROADS,
            "high",
            "Sudden swerving can cause two-wheeler collisions.",
        )
    elif "traffic signal" in lower:
        example = (
            "Signal failure",
            95,
            ROADS,
            "critical",
            "Conflicting traffic movements can cause collisions.",
        )
    elif "toilet" in lower:
        example = (
            "Public toilet maintenance",
            91,
            PUBLIC,
            "medium",
            "Poor hygiene affects visitors.",
        )
    detection, score, dept, severity, reason = example
    conn.execute(
        "INSERT INTO demo_cases VALUES(?,NULL,?,?,?,?,?,?)",
        (rid, detection, score, dept, OFFICERS[dept], severity, reason),
    )
    conn.execute(
        "UPDATE reports SET priority=?,status='forwarded' WHERE id=?", (severity, rid)
    )
    record(
        conn,
        rid,
        uid,
        "status",
        f"classified|Demo AI classification · {detection} ({score}%)",
    )
    record(
        conn,
        rid,
        uid,
        "status",
        f"forwarded|Demo assignment to {OFFICERS[dept]} · {dept}",
        notify=[uid],
    )
    return describe(case(conn, rid))


def change(conn, r, uid, staff, body, image):
    rid = r["id"]
    current = r["status"]
    demo = case(conn, rid)
    text = body.text.strip()
    priority = r["priority"]
    recipients = {
        row[0]
        for row in conn.execute(
            "SELECT citizen FROM reactions WHERE report=? AND kind='follow'", (rid,)
        )
    }
    if body.kind == "status":
        if not staff or (demo_account(conn, uid) and not demo):
            raise HTTPException(403, "Only assigned staff may update this report.")
        if not text:
            raise HTTPException(400, "Describe the public update.")
        status = body.status
        priority = body.priority
        if demo:
            if current in ("resolved", "awaiting"):
                raise HTTPException(409, "Waiting for the reporting citizen.")
            if status == "resolved":
                status = "awaiting"
            if status == "awaiting" and not image:
                raise HTTPException(
                    400, "Upload a completion photo before requesting confirmation."
                )
            if image and status != "awaiting":
                raise HTTPException(
                    400,
                    "Choose Request citizen confirmation to attach the completed work.",
                )
            if status in ("reported", "classified", "forwarded", "reopened"):
                raise HTTPException(400, "Select a work status.")
            if status == "verified" and current == "in_progress":
                raise HTTPException(409, "Work has already started.")
            if current in ("reported", "classified"):
                if current == "reported":
                    record(
                        conn,
                        rid,
                        uid,
                        "status",
                        f"classified|Demo classification · {demo['detection']}",
                    )
                record(
                    conn, rid, uid, "status", f"forwarded|Received by {demo['officer']}"
                )
            if (
                current in ("reported", "classified", "forwarded", "reopened")
                and status != "verified"
            ):
                record(
                    conn, rid, uid, "status", f"verified|Reviewed by {demo['officer']}"
                )
            if status == "awaiting":
                if current != "in_progress":
                    record(conn, rid, uid, "status", "in_progress|Work initiated")
                record(conn, rid, uid, "status", "completed|" + text)
                record(
                    conn,
                    rid,
                    uid,
                    "status",
                    "photo|Completion photo attached",
                    image=image,
                    notify=[r["author"]],
                )
                text = "Please review the repair and confirm or reopen."
        recipients.add(r["author"])
    else:
        if not demo or uid != r["author"]:
            raise HTTPException(403, "Only the reporting citizen may respond.")
        if body.kind == "confirm" and current == "awaiting":
            status = "resolved"
            text = text or "Citizen confirmed resolution."
        elif body.kind == "reopen" and current in ("awaiting", "resolved"):
            status = "reopened"
            text = text or "Citizen requested another site check."
        elif (
            body.kind == "feedback"
            and current in ("awaiting", "resolved", "reopened")
            and text
        ):
            status = "feedback"
        else:
            raise HTTPException(409, "Check the current status and your feedback.")
        recipients.update(
            x[0]
            for x in conn.execute(
                "SELECT c.id FROM citizens c JOIN demo_accounts d ON c.id=d.citizen WHERE staff=1"
            )
        )
    recipients.discard(uid)
    if status != "feedback":
        conn.execute(
            "UPDATE reports SET status=?,priority=? WHERE id=?", (status, priority, rid)
        )
    record(
        conn,
        rid,
        uid,
        "status",
        status + "|" + text,
        notify=recipients,
        image=image if not demo else None,
    )
