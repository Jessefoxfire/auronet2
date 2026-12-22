CREATE TABLE IF NOT EXISTS auronet_service_ratings (
 source TEXT NOT NULL CHECK(source IN ('directory','guide')),
 service_id TEXT NOT NULL,
 voter TEXT NOT NULL,
 score INTEGER NOT NULL CHECK(typeof(score)='integer' AND score BETWEEN 1 AND 10),
 PRIMARY KEY(source,service_id,voter)
);
