ALTER TABLE auronet_service_ratings ADD COLUMN review TEXT;
--> statement-breakpoint
ALTER TABLE auronet_service_ratings ADD COLUMN reviewed_at INTEGER;
--> statement-breakpoint
CREATE INDEX auronet_service_review_order ON auronet_service_ratings(source,service_id,reviewed_at DESC) WHERE review IS NOT NULL;
