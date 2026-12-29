"""Run explicitly with python -m app.seed_demo from backend."""
from contextlib import closing

from datetime import date, timedelta
from pathlib import Path
import os, random, secrets, sqlite3, time

from . import api, workflow as wf
from .workflow import ROADS, WASTE, WATER, DRAIN, LIGHT, PUBLIC

MEDIA = Path(__file__).resolve().parents[1] / "demo_media"
PEOPLE = [
    (
        "Priya Sharma",
        "priya_sharma",
        "Velachery",
        "I walk my daughter to school and take the train to work. Safer crossings, please!",
    ),
    (
        "Arjun Kumar",
        "arjun_k",
        "Adyar",
        "Weekend cyclist. I keep a list of the streets our group can ride safely.",
    ),
    (
        "Ananya Reddy",
        "ananya_reddy",
        "Thiruvanmiyur",
        "Architect interested in shade, footpaths and accessible bus stops.",
    ),
    (
        "Rahul Verma",
        "rahul_v",
        "Madipakkam",
        "I run a small print shop and keep an eye on our market lane.",
    ),
    (
        "Sneha Iyer",
        "sneha_iyer",
        "Velachery",
        "Retired teacher. I organise our apartment’s monthly paper collection.",
    ),
    (
        "Karthik Raj",
        "karthik_raj",
        "Guindy",
        "Night shift technician. I post about lighting on the walk home.",
    ),
    (
        "Meera Nair",
        "meera_nair",
        "Adyar",
        "Physiotherapist and dog walker. Always looking for step-free routes.",
    ),
    (
        "Aditya Singh",
        "aditya_singh",
        "Taramani",
        "Student and bus commuter. Mapping safe routes to campus.",
    ),
    (
        "Divya Krishnan",
        "divya_k",
        "Perungudi",
        "I help our residents’ committee keep track of rainwater outlets.",
    ),
    (
        "Vikram Patel",
        "vikram_p",
        "Besant Nagar",
        "Morning walks, filter coffee and clean beaches.",
    ),
    (
        "Nisha Rao",
        "nisha_rao",
        "Mylapore",
        "Volunteer with a neighbourhood reading group. Often out on foot.",
    ),
    (
        "Sanjay Kumar",
        "sanjay_k",
        "Guindy",
        "Delivery rider sharing updates from the roads I use every day.",
    ),
    (
        "Kavya Menon",
        "kavya_m",
        "Thoraipakkam",
        "First monsoon in this neighbourhood. Learning where the water collects.",
    ),
    (
        "Rohit Das",
        "rohit_das",
        "Adyar",
        "Birdwatcher. I check on our park benches and saplings each Sunday.",
    ),
    (
        "Aishwarya S",
        "aishwarya_s",
        "Madipakkam",
        "I coordinate dry waste pickups for our lane.",
    ),
    (
        "Maya Raman",
        "demo_authority",
        "Chennai",
        "Fictional coordinator for six municipal teams in the Civic Connect demo.",
    ),
]
# Image, reporter, category index, locality, title, field notes, detection, department,
# priority, rationale, stage, work remarks, replies. Newest first.
POSTS = [
    (
        "a0",
        0,
        0,
        "Velachery",
        "Deep pothole at the school lane turn",
        "Rain has filled the pothole right where scooters turn towards the school gate. Two riders swerved into oncoming traffic this morning. Could we get a barrier here while we wait for repairs?",
        "Road pothole",
        ROADS,
        "high",
        "School traffic and sudden swerving put children and riders at risk.",
        "in_progress",
        "Crew marked the edge and started removing loose asphalt.",
        [
            "The puddle hides the entire edge when you come from the station.",
            "I take my son through here at eight. A cone would help until the patch sets.",
            "The second gate is the nearest landmark.",
        ],
    ),
    (
        "a1",
        1,
        4,
        "Adyar",
        "Drain overflowing outside the blue gate",
        "Dirty water has been coming up through the slab since breakfast. It now reaches the driveway across the lane. People are walking through it to reach the bus stop.",
        "Drainage overflow",
        DRAIN,
        "high",
        "Wastewater is crossing a busy pedestrian route.",
        "verified",
        "The inspection team traced the overflow to a blocked line.",
        [
            "The smell reaches the upstairs flats now.",
            "It was already bubbling when I left for work at seven.",
        ],
    ),
    (
        "a2",
        2,
        1,
        "Thiruvanmiyur",
        "Market bins are spilling onto the pavement",
        "Both bins at the flower market are full again. Vendors have swept the loose waste together but there is nowhere left to put it. Can the next collection cover this corner?",
        "Garbage overflow",
        WASTE,
        "medium",
        "Food waste attracts pests near produce stalls.",
        "forwarded",
        "Collection crew scheduled.",
        [
            "The vegetable stalls close by noon. A pickup then would work well.",
            "Our shop can keep the loading bay clear.",
        ],
    ),
    (
        "b0",
        5,
        3,
        "Guindy",
        "Streetlights out on the walk from the station",
        "Three lamps on the bend have been dark for two nights. After the last train, the only light here comes from passing vehicles.",
        "Streetlight outage",
        LIGHT,
        "high",
        "Night commuters cross an unlit bend.",
        "classified",
        "Lighting circuit check pending.",
        [
            "The light at the far end still works.",
            "I counted three dark poles too. The first one is beside the neem tree.",
        ],
    ),
    (
        "b1",
        6,
        5,
        "Adyar",
        "Lifted footpath slabs near the clinic",
        "My father’s walker caught in this gap today. The broken stretch goes around the tree and leaves no room for a wheelchair. Please level the slabs without cutting the roots.",
        "Broken footpath",
        PUBLIC,
        "high",
        "Patients with mobility aids are forced into traffic.",
        "reported",
        "Access review pending.",
        [
            "We had to lift a pram over this spot yesterday.",
            "The clinic entrance is just beyond the tree.",
        ],
    ),
    (
        "b2",
        7,
        4,
        "Taramani",
        "Missing manhole cover on the campus approach",
        "The circular cover near the cycle entrance is gone. It is hard to see from a two-wheeler, especially in the evening. Please cordon it off and replace the cover urgently.",
        "Open manhole",
        DRAIN,
        "critical",
        "An unguarded shaft poses an immediate fall hazard.",
        "in_progress",
        "A safety barrier is in place while the team fits a new cover.",
        [
            "This is on the left as you approach the gate.",
            "The evening shuttle drops people very close to it.",
            "I have let our campus transport desk know.",
        ],
    ),
    (
        "c0",
        11,
        6,
        "Guindy",
        "Traffic signal blank at the bus depot junction",
        "All three lights facing the depot were off during the morning rush. Buses and bikes are entering the crossing together and people are struggling to cross.",
        "Traffic signal failure",
        ROADS,
        "critical",
        "Conflicting traffic at a busy junction risks a collision.",
        "verified",
        "Signal controller inspected. A power module needs replacement.",
        [
            "Still off on my return trip.",
            "The signal facing the side road is working, which makes this confusing.",
        ],
    ),
    (
        "c1",
        12,
        4,
        "Thoraipakkam",
        "Rainwater still standing between apartment blocks",
        "The rain stopped hours ago but water is still above the kerb. The low point is between the two apartment entrances. Has anyone seen whether the outlet is clear?",
        "Waterlogging",
        DRAIN,
        "high",
        "Standing water blocks the only pedestrian exit for two buildings.",
        "in_progress",
        "A portable pump is draining the low point.",
        [
            "The water has gone down a little by our gate.",
            "The outlet near the transformer looks blocked.",
        ],
    ),
    (
        "c2",
        3,
        0,
        "Madipakkam",
        "Road edge crumbling at the bus shelter",
        "The road has broken away along the length of the shelter. When the bus stops, passengers have to step straight into loose gravel. This stretch has got worse over the last fortnight.",
        "Damaged road edge",
        ROADS,
        "high",
        "A widening drop at the stop puts boarding passengers at risk.",
        "forwarded",
        "Road edge survey requested.",
        [
            "The rear door usually opens at the deepest gap.",
            "A temporary patch would help older passengers.",
        ],
    ),
    (
        "c3",
        14,
        1,
        "Madipakkam",
        "Two missed waste pickups on our lane",
        "We put the tied bags out at the usual time but the van missed our lane twice. Could someone confirm the next collection slot so we can bring them out just before it arrives?",
        "Delayed waste collection",
        WASTE,
        "medium",
        "Two missed collections increase the chance of bags being torn open.",
        "verified",
        "Route supervisor confirmed the missed stops.",
        [
            "The van turned at the previous street today.",
            "Our row of houses was missed as well.",
        ],
    ),
    (
        "a3",
        0,
        2,
        "Velachery",
        "Water spraying from a joint beside the yellow wall",
        "This supply pipe leaks every time the morning water comes on. By the end of the hour there’s a stream all the way to the corner. The joint is just below the tree.",
        "Supply pipe leak",
        WATER,
        "medium",
        "Repeated water loss is eroding the verge.",
        "awaiting",
        "Replaced the leaking elbow and tested the joint under pressure.",
        [
            "It starts around six when the supply resumes.",
            "The pavement looked dry this morning. Can you check again tomorrow?",
        ],
    ),
    (
        "b3",
        8,
        4,
        "Perungudi",
        "Leaves and wrappers blocking the storm drain",
        "The grate at the bottom of the slope is packed with leaves and plastic. Even a short shower sends water back across the street. Please clear the inlet before the next rain.",
        "Blocked storm drain",
        DRAIN,
        "medium",
        "A blocked low point can flood the lane during showers.",
        "resolved",
        "Cleared the grate and flushed the silt trap.",
        [
            "Most of the leaves washed down from the park.",
            "Water is moving freely again after this evening’s shower.",
        ],
    ),
    (
        "e0",
        9,
        6,
        "Besant Nagar",
        "Public toilet entrance needs cleaning",
        "The floor at the public convenience behind the shops is muddy and the bin is spilling over. It was difficult to get in without slipping this morning.",
        "Public toilet maintenance",
        PUBLIC,
        "medium",
        "A wet entrance and waste create a hygiene and slip hazard.",
        "awaiting",
        "Washed the tiles, emptied the bin and restored the cleaning rota.",
        [
            "The tap inside also needed attention.",
            "I passed by this afternoon and the entrance looked much better.",
        ],
    ),
    (
        "d0",
        10,
        1,
        "Mylapore",
        "Fresh dumping beside the vacant plot",
        "Somebody left sacks of building debris and household waste against the brick wall. The pile has grown since Monday. Please clear it before more bags get added.",
        "Illegal dumping",
        WASTE,
        "medium",
        "Loose debris is spreading onto a residential path.",
        "resolved",
        "Removed mixed waste and swept the edge of the plot.",
        [
            "I noticed broken tiles near the path.",
            "The corner is clear now. Let’s keep an eye on it.",
        ],
    ),
    (
        "d2",
        0,
        5,
        "Velachery",
        "Broken wooden seat on the park loop",
        "The bench under the trees has two missing slats. Several of our regular walkers stop here to rest halfway round the loop. Could the park team replace the wood?",
        "Park bench damage",
        PUBLIC,
        "low",
        "A single bench is unusable but the path and nearby seating remain accessible.",
        "resolved",
        "Fitted new wooden slats and checked the bolts.",
        [
            "It’s the bench just past the first bend.",
            "My mother used the seat this morning. The new boards feel solid.",
        ],
    ),
]
AFTER = {"a3": "e2", "b3": "e3", "d0": "d1", "d2": "d3", "e0": "e1"}


def media(key):
    return (MEDIA / (key + ".jpg")).read_bytes()


def populate(conn):
    rng = random.Random(3908)
    now = int(time.time())
    ids = []
    credentials = [
        "Civic Connect — fictional demo accounts only",
        "Keep private. The authority coordinates all six simulated departments.",
        "Username | Password | Role",
    ]
    for i, (name, handle, area, bio) in enumerate(PEOPLE):
        pwd = secrets.token_urlsafe(15)
        staff = int(i == 15)
        uid = conn.execute(
            "INSERT INTO citizens(name,handle,identity_token,password_hash,recovery,joined,locality,bio,avatar,staff) VALUES(?,?,?,?,?,?,?,?,?,?)",
            (
                name,
                handle,
                api.identity(f"0000{secrets.randbelow(100000000):08d}"),
                api.password(pwd),
                api.token(secrets.token_urlsafe(24)),
                (date.today() - timedelta(days=45 + i * 13)).isoformat(),
                area,
                bio,
                media(f"people{i}"),
                staff,
            ),
        ).lastrowid
        conn.execute(
            "INSERT INTO demo_accounts VALUES(?,?,?)", (uid, handle, "Chennai")
        )
        credentials.append(f"{handle} | {pwd} | {'Authority' if staff else 'Citizen'}")
        ids.append(uid)
    for i, uid in enumerate(ids[:15]):
        choices = [x for x in ids[:15] if x != uid]
        targets = (
            [ids[j] for j in (1, 4, 5, 7, 10)]
            if i == 0
            else rng.sample(choices, 4 + i % 6)
        )
        conn.executemany("INSERT INTO follows VALUES(?,?)", [(uid, x) for x in targets])
    staff = ids[-1]
    for index in reversed(range(len(POSTS))):
        (
            key,
            person,
            cat,
            area,
            title,
            description,
            detection,
            dept,
            priority,
            reason,
            status,
            remark,
            replies,
        ) = POSTS[index]
        author = ids[person]
        age = [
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
        ][index] * 60
        when = now - age
        category = list(wf.EXAMPLES)[cat]
        rid = conn.execute(
            "INSERT INTO reports(author,title,description,category,locality,created,shares,status,priority) VALUES(?,?,?,?,?,?,?,?,?)",
            (
                author,
                title,
                description,
                category,
                area + ", Chennai",
                when,
                rng.randint(1, 6),
                status,
                priority,
            ),
        ).lastrowid
        conn.execute("INSERT INTO photos(report,image) VALUES(?,?)", (rid, media(key)))
        officer = wf.OFFICERS[dept]
        conn.execute(
            "INSERT INTO demo_cases VALUES(?,?,?,?,?,?,?,?)",
            (
                rid,
                key,
                detection,
                [96, 94, 92, 90, 93, 98, 95, 92, 91, 88, 94, 96, 89, 93, 90][index],
                dept,
                officer,
                priority,
                reason,
            ),
        )
        others = [x for x in ids[:15] if x != author and (x != ids[0] or index > 2)]
        for kind, count in [
            ("like", rng.randint(5, 12)),
            (
                "affected",
                {"critical": 12, "high": 9, "medium": 6, "low": 3}[priority]
                - index % 3,
            ),
            ("bookmark", 3),
            ("follow", 4),
        ]:
            users = rng.sample(others, count)
            if kind == "bookmark" and index in (5, 7, 11) and ids[0] not in users:
                users[0] = ids[0]
            for actor in users:
                t = when + rng.randint(60, age // 2)
                conn.execute(
                    "INSERT INTO reactions VALUES(?,?,?,?)", (actor, rid, kind, t)
                )
                if kind in ("like", "affected"):
                    wf.record(
                        conn,
                        rid,
                        actor,
                        kind,
                        (
                            "liked your report"
                            if kind == "like"
                            else "also marked this issue as affected"
                        ),
                        t,
                        [author],
                    )
        commenters = (
            [ids[1], ids[4], ids[5]] if index == 0 else rng.sample(others, len(replies))
        )
        for j, (actor, text) in enumerate(zip(commenters, replies)):
            wf.record(
                conn, rid, actor, "comment", text, when + age * (j + 1) // 4, [author]
            )
        steps = [
            ("classified", f"Demo AI classification · {detection}"),
            ("forwarded", f"{dept} received the complaint. Assigned to {officer}."),
            (
                "verified",
                (
                    remark
                    if status == "verified"
                    else f"{officer} reviewed the location and photo."
                ),
            ),
            (
                "in_progress",
                (
                    remark
                    if status == "in_progress"
                    else "Field crew started work at the reported location."
                ),
            ),
            ("completed", remark),
            ("photo", "Completion photograph attached."),
            ("awaiting", "Please confirm the repair or reopen this complaint."),
            ("resolved", "I checked the site and can confirm the work is complete."),
        ]
        if status != "reported":
            for j, (stage, detail) in enumerate(steps):
                wf.record(
                    conn,
                    rid,
                    author if stage == "resolved" else staff,
                    "status",
                    stage + "|" + detail,
                    when + (60 if j == 0 else age * j // 9),
                    [author] if stage != "resolved" else [staff],
                    media(AFTER[key]) if stage == "photo" else None,
                )
                if stage == status:
                    break
    conn.execute(
        "UPDATE alerts SET unread=0 WHERE event IN (SELECT a.id FROM activity a JOIN demo_cases d ON d.report=a.report WHERE d.seed_key IS NOT NULL AND a.created<?)",
        (now - 3600,),
    )
    return "\n".join(credentials) + "\n"


def seed():
    target = api.data / "demo-credentials.txt"
    with closing(sqlite3.connect(api.database, timeout=30)) as conn, conn:
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT 1 FROM demo_accounts").fetchone():
            print("Already seeded. No records or credentials changed.")
            return
        if target.exists():
            raise RuntimeError("Existing demo credential file found. Check CIVIC_DATA.")
        for _, handle, *_ in PEOPLE:
            if conn.execute(
                "SELECT 1 FROM citizens WHERE handle=?", (handle,)
            ).fetchone():
                raise RuntimeError(f"Handle collision: {handle}. No changes made.")
        credentials = populate(conn)
        if conn.execute("PRAGMA foreign_key_check").fetchone():
            raise RuntimeError("Foreign key check failed.")
        with os.fdopen(
            os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
        ) as file:
            file.write(credentials)
    print(f"Demo added. Private credentials: {target}")


if __name__ == "__main__":
    seed()
