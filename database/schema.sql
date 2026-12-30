CREATE TABLE IF NOT EXISTS citizens (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, handle TEXT UNIQUE NOT NULL,
 identity_token TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, recovery TEXT NOT NULL,
 joined TEXT DEFAULT CURRENT_DATE, locality TEXT DEFAULT '', bio TEXT DEFAULT '',
 avatar BLOB, staff INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, citizen INTEGER REFERENCES citizens, expires INTEGER
);
CREATE TABLE IF NOT EXISTS reports (
 id INTEGER PRIMARY KEY, author INTEGER REFERENCES citizens, title TEXT, description TEXT,
 category TEXT, locality TEXT, created INTEGER DEFAULT (unixepoch()), shares INTEGER DEFAULT 0,
 status TEXT DEFAULT 'reported', priority TEXT DEFAULT 'medium'
);
CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY, report INTEGER REFERENCES reports, image BLOB);
CREATE TABLE IF NOT EXISTS reactions (
 citizen INTEGER REFERENCES citizens, report INTEGER REFERENCES reports, kind TEXT,
 created INTEGER DEFAULT (unixepoch()), PRIMARY KEY(citizen,report,kind)
);
CREATE TABLE IF NOT EXISTS follows (citizen INTEGER REFERENCES citizens, target INTEGER REFERENCES citizens, PRIMARY KEY(citizen,target));
CREATE TABLE IF NOT EXISTS activity (
 id INTEGER PRIMARY KEY, citizen INTEGER REFERENCES citizens, report INTEGER REFERENCES reports,
 kind TEXT, body TEXT, created INTEGER DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS alerts (
 citizen INTEGER REFERENCES citizens, event INTEGER REFERENCES activity, unread INTEGER DEFAULT 1, PRIMARY KEY(citizen,event)
);

-- Optional hackathon fixtures. Existing accounts and reports need no migration.
CREATE TABLE IF NOT EXISTS demo_accounts (
 citizen INTEGER PRIMARY KEY REFERENCES citizens, seed_key TEXT UNIQUE NOT NULL, city TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS demo_cases (
 report INTEGER PRIMARY KEY REFERENCES reports, seed_key TEXT UNIQUE,
 detection TEXT NOT NULL, confidence INTEGER NOT NULL, department TEXT NOT NULL,
 officer TEXT NOT NULL, severity TEXT NOT NULL, rationale TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS completion_photos (
 event INTEGER PRIMARY KEY REFERENCES activity, image BLOB NOT NULL
);

-- Staff alone grants no authority. '*' explicitly coordinates all departments.
CREATE TABLE IF NOT EXISTS authority_scope (
 citizen INTEGER PRIMARY KEY REFERENCES citizens,
 department TEXT NOT NULL, supervisor INTEGER NOT NULL DEFAULT 0 CHECK(supervisor IN (0,1)),
 jurisdiction TEXT NOT NULL, contact TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS assignments (
 report INTEGER PRIMARY KEY REFERENCES reports,
 department TEXT NOT NULL, officer INTEGER REFERENCES authority_scope(citizen),
 original_priority TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_by_report ON activity(report,created,id);
