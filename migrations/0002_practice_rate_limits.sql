-- Apply to existing kinetic-practice D1 before enabling the private API.
CREATE TABLE IF NOT EXISTS practice_rate_limits (
  scope TEXT PRIMARY KEY CHECK (scope IN ('bookings','tracking')),
  window_start INTEGER NOT NULL CHECK (window_start >= 0),
  hits INTEGER NOT NULL CHECK (hits > 0)
);
