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
    "resolved": "Confirmed resolved",
    "assigned": "Reassigned",
    "priority": "Priority changed",
    "remark": "Authority remark",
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


def prediction(category, title):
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
    return example


def classify(conn, rid, uid, category, title):
    from . import authority as auth

    lower = title.lower()
    detection, score, dept, severity, reason = prediction(category, title)
    severity = auth.band(severity, category)
    if (
        "pothole" in lower and any(w in lower for w in ("deep", "danger", "large"))
    ) or any(
        w in lower for w in ("severe waterlogging", "major overflow", "burst main")
    ):
        severity = "critical"
        reason = "Reported severe damage presents an immediate public safety risk."
    demo = demo_account(conn, uid)
    if demo:
        conn.execute(
            "INSERT INTO demo_cases VALUES(?,NULL,?,?,?,?,?,?)",
            (rid, detection, score, dept, OFFICERS[dept], severity, reason),
        )
    conn.execute("INSERT INTO assignments VALUES(?,?,NULL,?)", (rid, dept, severity))
    conn.execute(
        "UPDATE reports SET priority=?,status='forwarded' WHERE id=?", (severity, rid)
    )
    record(
        conn,
        rid,
        uid,
        "status",
        f"classified|Rule-based classification · {detection} · {reason}",
    )
    record(
        conn,
        rid,
        uid,
        "status",
        f"forwarded|{severity.title()} priority · {dept}",
        notify=auth.recipients(conn, rid) | {uid},
    )
    return describe(case(conn, rid)) if demo else None
