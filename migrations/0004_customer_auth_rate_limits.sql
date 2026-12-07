-- Apply before enabling public customer authentication.
CREATE TABLE IF NOT EXISTS customer_auth_rate_limits (
  scope TEXT PRIMARY KEY CHECK (scope IN ('start','callback')),
  window_start INTEGER NOT NULL CHECK (window_start >= 0),
  hits INTEGER NOT NULL CHECK (hits > 0)
);
