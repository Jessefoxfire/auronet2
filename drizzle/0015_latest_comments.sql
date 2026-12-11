CREATE INDEX IF NOT EXISTS auronet_latest_visible_comments ON auronet_post_comments(created_at DESC,id DESC) WHERE status='Visible';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auronet_latest_visible_news_comments ON auronet_news_comments(created_at DESC,id DESC) WHERE status='Visible';
