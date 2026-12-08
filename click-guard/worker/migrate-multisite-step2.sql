-- ÇOKLU SİTE GEÇİŞİ — 2. ADIM: yeni kodu deploy ettikten SONRA bir kez çalıştır.
-- Eski kuyruktaki Ads dışlamalarını yeni tabloya (Sakarya hesabı) taşır, böylece "undo" onları da geri alabilir.
INSERT OR IGNORE INTO ads_ex (cid, ip, ts, state, res, note) SELECT '8377094892', ip, ts, state, res, note FROM ads_excl;
