# Tıklama koruması (MVP, yalnızca izleme)

Google Ads'ten (`gclid` ile) gelen ziyaretleri kaydeder, şüpheli IP'leri listeler. **Ads ayarlarına dokunmaz.**

- `assets/guard.js`: siteye eklenen takip kodu. `<meta name="guard-endpoint">` yoksa hiçbir şey göndermez.
- `click-guard/worker/`: Cloudflare Worker + D1 (kayıt, kural motoru, `/report` sayfası).

## Kurulum (bir kez)
1. `cd click-guard/worker && npx wrangler login`
2. `npx wrangler d1 create click-guard` → çıkan `database_id`'yi `wrangler.toml`'a yaz
3. `npx wrangler d1 execute click-guard --remote --file=schema.sql`
4. `npx wrangler secret put REPORT_KEY` (uzun rastgele bir parola gir)
5. `npx wrangler deploy` → çıkan adres: `https://click-guard.<hesap>.workers.dev`
6. Sitede `<meta name="guard-endpoint" content="https://click-guard.<hesap>.workers.dev/e">` ekle (aşağıdaki script bunu yapar).
7. Rapor: `https://click-guard.<hesap>.workers.dev/report?key=PAROLA`

## Veri ve KVKK
Yalnızca reklam ziyaretleri kaydedilir; IP, cihaz kimliği (rastgele), tarayıcı bilgisi. 30 gün sonra otomatik silinir. Sitede aydınlatma metni/çerez bildirimine eklenmeli.
