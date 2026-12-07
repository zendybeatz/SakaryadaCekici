CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL,
  sid TEXT, vid TEXT, gclid TEXT,
  ip TEXT, country TEXT, asn INTEGER, org TEXT, ua TEXT,
  path TEXT, ref TEXT, dur INTEGER, inter INTEGER,
  sw INTEGER, sh INTEGER, lang TEXT, tz TEXT,
  city TEXT, region TEXT, device TEXT, browser TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_ip ON events(ip);

-- Mevcut tabloya ekleme (bir kez): ALTER TABLE events ADD COLUMN city TEXT; ... region, device, browser
