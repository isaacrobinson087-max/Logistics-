-- Additive owner-only email authentication pilot. No existing records changed.
CREATE TABLE IF NOT EXISTS customer_passwords (
 customer_id TEXT PRIMARY KEY REFERENCES customer_accounts(id) ON DELETE CASCADE,
 password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customer_email_challenges (
 token_hash TEXT PRIMARY KEY,
 purpose TEXT NOT NULL CHECK(purpose IN ('register','login','reset')),
 email TEXT NOT NULL,
 customer_id TEXT,
 password_hash TEXT NOT NULL,
 code_mac TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5)
);
CREATE INDEX IF NOT EXISTS customer_email_challenge_expiry ON customer_email_challenges(expires_at);
CREATE TABLE IF NOT EXISTS customer_email_limits (
 scope TEXT PRIMARY KEY,
 window_start INTEGER NOT NULL,
 hits INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS customer_password_change_revoke
AFTER UPDATE OF password_hash ON customer_passwords
WHEN OLD.password_hash <> NEW.password_hash
BEGIN
 DELETE FROM customer_sessions WHERE customer_id=NEW.customer_id;
END;
