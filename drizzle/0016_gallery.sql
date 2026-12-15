CREATE TABLE gallery_grants (code TEXT PRIMARY KEY, challenge TEXT NOT NULL, member TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE gallery_accounts (
 id TEXT PRIMARY KEY, member TEXT UNIQUE,
 password_hash TEXT, recovery_hash TEXT, profile TEXT NOT NULL, created INTEGER NOT NULL,
 CHECK ((member IS NOT NULL AND password_hash IS NULL AND recovery_hash IS NULL)
 OR (member IS NULL AND password_hash IS NOT NULL AND recovery_hash IS NOT NULL
 AND length(password_hash)=140 AND substr(password_hash,1,10)='scrypt-v1$' AND substr(password_hash,54,1)='$'
 AND length(recovery_hash)=43 AND recovery_hash NOT GLOB '*[^A-Za-z0-9_-]*'))
);
--> statement-breakpoint
CREATE TABLE gallery_sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX gallery_session_expiry ON gallery_sessions(expires);
--> statement-breakpoint
CREATE TABLE gallery_visits (account TEXT PRIMARY KEY, token TEXT NOT NULL, space TEXT NOT NULL, pose TEXT NOT NULL, seen INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX gallery_space ON gallery_visits(space,seen);
--> statement-breakpoint
CREATE TABLE gallery_events (id TEXT PRIMARY KEY, host TEXT NOT NULL, slide INTEGER NOT NULL, expires INTEGER NOT NULL);
