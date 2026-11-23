CREATE TABLE auronet_market_listings (
 id TEXT PRIMARY KEY,
 owner_actor TEXT NOT NULL,
 payload TEXT NOT NULL,
 image_key TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK (status IN ('Active','Completed','Removed')),
 version INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX auronet_market_active ON auronet_market_listings(status,updated_at);
--> statement-breakpoint
CREATE INDEX auronet_market_owner ON auronet_market_listings(owner_actor,updated_at);
--> statement-breakpoint
CREATE INDEX auronet_market_image ON auronet_market_listings(image_key,status);
