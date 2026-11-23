CREATE TABLE auronet_carousel_photos (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 id TEXT NOT NULL UNIQUE,
 object_key TEXT NOT NULL UNIQUE,
 caption TEXT NOT NULL,
 credit_mode TEXT NOT NULL CHECK (credit_mode IN ('anonymous','named')),
 display_name TEXT NOT NULL,
 uploader_id TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
