-- ÇOKLU SİTE GEÇİŞİ — 1. ADIM: yeni kodu deploy etmeden ÖNCE bir kez çalıştır (Cloudflare → D1 → click-guard → Console).
ALTER TABLE events ADD COLUMN site TEXT;
UPDATE events SET site = 'sakarya' WHERE site IS NULL;
CREATE INDEX IF NOT EXISTS idx_events_site ON events(site, ts);
CREATE TABLE IF NOT EXISTS sites (origin TEXT PRIMARY KEY, name TEXT NOT NULL, ads TEXT, phone TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS ads_ex (cid TEXT, ip TEXT, ts INTEGER, state TEXT, res TEXT, note TEXT, PRIMARY KEY (cid, ip));
INSERT OR IGNORE INTO sites (origin, name, ads, phone, ts) VALUES ('sakaryadacekicim.com', 'sakarya', '8377094892', '+905368170589', strftime('%s','now'));
