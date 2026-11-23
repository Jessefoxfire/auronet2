CREATE TABLE auronet_members (id TEXT PRIMARY KEY, provider_user_id TEXT UNIQUE, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('Admin','User')), status TEXT NOT NULL CHECK(status IN ('Pending','Approved','Suspended')), groups_json TEXT NOT NULL DEFAULT '[]', version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE auronet_records (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('event','content','copy')), payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX auronet_records_kind ON auronet_records(kind, updated_at);
