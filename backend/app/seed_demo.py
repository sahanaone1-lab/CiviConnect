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
        (
            "There’s a deep pothole right at the turn towards the school gate in Velachery. Rainwater covers the broken edge, so it looks like an ordinary puddle until you’re almost on top of it. I saw two riders swerve into oncoming traffic this morning. Children and parents walking to the gate have to cross at the same turn.\n"
            "\n"
            "Could the Roads and Infrastructure team put a barrier around the hole while they arrange a proper repair? Please check the loose asphalt around the edge too."
        ),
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
        (
            "Dirty water has been bubbling up through the drain slab outside the blue gate in Adyar since breakfast. It’s spread all the way across the lane to the opposite driveway. Anyone walking to the bus stop now has to step through it, and neighbours say they can smell it from the upstairs flats.\n"
            "\n"
            "Please send the drainage crew to check where the line is blocked, clear it and clean the stretch people have to walk through."
        ),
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
        (
            "Both bins at the flower market in Thiruvanmiyur are overflowing again. The vendors have swept the loose rubbish into a pile, but there’s nowhere to put it. Shoppers are squeezing past on the pavement and food scraps are lying out beside the produce stalls.\n"
            "\n"
            "Can the waste collection team empty both bins and pick up the pile as well? The vegetable stalls close by noon, so a regular collection around then would leave room for the van and keep this corner clear."
        ),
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
        (
            "For the past two nights, three streetlights on the bend coming from Guindy station have been out. The first dark pole is beside the neem tree. The lamp at the far end still works, but after the last train we rely on passing headlights to see the kerb.\n"
            "\n"
            "It’s especially hard for people walking home from late shifts to see bikes coming round the bend. Please check the three lamps and their power supply, then test them after dark."
        ),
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
        (
            "My father’s walker caught in a gap between the paving slabs near the clinic in Adyar today. The slabs have lifted around the tree just before the entrance. There isn’t enough level pavement left for a wheelchair or a pram to get through, so people have to go out into the road.\n"
            "\n"
            "Could the public works crew lift and relay the uneven slabs around the roots? We need a continuous, level path from the bend to the clinic door."
        ),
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
        (
            "The round manhole cover is missing on the left as you approach the campus cycle entrance in Taramani. From a bike it’s hard to spot the opening until you’re close, particularly in the evening. The shuttle drops students nearby, so people getting off and riders turning in are both at risk of falling in.\n"
            "\n"
            "Please have the drainage team put a secure barrier around the opening straight away and fit a replacement cover that sits flush with the road."
        ),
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
        (
            "All three lights facing the bus depot at the Guindy junction were blank during the morning rush. The signal on the side road still works, so drivers approaching from different directions are getting conflicting cues. Buses and bikes were entering the junction together and people waiting to cross couldn’t tell when it was safe.\n"
            "\n"
            "Can the roads team arrange temporary traffic control here and inspect the signal facing the depot? Please check the full sequence from both approaches after the repair."
        ),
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
        (
            "The rain stopped hours ago in Thoraipakkam, but the water between our two apartment entrances is still above the kerb. This is the lowest part of the street and the only way out on foot for both buildings. We can’t see where the pavement ends, which makes it particularly difficult for older neighbours and children.\n"
            "\n"
            "Please help drain this stretch and check the outlet near the transformer. If it’s blocked, could the stormwater team clear it so the next shower doesn’t leave us in the same position?"
        ),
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
        (
            "The edge of the road beside the bus shelter in Madipakkam has been breaking away over the last fortnight. The deepest gap is right where the rear door of the bus usually opens. Passengers stepping down land on loose gravel, and anyone who needs a steady footing has very little room to board.\n"
            "\n"
            "Could the Roads and Infrastructure Department make the boarding area safe while repairs are arranged? The damage runs the length of the shelter, so please check the whole edge and rebuild the broken section."
        ),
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
        (
            "Our lane in Madipakkam has missed two waste collections. We put the tied bags outside our gates at the usual time, but the van turned at the previous street. Several households now have bags waiting on the pavement. They’re taking up walking space and the rubbish will spread if the bags tear.\n"
            "\n"
            "Could the collection supervisor arrange a pickup for the missed houses and confirm when the van will come? We can then put bags out just before it arrives instead of leaving them on the street."
        ),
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
        (
            "Every morning when the water supply comes on in Velachery, water sprays out of the pipe joint on the yellow wall just below the tree. Within an hour there’s a stream running along the pavement to the corner. It leaves a slippery stretch for people walking past and wastes water while residents are filling their tanks.\n"
            "\n"
            "Could the Water Supply Department check the joint while the supply is running, replace the leaking fitting and make sure it holds under pressure?"
        ),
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
        (
            "Leaves and plastic wrappers are packed into the storm drain at the bottom of the slope in Perungudi. Even a short shower sends water back across the street instead of down through the grate. People coming from the park have to walk through the runoff, and the low end of the lane fills up first.\n"
            "\n"
            "Before the next rain, could the drainage crew clear the grate and check for silt underneath? Pouring some water through afterwards would show whether the outlet is clear."
        ),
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
        (
            "I had trouble getting into the public toilet behind the shops in Besant Nagar this morning. The tiled entrance was covered in wet mud and the waste bin beside the doorway was overflowing. Visitors have to step onto the slippery patch to get inside, which is difficult for anyone who needs support while walking.\n"
            "\n"
            "Please have the maintenance team empty the bin, scrub and dry the entrance, and check the tap inside for leaks. A regular cleaning round would help keep the doorway usable throughout the day."
        ),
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
        (
            "The pile beside the brick wall of the vacant plot in Mylapore has grown since Monday. There are sacks of building debris mixed with household rubbish, and broken tiles have made their way onto the path. People walking past the wall have to pick their way around sharp pieces.\n"
            "\n"
            "Please send a crew equipped to collect the rubble as well as the household waste. Could they sweep the path and check this corner again after collection to see if more dumping is taking place?"
        ),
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
        (
            "Two wooden slats are missing from the bench under the trees just past the first bend on the Velachery park loop. Several of us stop here to rest halfway round our walk. With a gap across the seat, older walkers who depend on that break have to keep going to the next bench.\n"
            "\n"
            "Could the park maintenance team replace the missing slats and check that the remaining boards and bolts are secure before people sit here again?"
        ),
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
                if kind == "affected":
                    wf.record(
                        conn,
                        rid,
                        actor,
                        kind,
                        "also marked this issue as affected",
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
        api.auth.grant_coordinator(conn)
        api.auth.route_existing(conn)
        if conn.execute("PRAGMA foreign_key_check").fetchone():
            raise RuntimeError("Foreign key check failed.")
        with os.fdopen(
            os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
        ) as file:
            file.write(credentials)
    print(f"Demo added. Private credentials: {target}")


if __name__ == "__main__":
    seed()
