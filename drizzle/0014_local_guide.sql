CREATE TABLE auronet_guide (
 id TEXT PRIMARY KEY, owner_actor TEXT NOT NULL, payload TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('Pending','Published','Removed')),
 version INTEGER NOT NULL DEFAULT 1, source_key TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, published_at INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX auronet_guide_status ON auronet_guide(status,published_at);
--> statement-breakpoint
CREATE INDEX auronet_guide_owner ON auronet_guide(owner_actor,created_at);
