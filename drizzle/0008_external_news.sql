CREATE TABLE auronet_news_stories (
 id TEXT PRIMARY KEY,
 payload TEXT NOT NULL,
 published_at INTEGER NOT NULL,
 added_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX auronet_news_published ON auronet_news_stories(published_at DESC);
--> statement-breakpoint
CREATE TABLE auronet_news_reactions (
 story_id TEXT NOT NULL REFERENCES auronet_news_stories(id) ON DELETE CASCADE,
 actor TEXT NOT NULL,
 emoji TEXT NOT NULL CHECK (emoji IN ('👍','👍🏻','👍🏼','👍🏽','👍🏾','👍🏿','❤️','🙏','🙏🏻','🙏🏼','🙏🏽','🙏🏾','🙏🏿','😊','🎉','🤔')),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (story_id,actor)
);
--> statement-breakpoint
CREATE INDEX auronet_news_reaction_counts ON auronet_news_reactions(story_id,emoji);
--> statement-breakpoint
CREATE TABLE auronet_news_comments (
 id TEXT PRIMARY KEY,
 story_id TEXT NOT NULL REFERENCES auronet_news_stories(id) ON DELETE CASCADE,
 owner_actor TEXT NOT NULL,
 payload TEXT NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('Visible','Removed')),
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX auronet_news_comment_story ON auronet_news_comments(story_id,status,created_at);
