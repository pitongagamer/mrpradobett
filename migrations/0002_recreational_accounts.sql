CREATE TABLE IF NOT EXISTS arena_players(
 id TEXT PRIMARY KEY, nickname TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(nickname) BETWEEN 3 AND 24),
 access_hash TEXT NOT NULL, balance INTEGER NOT NULL DEFAULT 1000 CHECK(balance BETWEEN 0 AND 1000000000),
 net_score INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, settled INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL, last_reward_day TEXT
);
CREATE TABLE IF NOT EXISTS arena_sessions(token_hash TEXT PRIMARY KEY,player_id TEXT NOT NULL REFERENCES arena_players(id),expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS arena_sessions_exp ON arena_sessions(expires_at);
CREATE TABLE IF NOT EXISTS arena_auth_limits(bucket TEXT PRIMARY KEY,attempts INTEGER NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS arena_tickets(
 id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES arena_players(id), nonce TEXT NOT NULL,
 selections TEXT NOT NULL, stake INTEGER NOT NULL CHECK(stake BETWEEN 1 AND 500), multiplier REAL NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','won','lost','void')),
 payout INTEGER, created_at INTEGER NOT NULL, due_at INTEGER NOT NULL, next_check INTEGER NOT NULL,
 settled_at INTEGER, settle_token TEXT, UNIQUE(player_id,nonce)
);
CREATE INDEX IF NOT EXISTS arena_tickets_player ON arena_tickets(player_id,created_at DESC);
CREATE INDEX IF NOT EXISTS arena_tickets_due ON arena_tickets(status,next_check,due_at);
CREATE INDEX IF NOT EXISTS arena_players_rank ON arena_players(net_score DESC,wins DESC,created_at);
CREATE TABLE IF NOT EXISTS arena_rewards(
 id TEXT PRIMARY KEY,player_id TEXT NOT NULL REFERENCES arena_players(id),reward_day TEXT NOT NULL,
 ready_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,claimed INTEGER NOT NULL DEFAULT 0,claim_token TEXT,
 UNIQUE(player_id,reward_day)
);
