CREATE TABLE IF NOT EXISTS sports_cache(
 key TEXT PRIMARY KEY,
 value TEXT,
 next_refresh INTEGER NOT NULL DEFAULT 0,
 lease_token TEXT
);
INSERT OR IGNORE INTO sports_cache(key,next_refresh) VALUES('football-data',0);
