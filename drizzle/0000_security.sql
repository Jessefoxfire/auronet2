CREATE TABLE auronet_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE auronet_drafts (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, ciphertext TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX auronet_drafts_owner_updated ON auronet_drafts(owner_id, updated_at);
--> statement-breakpoint
CREATE TABLE auronet_rate_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX auronet_rate_expiry ON auronet_rate_limits(expires_at);
--> statement-breakpoint
CREATE TABLE auronet_audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL, request_id TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX auronet_audit_created ON auronet_audit(created_at);
--> statement-breakpoint
CREATE TRIGGER auronet_draft_quota BEFORE INSERT ON auronet_drafts WHEN (SELECT COUNT(*) FROM auronet_drafts WHERE owner_id=NEW.owner_id)>=100 BEGIN SELECT RAISE(ABORT, 'draft_quota_exceeded'); END;
