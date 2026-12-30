"""Extend existing demo data once, without changing existing cases or credentials."""

from contextlib import closing
import os, secrets, sqlite3
from .seed_demo import seed, media, PEOPLE
from . import api, workflow as wf, authority

EXTRA = [
    (
        "Deep pothole near the school crossing",
        "A section of asphalt collapsed beside the crossing. Riders are swerving into oncoming traffic at school time.",
        "Velachery",
        0,
        12,
    ),
    (
        "Supply pipe leaking beside the boundary wall",
        "Water has been flowing across the walkway since this morning. Please inspect the joint behind the blue valve.",
        "Adyar",
        2,
        8,
    ),
    (
        "Small crack in the shaded footpath",
        "A few paving blocks near the trees have cracked. The rest of the walking path is still clear.",
        "Guindy",
        5,
        3,
    ),
    (
        "Peeling paint on the playground bench",
        "The bench facing the swings needs a fresh coat of paint. The seat and back are still secure.",
        "Velachery",
        5,
        2,
    ),
]


def extend():
    seed()
    target = api.data / "authority-credentials.txt"
    with closing(sqlite3.connect(api.database, timeout=30)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        authority.route_existing(db)
        ids = {
            k: i for i, k in db.execute("SELECT citizen,seed_key FROM demo_accounts")
        }
        lines = []
        for handle, name, dept in [
            ("demo_roads", "Dev Narain", wf.ROADS),
            ("demo_water", "Hari Anand", wf.WATER),
        ]:
            if handle in ids:
                continue
            pwd = secrets.token_urlsafe(16)
            uid = db.execute(
                "INSERT INTO citizens(name,handle,identity_token,password_hash,recovery,locality,staff) VALUES(?,?,?,?,?,'Chennai',1)",
                (
                    name,
                    handle,
                    api.identity(f"0000{secrets.randbelow(100000000):08d}"),
                    api.password(pwd),
                    api.token(secrets.token_urlsafe(24)),
                ),
            ).lastrowid
            db.execute("INSERT INTO demo_accounts VALUES(?,?,'Chennai')", (uid, handle))
            db.execute(
                "INSERT INTO authority_scope(citizen,department,jurisdiction) VALUES(?,?,'Chennai')",
                (uid, dept),
            )
            lines.append(f"{handle} | {pwd} | {dept}\n")
        for n, (title, description, area, cat, count) in enumerate(EXTRA):
            key = f"q{n}"
            if db.execute(
                "SELECT 1 FROM demo_cases WHERE seed_key=?", (key,)
            ).fetchone():
                continue
            author = ids[PEOPLE[n][1]]
            category = list(wf.EXAMPLES)[cat]
            rid = db.execute(
                "INSERT INTO reports(author,title,description,locality,category) VALUES(?,?,?,?,?)",
                (author, title, description, area + ", Chennai", category),
            ).lastrowid
            db.execute(
                "INSERT INTO photos(report,image) VALUES(?,?)", (rid, media(key))
            )
            wf.classify(db, rid, author, category, title)
            db.execute("UPDATE demo_cases SET seed_key=? WHERE report=?", (key, rid))
            db.executemany(
                "INSERT INTO reactions(citizen,report,kind) VALUES(?,?,'affected')",
                [(ids[PEOPLE[(n + j + 1) % 15][1]], rid) for j in range(count)],
            )
        if db.execute("PRAGMA foreign_key_check").fetchone():
            raise RuntimeError("Foreign key check failed")
        if lines:
            with os.fdopen(
                os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
            ) as out:
                out.writelines(lines)
            print("Private department credentials saved to", target)


if __name__ == "__main__":
    extend()
