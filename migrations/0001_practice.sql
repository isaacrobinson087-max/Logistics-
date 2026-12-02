-- KINETIC practice-only D1 schema. Never insert actual customer information.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS bookings (
  ref TEXT PRIMARY KEY,
  pickup_label TEXT NOT NULL,
  dropoff_label TEXT NOT NULL,
  parcel_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Request received',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tracking_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_ref TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (booking_ref) REFERENCES bookings(ref) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS tracking_events_booking_idx ON tracking_events(booking_ref,id);
