CREATE TABLE auronet_post_reactions (
 post_id TEXT NOT NULL REFERENCES auronet_records(id) ON DELETE CASCADE,
 actor TEXT NOT NULL,
 emoji TEXT NOT NULL CHECK (emoji IN ('👍','👍🏻','👍🏼','👍🏽','👍🏾','👍🏿','❤️','🙏','🙏🏻','🙏🏼','🙏🏽','🙏🏾','🙏🏿','😊','🎉','🤔')),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (post_id,actor)
);
--> statement-breakpoint
CREATE INDEX auronet_post_reactions_counts ON auronet_post_reactions(post_id,emoji);
