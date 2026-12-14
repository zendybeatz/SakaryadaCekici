# Tıklama koruması (çoklu site)

Google Ads'ten (`gclid` ile) gelen ziyaretleri kaydeder, tekrar tıklayanı engeller, istenirse IP'yi Ads hesabından otomatik dışlar. Tek worker birden çok siteye ve Ads hesabına hizmet verir; her sitenin kayıtları, engelleri ve Ads hesabı ayrıdır.

## Yeni site / müşteri ekleme (bilgisayar gerekmez)
1. Siteye `assets/guard.js` ve `<meta name="guard-endpoint" content="https://click-guard.<hesap>.workers.dev/e">` ekle (telefon numarası koda yazılmaz).
2. Tarayıcıda aç (tek satır, müşteri başına bir kez):
   `https://click-guard.<hesap>.workers.dev/sites?key=REPORT_KEY&action=add&origin=musteri.com&name=musteri&ads=123-456-7890&phone=05xx xxx xx xx`
   - `ads`: müşterinin Google Ads hesap numarası (Ataç Group yönetici hesabına bağlı olmalı). Boş bırakılırsa yalnızca site koruması çalışır, Ads dışlaması yapılmaz.
   - `phone`: engel ekranındaki "Bizi arayın" numarası.
3. Siteleri görmek: `/sites?key=REPORT_KEY` · kaldırmak: `&action=remove&origin=musteri.com`
4. Rapor: `/report?key=REPORT_KEY` (üstteki bağlantılardan site seçilir, `&site=musteri` ile filtrelenir).
5. Ads: `/ads?key=REPORT_KEY&action=status[&site=musteri]` · `action=test&site=musteri` (bağlantı denemesi, hesapta değişiklik yapmaz) · `action=undo&site=musteri` (o sitenin tüm dışlamalarını geri alır).

Mevcut tek siteli kurulumdan geçiş: `worker/migrate-multisite.sql` (deploy öncesi), deploy, sonra `migrate-multisite-step2.sql`.

## Sıkı mod (site bazlı)
`STRICT_SITES` değişkenine site adı yazılırsa (virgülle birden çok) o sitede: reklamdan girip arama/WhatsApp/konum vermeden çıkan ziyaretçi, dokunma ve süreye bakılmadan **ilk çıkışta** engellenir. Çıkıştan `STRICT_WAIT_SECONDS` (25 sn) sonra aynı oturumda yeni kayıt (başka sayfa) veya arama/yazma yoksa karar verilir. Sabit hat IPv4'leri aynı anda Ads'ten dışlanır (`ADS_AUTO_EXCLUDE=1`); mobil operatör ve IPv6 adresleri yalnızca sitede engellenir (Ads IPv6'yı desteklemez, mobil IP çok kişiyle paylaşılır). Google dışlamayı birkaç dakikada uygular. Değişkenler Cloudflare panelinden yönetilir (`wrangler deploy` onları silebilir).

---
(Aşağıdaki ilk kurulum adımları tek seferliktir.)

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
