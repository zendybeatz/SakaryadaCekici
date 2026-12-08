CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL,
  sid TEXT, vid TEXT, gclid TEXT,
  ip TEXT, country TEXT, asn INTEGER, org TEXT, ua TEXT,
  path TEXT, ref TEXT, dur INTEGER, inter INTEGER,
  sw INTEGER, sh INTEGER, lang TEXT, tz TEXT,
  city TEXT, region TEXT, device TEXT, browser TEXT,
  lat REAL, lon REAL, postal TEXT, glat REAL, glon REAL, gacc INTEGER, ipk TEXT, site TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_site ON events(site, ts);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_ip ON events(ip);

-- Mevcut tabloya ekleme (bir kez): ALTER TABLE events ADD COLUMN city TEXT; ... region, device, browser
CREATE INDEX IF NOT EXISTS idx_events_ipk ON events(ipk);

-- Google Ads IP dışlama kuyruğu
CREATE TABLE IF NOT EXISTS ads_excl (
  ip TEXT PRIMARY KEY, ts INTEGER, state TEXT, res TEXT, note TEXT
);

-- Çoklu site: her site kendi Ads hesabı ve telefonuyla (yönetim: /sites?key=...)
CREATE TABLE IF NOT EXISTS sites (origin TEXT PRIMARY KEY, name TEXT NOT NULL, ads TEXT, phone TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS ads_ex (cid TEXT, ip TEXT, ts INTEGER, state TEXT, res TEXT, note TEXT, PRIMARY KEY (cid, ip));
-- (ads_excl eski, tek hesaplı tablodur; yeni kod ads_ex kullanır)
