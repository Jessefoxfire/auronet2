CREATE TABLE auronet_post_comments (
 id TEXT PRIMARY KEY,
 post_id TEXT NOT NULL REFERENCES auronet_records(id) ON DELETE CASCADE,
 owner_actor TEXT NOT NULL,
 payload TEXT NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('Visible','Removed')),
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX auronet_post_comment_counts ON auronet_post_comments(post_id,status,created_at);
