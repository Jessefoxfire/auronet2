ALTER TABLE auronet_members ADD COLUMN is_moderator INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE auronet_members ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE auronet_join_reviews (member_id TEXT PRIMARY KEY, decision TEXT NOT NULL CHECK(decision IN ('Approved','Declined')), reviewer_actor TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', reviewed_at INTEGER NOT NULL);
