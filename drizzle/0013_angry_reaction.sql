-- Add the angry reaction while preserving every existing reaction.
CREATE TABLE auronet_post_reactions_with_angry (
 post_id TEXT NOT NULL REFERENCES auronet_records(id) ON DELETE CASCADE,
 actor TEXT NOT NULL,
 emoji TEXT NOT NULL CHECK (emoji IN ('😠','😂','❤️','🥰','😊','🙏','🙏🏻','🙏🏼','🙏🏽','🙏🏾','🙏🏿','👍','👍🏻','👍🏼','👍🏽','👍🏾','👍🏿','😍','🤣','🔥','✨','🎉','👏','👏🏻','👏🏼','👏🏽','👏🏾','👏🏿','🙌','🙌🏻','🙌🏼','🙌🏽','🙌🏾','🙌🏿','🫶','🫶🏻','🫶🏼','🫶🏽','🫶🏾','🫶🏿','🥹','💚','💪','💪🏻','💪🏼','💪🏽','💪🏾','💪🏿','🤗','😎','🤩','🤔','😮','🥳','😭','😢','😅','👋','👋🏻','👋🏼','👋🏽','👋🏾','👋🏿','🌈','🌻','🕊️','🤝','🌱','🕯️','🌟','💛','❤️‍🩹','🙂','😀','😘','😉','😇','🙃','😴','🧡','💙','💜','🤍','💕','💖','💐','🎂','🎁','🌸','🌺','🪷','🌹','🌿','🌳','🌴','☀️','🌍','🦋','🐝','🐱','🌊','🤞','🤞🏻','🤞🏼','🤞🏽','🤞🏾','🤞🏿','✌️','✌🏻','✌🏼','✌🏽','✌🏾','✌🏿')),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (post_id,actor)
);
--> statement-breakpoint
INSERT INTO auronet_post_reactions_with_angry (post_id,actor,emoji,updated_at) SELECT post_id,actor,emoji,updated_at FROM auronet_post_reactions;
--> statement-breakpoint
DROP TABLE auronet_post_reactions;
--> statement-breakpoint
ALTER TABLE auronet_post_reactions_with_angry RENAME TO auronet_post_reactions;
--> statement-breakpoint
CREATE INDEX auronet_post_reactions_counts ON auronet_post_reactions(post_id,emoji);
--> statement-breakpoint
CREATE TABLE auronet_news_reactions_with_angry (
 story_id TEXT NOT NULL REFERENCES auronet_news_stories(id) ON DELETE CASCADE,
 actor TEXT NOT NULL,
 emoji TEXT NOT NULL CHECK (emoji IN ('😠','😂','❤️','🥰','😊','🙏','🙏🏻','🙏🏼','🙏🏽','🙏🏾','🙏🏿','👍','👍🏻','👍🏼','👍🏽','👍🏾','👍🏿','😍','🤣','🔥','✨','🎉','👏','👏🏻','👏🏼','👏🏽','👏🏾','👏🏿','🙌','🙌🏻','🙌🏼','🙌🏽','🙌🏾','🙌🏿','🫶','🫶🏻','🫶🏼','🫶🏽','🫶🏾','🫶🏿','🥹','💚','💪','💪🏻','💪🏼','💪🏽','💪🏾','💪🏿','🤗','😎','🤩','🤔','😮','🥳','😭','😢','😅','👋','👋🏻','👋🏼','👋🏽','👋🏾','👋🏿','🌈','🌻','🕊️','🤝','🌱','🕯️','🌟','💛','❤️‍🩹','🙂','😀','😘','😉','😇','🙃','😴','🧡','💙','💜','🤍','💕','💖','💐','🎂','🎁','🌸','🌺','🪷','🌹','🌿','🌳','🌴','☀️','🌍','🦋','🐝','🐱','🌊','🤞','🤞🏻','🤞🏼','🤞🏽','🤞🏾','🤞🏿','✌️','✌🏻','✌🏼','✌🏽','✌🏾','✌🏿')),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (story_id,actor)
);
--> statement-breakpoint
INSERT INTO auronet_news_reactions_with_angry (story_id,actor,emoji,updated_at) SELECT story_id,actor,emoji,updated_at FROM auronet_news_reactions;
--> statement-breakpoint
DROP TABLE auronet_news_reactions;
--> statement-breakpoint
ALTER TABLE auronet_news_reactions_with_angry RENAME TO auronet_news_reactions;
--> statement-breakpoint
CREATE INDEX auronet_news_reaction_counts ON auronet_news_reactions(story_id,emoji);
--> statement-breakpoint
