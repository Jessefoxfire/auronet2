CREATE TABLE auronet_comment_reactions (
 comment_id TEXT NOT NULL REFERENCES auronet_post_comments(id) ON DELETE CASCADE,
 actor TEXT NOT NULL,
 emoji TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (comment_id,actor)
);
--> statement-breakpoint
CREATE INDEX auronet_comment_reaction_counts ON auronet_comment_reactions(comment_id,emoji);
