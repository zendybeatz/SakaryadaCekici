const HOSTING = /(hosting|server|cloud|vps|digitalocean|amazon|aws|google llc|microsoft|azure|ovh|hetzner|linode|vultr|choopa|m247|datacamp|leaseweb|contabo|oracle|alibaba|tencent|colocation|datacenter|data center)/i;
const DAY = 86400;

function parseUA(ua) {
  ua = ua || '';
  let os = '', device = '', browser = '';
  let m;
  if ((m = ua.match(/Android ([\d.]+); ([^;)]+)/))) {
    os = 'Android ' + m[1].split('.')[0];
    const model = m[2].trim();
    const brands = [[/^SM-|^Galaxy/i, 'Samsung'], [/^Pixel/i, 'Google'], [/^(Redmi|Mi |POCO|M\d{4}|2\d{6,}[A-Z]?)/i, 'Xiaomi'], [/^(CPH|RMX)/i, 'OPPO/Realme'], [/^(TECNO|Infinix|itel)/i, ''], [/^(ELS|NOH|ANA|LYA|VOG|JSN|MAR|ALN|NAM|LIO)/i, 'Huawei'], [/^(V\d{4}|vivo)/i, 'Vivo'], [/^(XT\d|moto)/i, 'Motorola']];
    let brand = ''; for (const [re, b] of brands) if (re.test(model)) { brand = b; break; }
    device = (brand ? brand + ' ' : '') + model;
  } else if (/iPhone/.test(ua)) { device = 'Apple iPhone'; os = (m = ua.match(/OS (\d+)_/)) ? 'iOS ' + m[1] : 'iOS'; }
  else if (/iPad/.test(ua)) { device = 'Apple iPad'; os = 'iPadOS'; }
  else if (/Windows NT/.test(ua)) { device = 'Bilgisayar'; os = 'Windows'; }
  else if (/Macintosh/.test(ua)) { device = 'Bilgisayar'; os = 'macOS'; }
  else if (/Linux/.test(ua)) { device = 'Bilgisayar/Linux'; os = 'Linux'; }
  if (/Instagram/.test(ua)) browser = 'Instagram';
  else if (/FBAN|FBAV/.test(ua)) browser = 'Facebook';
  else if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/SamsungBrowser/.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\/|CriOS/.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  return { device: (device + (os ? ' (' + os + ')' : '')).slice(0, 100) || null, browser: browser || null };
}

// IPv6'da bir cihaz aynı hatta adresini sık değiştirir; ilk 64 bit (/64) aynı hattı gösterir.
function ipKey(ip) {
  if (!ip) return ip;
  const v4 = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1];
  if (!ip.includes(':')) return ip;
  const [h, t = ''] = ip.split('::');
  const head = h ? h.split(':') : [];
  const tail = t ? t.split(':') : [];
  const mid = ip.includes('::') ? Array(Math.max(0, 8 - head.length - tail.length)).fill('0') : [];
  return [...head, ...mid, ...tail].map(x => x.padStart(4, '0')).slice(0, 4).join(':') + '::/64';
}

// ===================== Çoklu site =====================
// Her siteyi Origin başlığından tanırız. Siteler D1'deki `sites` tablosunda tutulur (/sites adresiyle eklenir).
// Her site kendi Ads hesabına (ads) ve kendi telefonuna (phone) sahip olabilir; kayıtlar ve engeller siteye göre ayrıdır.
const hostOf = o => { try { return new URL(/^https?:/i.test(o) ? o : 'https://' + o).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
let siteCache = { t: 0, m: null };
async function getSites(env, fresh) {
  const now = Date.now();
  if (!fresh && siteCache.m && now - siteCache.t < 60000) return siteCache.m;
  const m = {};
  try { for (const r of (await env.DB.prepare('SELECT origin,name,ads,phone FROM sites').all()).results) m[r.origin] = r; } catch (e) {}
  siteCache = { t: now, m };
  return m;
}
async function siteFor(env, origin) {
  const host = hostOf(origin || '');
  if (!host) return null;
  const s = (await getSites(env))[host];
  if (s) return s;
  // eski ayar: ALLOWED_ORIGINS'te olan site, tabloya eklenmemiş olsa da çalışır
  const legacy = (env.ALLOWED_ORIGINS || '').split(',').map(x => hostOf(x.trim())).filter(Boolean);
  return legacy.includes(host) ? { origin: host, name: host, ads: env.ADS_CUSTOMER_ID || null, phone: null } : null;
}
const digits = v => String(v || '').replace(/\D/g, '');
function normPhone(v) {
  let d = digits(v);
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '90' + d.slice(1);
  if (d.length === 10) d = '90' + d;
  return '+' + d;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const site = await siteFor(env, origin);
    const cors = site ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type' } });

    if (url.pathname === '/e' && req.method === 'POST') {
      if (!site) return new Response('forbidden', { status: 403 });
      let d; try { d = JSON.parse(await req.text()); } catch { return new Response('bad', { status: 400, headers: cors }); }
      if (!d || !d.gclid || !['view', 'interact', 'call', 'wa', 'leave', 'geo'].includes(d.type)) return new Response('bad', { status: 400, headers: cors });
      const s = (v, n) => (v == null ? null : String(v).slice(0, n));
      const i = v => (v != null && Number.isFinite(+v) ? Math.round(+v) : null);
      const num = v => (v != null && v !== '' && Number.isFinite(+v) ? +v : null);
      const cf = req.cf || {};
      const ua = req.headers.get('User-Agent') || '';
      const dv = parseUA(ua);
      await env.DB.prepare('INSERT INTO events (ts,type,sid,vid,gclid,ip,country,asn,org,ua,path,ref,dur,inter,sw,sh,lang,tz,city,region,device,browser,lat,lon,postal,glat,glon,gacc,ipk,site) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(Math.floor(Date.now() / 1000), d.type, s(d.sid, 40), s(d.vid, 60), s(d.gclid, 200),
          req.headers.get('CF-Connecting-IP'), cf.country || null, cf.asn || null, s(cf.asOrganization, 100),
          s(ua, 250), s(d.path, 120), s(d.ref, 200), i(d.dur), i(d.inter), i(d.sw), i(d.sh), s(d.lang, 20), s(d.tz, 40), s(cf.city, 60), s(cf.region, 60), dv.device, dv.browser,
          num(cf.latitude), num(cf.longitude), s(cf.postalCode, 12), num(d.glat), num(d.glon), i(d.gacc), ipKey(req.headers.get('CF-Connecting-IP')), site.name)
        .run();
      // Sıkı mod (STRICT_SITES): reklamdan girip arama/WhatsApp/konum vermeden çıkan ziyaretçi ilk çıkışında engellenir ve (sabit hat ise) Ads'ten dışlanır.
      // Sitede başka sayfaya geçen kişi çıkmış sayılmaz: çıkıştan STRICT_WAIT_SECONDS (25) sonra aynı oturumda yeni kayıt yoksa karar verilir.
      if (d.type === 'leave' && isStrict(env, site)) {
        const rawIp = req.headers.get('CF-Connecting-IP') || '';
        const ipk0 = ipKey(rawIp), vid0 = s(d.vid, 60) || '', sid0 = s(d.sid, 40) || '', t0 = Math.floor(Date.now() / 1000);
        ctx.waitUntil((async () => {
          await new Promise(r => setTimeout(r, (+env.STRICT_WAIT_SECONDS || 25) * 1000));
          const act = (await env.DB.prepare("SELECT 1 FROM events WHERE ts > ? AND site = ? AND (ipk = ? OR (vid = ? AND vid != '')) AND type IN ('call','wa','geo') LIMIT 1").bind(t0 - DAY, site.name, ipk0, vid0).all()).results;
          if (act.length) return; // aradı/yazdı/konum verdi: korumalı
          const more = (await env.DB.prepare("SELECT 1 FROM events WHERE ts >= ? AND site = ? AND sid = ? AND type != 'leave' LIMIT 1").bind(t0, site.name, sid0).all()).results;
          if (more.length) return; // sitede başka sayfaya geçti / geri döndü: hâlâ geziyor
          await tryExclude(env, site, rawIp, cf.asn);
        })().catch(() => {}));
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/b' && req.method === 'GET') {
      if (!site) return new Response('forbidden', { status: 403 });
      const hdr = { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' };
      const off = new Response('{"blocked":false}', { headers: hdr });
      const ph = site.phone || null;
      if (env.BLOCK_ENABLED !== '1') return off;
      if (/Googlebot|AdsBot|Mediapartners|Google-|bingbot/i.test(req.headers.get('User-Agent') || '')) return off;
      const ipk = ipKey(req.headers.get('CF-Connecting-IP'));
      const vid = (url.searchParams.get('vid') || '').slice(0, 60);
      const since = Math.floor(Date.now() / 1000) - DAY;
      const rows = (await env.DB.prepare("SELECT type,gclid,vid,ip,ipk,sid,ts FROM events WHERE ts > ? AND site = ? AND (ipk = ? OR (vid = ? AND vid != ''))").bind(since, site.name, ipk, vid).all()).results;
      const asn = String((req.cf || {}).asn || '');
      const strictHit = isStrict(env, site) && strictBounced(rows, env, Math.floor(Date.now() / 1000));
      const blocked = strictHit || decideBlock(rows, ipk, vid, env, asn);
      // Reklamdan para kesilmesin: yalnızca IP kuralıyla (veya sıkı mod çıkışıyla) yakalanan, sade IPv4 adresleri Ads dışlama kuyruğuna alınır
      const rawIp = req.headers.get('CF-Connecting-IP') || '';
      if (blocked && (strictHit || ipRuleHit(rows, ipk, env, asn))) ctx.waitUntil(tryExclude(env, site, rawIp, (req.cf || {}).asn).catch(() => {}));
      return new Response(JSON.stringify({ blocked, phone: blocked ? ph : null }), { headers: hdr });
    }

    if (url.pathname === '/report' || url.pathname === '/report.json') {
      if (!env.REPORT_KEY || url.searchParams.get('key') !== env.REPORT_KEY) return new Response('unauthorized', { status: 401 });
      const days = Math.min(30, Math.max(1, +url.searchParams.get('days') || 7));
      const only = (url.searchParams.get('site') || '').toLowerCase();
      const since = Math.floor(Date.now() / 1000) - days * DAY;
      const rows = (only ? await env.DB.prepare('SELECT * FROM events WHERE ts > ? AND site = ? ORDER BY ts').bind(since, only).all()
                         : await env.DB.prepare('SELECT * FROM events WHERE ts > ? ORDER BY ts').bind(since).all()).results;
      const out = analyze(rows, env);
      if (url.pathname === '/report.json') return Response.json(out);
      const names = Object.values(await getSites(env, true)).map(x => x.name);
      return new Response(html(out, days, only, names, url.searchParams.get('key')), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/sites') {
      if (!env.REPORT_KEY || url.searchParams.get('key') !== env.REPORT_KEY) return new Response('unauthorized', { status: 401 });
      const act = url.searchParams.get('action') || 'list';
      try {
        if (act === 'add') {
          const host = hostOf(url.searchParams.get('origin') || '');
          const name = (url.searchParams.get('name') || host.split('.')[0]).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
          if (!host || !name) return Response.json({ error: 'origin ve name gerekli' }, { status: 400 });
          const ads = digits(url.searchParams.get('ads')) || null, phone = normPhone(url.searchParams.get('phone'));
          await env.DB.prepare('INSERT OR REPLACE INTO sites (origin,name,ads,phone,ts) VALUES (?,?,?,?,?)').bind(host, name, ads, phone, Math.floor(Date.now() / 1000)).run();
        } else if (act === 'remove') {
          await env.DB.prepare('DELETE FROM sites WHERE origin = ?').bind(hostOf(url.searchParams.get('origin') || '')).run();
        }
        return Response.json({ sites: Object.values(await getSites(env, true)) });
      } catch (e) { return Response.json({ error: String(e && e.message || e) }, { status: 500 }); }
    }
    if (url.pathname === '/ads') {
      if (!env.REPORT_KEY || url.searchParams.get('key') !== env.REPORT_KEY) return new Response('unauthorized', { status: 401 });
      const act = url.searchParams.get('action') || 'status';
      try {
        const all = Object.values(await getSites(env, true));
        const nm = (url.searchParams.get('site') || '').toLowerCase();
        const st = nm ? all.find(x => x.name === nm) : null;
        if (nm && !st) return Response.json({ error: 'site bulunamadı: ' + nm, sites: all.map(x => x.name) }, { status: 404 });
        const cid = st ? digits(st.ads) : '';
        if ((act === 'test' || act === 'undo') && !cid) return Response.json({ error: 'site=ADI gerekli ve sitenin Ads hesabı tanımlı olmalı', sites: all.map(x => ({ name: x.name, ads: x.ads })) }, { status: 400 });
        if (act === 'test') return Response.json(await adsTest(env, cid));
        if (act === 'sync') return Response.json(await syncPending(env, cid || null));
        if (act === 'undo') return Response.json(await undoAll(env, cid));
        const name = c => (all.find(x => digits(x.ads) === c) || {}).name || null;
        const rows = (cid ? await env.DB.prepare('SELECT cid,ip,ts,state,note FROM ads_ex WHERE cid = ? ORDER BY ts DESC LIMIT 200').bind(cid).all()
                          : await env.DB.prepare('SELECT cid,ip,ts,state,note FROM ads_ex ORDER BY ts DESC LIMIT 200').all()).results;
        const data = { mode: env.ADS_AUTO_EXCLUDE || '0', sites: all.map(x => ({ name: x.name, host: x.origin, ads: x.ads, phone: x.phone })), rows: rows.map(r => ({ site: name(r.cid), ...r })) };
        if (url.searchParams.get('json') === '1') return Response.json(data);
        return new Response(statusHtml(data, url.searchParams.get('key'), nm), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      } catch (e) { return Response.json({ error: String(e && e.message || e) }, { status: 500 }); }
    }
    return new Response('click-guard', { status: 200 });
  },

  async scheduled(_e, env) {
    await env.DB.prepare('DELETE FROM events WHERE ts < ?').bind(Math.floor(Date.now() / 1000) - 30 * DAY).run();
    if (env.ADS_AUTO_EXCLUDE === '1') { try { await syncPending(env, null); } catch (e) {} }
  },
};

// ---- Sıkı mod ----
// STRICT_SITES="ankarada,..." (site adları, virgülle). Reklamdan girip arama/WhatsApp/konum vermeden çıkan ziyaretçi, dokunma ve süreye bakılmaksızın ilk çıkışında engellenir.
const isStrict = (env, site) => (env.STRICT_SITES || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).includes(String(site && site.name || '').toLowerCase());
// Çıkışı (leave) en az STRICT_WAIT_SECONDS+5 sn önce olmuş ve o oturumda sonrasında kayıt olmayan, arama/yazma da yapmamış ziyaretçi "bounce"tur.
function strictBounced(rows, env, now) {
  if (rows.some(r => r.type === 'call' || r.type === 'wa' || r.type === 'geo')) return false;
  const grace = (+env.STRICT_WAIT_SECONDS || 25) + 5;
  return rows.some(r => r.type === 'leave' && r.ts < now - grace && !rows.some(x => x.sid === r.sid && x.ts > r.ts));
}
// Sabit hat IPv4'ü Ads kampanyasından dışlama kuyruğuna alır (mobil operatör ve IPv6 dışlanmaz: Ads IPv6'yı desteklemez, mobil IP çok kişiyle paylaşılır).
async function tryExclude(env, site, rawIp, asn) {
  if (!site.ads || !env.ADS_AUTO_EXCLUDE || env.ADS_AUTO_EXCLUDE === '0' || !isPublicV4(rawIp)) return;
  if ((env.ADS_SKIP_ASN || '16135,15924,20978').split(',').map(x => x.trim()).includes(String(asn))) return;
  await queueExclusion(env, digits(site.ads), rawIp);
  if (env.ADS_AUTO_EXCLUDE === '1') await syncPending(env, digits(site.ads));
}

// Engel kararı: arayan/yazan/konum paylaşan asla engellenmez.
// Aynı cihaz kimliği BLOCK_CLICKS (3) veya aynı IP BLOCK_IP_CLICKS (5) farklı reklam tıklaması yaparsa engellenir.
// Mobil operatör IP'leri (CGNAT) çok kişiyle paylaşıldığı için eşik daha yüksek: BLOCK_MOBILE_IP_CLICKS (5). Sabit hatta BLOCK_IP_CLICKS (2).
function ipLimit(env, asn) {
  const mobile = (env.ADS_SKIP_ASN || '16135,15924,20978').split(',').map(x => x.trim()).includes(String(asn));
  return mobile ? (+env.BLOCK_MOBILE_IP_CLICKS || 5) : (+env.BLOCK_IP_CLICKS || 2);
}
function decideBlock(rows, ipk, vid, env, asn) {
  if (!rows.length) return false;
  if (rows.some(r => r.type === 'call' || r.type === 'wa' || r.type === 'geo')) return false;
  const byVid = new Set(rows.filter(r => vid && r.vid === vid).map(r => r.gclid)).size;
  const byIp = new Set(rows.filter(r => (r.ipk || ipKey(r.ip)) === ipk).map(r => r.gclid)).size;
  return byVid >= (+env.BLOCK_CLICKS || 3) || byIp >= ipLimit(env, asn);
}

function ipRuleHit(rows, ipk, env, asn) {
  if (rows.some(r => r.type === 'call' || r.type === 'wa' || r.type === 'geo')) return false;
  return new Set(rows.filter(r => (r.ipk || ipKey(r.ip)) === ipk).map(r => r.gclid)).size >= ipLimit(env, asn);
}

function analyze(rows, env) {
  const maxClicks = +env.MAX_ADS_CLICKS_PER_IP_24H || 2, minEng = +env.MIN_ENGAGED_SECONDS || 3;
  const byIp = {};
  // arayan/yazan her cihaz kimliği korumalıdır; başka ağdan gelse bile engellenmez
  const protectedVids = new Set(rows.filter(r => (r.type === 'call' || r.type === 'wa' || r.type === 'geo') && r.vid).map(r => (r.site || '') + '|' + r.vid));
  for (const r of rows) {
    if (!r.ip) continue;
    const key = (r.site || '') + '|' + (r.ipk || ipKey(r.ip));
    const g = (byIp[key] ||= { site: r.site || '', ip: r.ipk || ipKey(r.ip), country: r.country, city: r.city, region: r.region, device: r.device, browser: r.browser, org: r.org, asn: r.asn, ua: r.ua, first: r.ts, last: r.ts, gclids: [], sids: {}, vids: new Set(), views: [] });
    g.last = r.ts;
    const s = (g.sids[r.sid] ||= { ts: r.ts, gclid: r.gclid, maxDur: 0, inter: 0, action: 0 });
    s.maxDur = Math.max(s.maxDur, r.dur || 0);
    if (r.inter) s.inter = 1;
    if (r.type === 'call' || r.type === 'wa' || r.type === 'geo') s.action = 1;
    if (r.type === 'geo' && r.glat != null) { g.gps = { lat: r.glat, lon: r.glon, acc: r.gacc }; }
    if (r.lat != null) { g.lat = r.lat; g.lon = r.lon; g.postal = r.postal; }
    if (r.type === 'view') g.views.push(r.ts);
    if (r.vid) g.vids.add(r.vid);
  }
  const list = [];
  for (const g of Object.values(byIp)) {
    const sess = Object.values(g.sids);
    const gcl = new Set(sess.map(s => s.gclid));
    // aynı gclid = aynı tıklama (sayfa yenileme); farklı gclid = ayrı reklam tıklaması
    let clicks24 = 0;
    const sorted = sess.slice().sort((a, b) => a.ts - b.ts);
    for (let i = 0; i < sorted.length; i++) {
      const w = new Set(sorted.filter(x => x.ts >= sorted[i].ts && x.ts < sorted[i].ts + DAY).map(x => x.gclid));
      clicks24 = Math.max(clicks24, w.size);
    }
    const reasons = []; let score = 0;
    if (clicks24 >= maxClicks) { reasons.push(`24 saatte ${clicks24} reklam tıklaması`); score += 3; }
    const noAction = sess.every(s => !s.action);
    const bounced = sess.filter(s => !s.inter && s.maxDur < minEng).length;
    if (sess.length >= 2 && bounced === sess.length) { reasons.push('tüm ziyaretler etkileşimsiz ve çok kısa'); score += 2; }
    if (g.vids.size > 1 && sess.length >= 2) { reasons.push(`${g.vids.size} farklı cihaz kimliği aynı IP'den`); score += 1; }
    if (g.org && HOSTING.test(g.org)) { reasons.push(`veri merkezi/hosting ağı (${g.org})`); score += 3; }
    if (g.country && g.country !== 'TR') { reasons.push(`Türkiye dışı (${g.country})`); score += 1; }
    if (/bot|crawl|spider|headless/i.test(g.ua || '')) { reasons.push('bot benzeri tarayıcı'); score += 3; }
    const isProtected = !noAction || [...g.vids].some(v => protectedVids.has(g.site + '|' + v));
    if (isProtected) { score = 0; reasons.length = 0; reasons.push('arayan/yazan müşteri: korumalı'); }
    list.push({ site: g.site, ip: g.ip, score, reasons, clicks24, sessions: sess.length, calledOrWrote: isProtected, gps: g.gps || null, lat: g.lat ?? null, lon: g.lon ?? null, postal: g.postal || null, noAction: sess.filter(x => !x.action).length, country: g.country, city: g.city, region: g.region, device: g.device, browser: g.browser, org: g.org, last: new Date(g.last * 1000).toISOString() });
  }
  list.sort((a, b) => b.score - a.score || b.sessions - a.sessions);
  const totalSessions = new Set(rows.map(r => r.sid)).size;
  const actions = new Set(rows.filter(r => r.type === 'call' || r.type === 'wa').map(r => r.sid)).size;
  const recent = list.slice().sort((a, b) => (a.last < b.last ? 1 : -1)).slice(0, 100);
  return { totalSessions, actions, suspicious: list.filter(x => x.score >= 3), others: list.filter(x => x.score < 3).length, recent };
}

const mapLink = (lat, lon, label) => (lat == null ? '' : `<a href="https://maps.google.com/?q=${lat},${lon}" target=_blank rel=noopener>${esc(label)}</a>`);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function html(o, days, only, names, key) {
  const fmtIso = iso => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const rows = o.suspicious.map(x => `<tr><td>${esc(x.site)}</td><td><code>${esc(x.ip)}</code></td><td>${x.score}</td><td>${esc(x.reasons.join('; '))}</td><td>${x.clicks24}</td><td>${x.sessions}</td><td>${x.calledOrWrote ? 'evet' : 'hayır'}</td><td>${esc([x.city, x.region, x.country].filter(Boolean).join(', '))}</td><td>${esc(x.org)}</td><td>${esc([x.device, x.browser].filter(Boolean).join(' · '))}</td><td>${esc(fmtIso(x.last))}</td></tr>`).join('');
  const recentRows = (o.recent || []).map(x => `<tr><td>${esc(x.site)}</td><td><code>${esc(x.ip)}</code></td><td>${x.calledOrWrote ? 'müşteri (aradı/yazdı/konum verdi)' : 'aramadı'}</td><td>${esc([x.city, x.region].filter(Boolean).join(', '))} ${esc(x.postal || '')} ${mapLink(x.lat, x.lon, 'harita')}</td><td>${x.gps ? mapLink(x.gps.lat, x.gps.lon, 'tam konum ±' + (x.gps.acc ?? '?') + ' m') : '-'}</td><td>${esc(x.org)}</td><td>${esc([x.device, x.browser].filter(Boolean).join(' · '))}</td><td>${x.clicks24}</td><td>${esc(fmtIso(x.last))}</td></tr>`).join('');
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Tıklama koruması</title>
<style>body{font:15px system-ui;margin:24px;max-width:1100px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#f5f5f5}.k{display:flex;gap:16px;margin:16px 0}.k div{background:#f5f5f5;padding:12px 16px;border-radius:8px}</style>
<h1>Tıklama koruması (son ${days} gün${only ? ' · ' + esc(only) : ''})</h1>
<p>Site: ${['', ...(names || [])].map(n => `<a href="?key=${encodeURIComponent(key || '')}&days=${days}${n ? '&site=' + encodeURIComponent(n) : ''}">${n ? esc(n) : 'hepsi'}</a>`).join(' · ')}</p>
<div class=k><div><b>${o.totalSessions}</b><br>reklam ziyareti</div><div><b>${o.actions}</b><br>arama/WhatsApp</div><div><b>${o.suspicious.length}</b><br>şüpheli IP</div></div>
<p><a href="/ads?key=${encodeURIComponent(key || '')}&action=status">Ads'ten dışlanan IP'ler ve durum</a></p>
<p>Bu liste şüpheli IP'leri gösterir. Sabit hat IP'leri tekrar tıklayınca Ads'ten otomatik dışlanır (dışlananları yukarıdaki bağlantıdan görürsün); mobil operatör IP'leri sadece sitede engellenir. Puan ≥3 olanlar listelenir; Arayan/yazan müşteriler hiçbir zaman listelenmez. IP konumu yaklaşıktır (mobil hatlarda yanlış çıkabilir). Tam konum yalnızca ziyaretçi tarayıcıda izin verirse görünür.</p>
<h2>Şüpheli IP'ler</h2>
<table><tr><th>Site<th>IP<th>Puan<th>Neden<th>24s tıklama<th>Ziyaret<th>Aradı/yazdı<th>Konum (yaklaşık)<th>Operatör<th>Cihaz<th>Son görülme</tr>${rows || '<tr><td colspan=11>Şüpheli IP yok.</td></tr>'}</table>
<h2>Son ziyaretler (tüm reklam ziyaretçileri)</h2>
<table><tr><th>Site<th>IP<th>Durum<th>Yaklaşık konum (IP)<th>Doğrulanmış konum (GPS)<th>Operatör<th>Cihaz<th>Tıklama<th>Son görülme</tr>${recentRows || '<tr><td colspan=9>Henüz kayıt yok.</td></tr>'}</table>`;
}

// Okunabilir "Ads IP engelleme durumu" sayfası (ham JSON için &json=1).
function statusHtml(d, key, only) {
  const k = encodeURIComponent(key || '');
  const fmtAds = a => { const s = String(a || '').replace(/\D/g, ''); return s.length === 10 ? s.slice(0, 3) + '-' + s.slice(3, 6) + '-' + s.slice(6) : (s || '—'); };
  const fmtTime = t => new Date(t * 1000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const stateTxt = { done: '✅ Dışlandı', pending: '⏳ Sırada', error: '⚠️ Hata', removed: '↩️ Geri alındı', full: '🚫 Ads sınırı doldu' };
  const modeTxt = d.mode === '1' ? '🟢 Açık: tekrar tıklayan IP\'ler Ads\'ten otomatik dışlanıyor' : d.mode === 'dry' ? '🟡 Deneme: sadece listeye yazılıyor, Ads\'e dokunulmuyor' : '⚪ Kapalı';
  const cnt = n => d.rows.filter(r => r.site === n && r.state === 'done').length;
  const siteRows = d.sites.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.host)}</td><td>${s.ads ? esc(fmtAds(s.ads)) : '<i>bağlı değil</i>'}</td><td>${esc(s.phone || '—')}</td><td>${s.ads ? cnt(s.name) : '—'}</td><td><a href="/report?key=${k}&site=${encodeURIComponent(s.name)}">Rapor</a>${s.ads ? ` · <a href="/ads?key=${k}&action=undo&site=${encodeURIComponent(s.name)}" onclick="return confirm('${esc(s.name)} için dışlanan tüm IP\\'ler Ads\\'ten kaldırılacak. Emin misin?')">Hepsini geri al</a>` : ''}</td></tr>`).join('');
  const ipRows = d.rows.map(r => `<tr><td>${esc(r.site || '—')}</td><td><code>${esc(r.ip)}</code></td><td>${esc(fmtTime(r.ts))}</td><td>${stateTxt[r.state] || esc(r.state)}</td><td>${esc(r.note || '')}</td></tr>`).join('');
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Ads IP engelleme</title>
<style>body{font:15px system-ui;margin:24px;max-width:1000px;line-height:1.5}table{border-collapse:collapse;width:100%;margin:8px 0 24px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#f5f5f5}.b{background:#f5f5f5;padding:12px 16px;border-radius:8px;margin:12px 0}.m{color:#555}</style>
<h1>Ads IP engelleme durumu${only ? ' · ' + esc(only) : ''}</h1>
<div class=b><b>Otomatik dışlama:</b> ${modeTxt}<br><b>Toplam dışlanan IP:</b> ${d.rows.filter(r => r.state === 'done').length}</div>
<h2>Siteler ve Ads hesapları</h2>
<table><tr><th>Ad<th>Site<th>Ads hesabı<th>Telefon<th>Dışlanan IP<th>İşlem</tr>${siteRows || '<tr><td colspan=6>Kayıtlı site yok.</td></tr>'}</table>
<h2>Dışlanan IP'ler</h2>
<table><tr><th>Site<th>IP<th>Zaman<th>Durum<th>Not</tr>${ipRows || '<tr><td colspan=5>Henüz Ads\'ten dışlanan IP yok. Aynı sabit hat IP\'sinden 2 reklam tıklaması gelince burada görünür.</td></tr>'}</table>
<p class=m><b>Nasıl çalışır:</b> Aynı IP'den 24 saat içinde 2 reklam tıklaması gelirse, o IP site tarafında engellenir ve Ads kampanyasından dışlanır. İlk tıklama her zaman ücretlenir. Mobil operatör IP'leri (Turkcell, Vodafone, Avea) çok kişi paylaştığı için Ads'e gönderilmez; sadece sitede engellenir. Arayan veya WhatsApp'tan yazan kişi hiçbir zaman engellenmez.</p>
<p class=m><a href="/ads?key=${k}&action=status&json=1${only ? '&site=' + encodeURIComponent(only) : ''}">Ham veri (JSON)</a></p>`;
}

// ===================== Google Ads IP dışlama =====================
// ADS_AUTO_EXCLUDE: '0'/yok = kapalı, 'dry' = yalnızca listeye yaz (Ads'e dokunma), '1' = Ads kampanyalarına IP dışlaması ekle.
// Gerekli gizli değişkenler: GOOGLE_SA_KEY (servis hesabı JSON), ADS_LOGIN_CUSTOMER_ID (yönetici hesabı). Müşteri Ads hesapları `sites` tablosundadır. İsteğe bağlı: ADS_DEV_TOKEN, ADS_API_VERSION.
const MAX_EXCL = 450; // kampanya başına Ads sınırı 500

function isPublicV4(ip) {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip || '');
  if (!m) return false;
  const [a, b] = [+m[1], +m[2]];
  if ([a, b, +m[3], +m[4]].some(x => x > 255)) return false;
  return !(a === 10 || a === 127 || a === 0 || a >= 224 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127));
}

async function queueExclusion(env, cid, ip) {
  await env.DB.prepare("INSERT OR IGNORE INTO ads_ex (cid, ip, ts, state) VALUES (?, ?, ?, 'pending')").bind(cid, ip, Math.floor(Date.now() / 1000)).run();
}

const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let tokenCache = { t: null, exp: 0 };
async function adsToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache.t && tokenCache.exp - 60 > now) return tokenCache.t;
  const key = JSON.parse(env.GOOGLE_SA_KEY);
  const enc = o => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ alg: 'RS256', typ: 'JWT' });
  const claim = enc({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/adwords', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const pem = key.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(head + '.' + claim));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + claim + '.' + b64u(sig) });
  const j = await r.json();
  if (!j.access_token) throw new Error('token: ' + JSON.stringify(j).slice(0, 200));
  tokenCache = { t: j.access_token, exp: now + (j.expires_in || 3600) };
  return j.access_token;
}

async function adsCall(env, cid, path, body) {
  const h = { 'authorization': 'Bearer ' + await adsToken(env), 'content-type': 'application/json' };
  if (env.ADS_LOGIN_CUSTOMER_ID) h['login-customer-id'] = String(env.ADS_LOGIN_CUSTOMER_ID).replace(/\D/g, '');
  if (env.ADS_DEV_TOKEN) h['developer-token'] = env.ADS_DEV_TOKEN;
  const r = await fetch(`https://googleads.googleapis.com/${env.ADS_API_VERSION || 'v24'}/customers/${cid}/${path}`, { method: 'POST', headers: h, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`ads ${r.status}: ` + JSON.stringify(j).slice(0, 400));
  return j;
}

// PMax kampanyaları IP dışlamayı desteklemez; açık diğer kampanyalara eklenir.
async function adsCampaigns(env, cid) {
  const j = await adsCall(env, cid, 'googleAds:search', { query: "SELECT campaign.id, campaign.name, campaign.advertising_channel_type FROM campaign WHERE campaign.status = 'ENABLED'" });
  return (j.results || []).map(r => r.campaign).filter(c => c.advertisingChannelType !== 'PERFORMANCE_MAX');
}

function ipOps(cid, camps, ip, neg) {
  return camps.map(c => ({ create: Object.assign({ campaign: `customers/${cid}/campaigns/${c.id}`, ipBlock: { ipAddress: ip } }, neg ? { negative: true } : {}) }));
}

async function mutateIp(env, cid, camps, ip, validateOnly) {
  for (const neg of [true, false]) {
    try { return await adsCall(env, cid, 'campaignCriteria:mutate', { operations: ipOps(cid, camps, ip, neg), partialFailure: true, validateOnly: !!validateOnly }); }
    catch (e) { if (!neg || !/negative|NEGATIVE/i.test(String(e.message))) throw e; }
  }
}

async function adsTest(env, cid) {
  const camps = await adsCampaigns(env, cid);
  // 192.0.2.1 belge amaçlı adrestir; validateOnly=true ile hiçbir şey kaydedilmez
  let validate = 'kampanya yok';
  if (camps.length) { const r = await mutateIp(env, cid, camps, '192.0.2.1', true); validate = r && r.partialFailureError ? r.partialFailureError.message : 'ok'; }
  return { campaigns: camps.map(c => ({ id: c.id, name: c.name, type: c.advertisingChannelType })), validate };
}

// cid verilmezse bekleyen satırı olan tüm Ads hesapları için çalışır.
async function syncPending(env, cid) {
  if (cid) return syncCid(env, cid);
  const out = {};
  for (const r of (await env.DB.prepare("SELECT DISTINCT cid FROM ads_ex WHERE state = 'pending'").all()).results) {
    try { out[r.cid] = await syncCid(env, r.cid); } catch (e) { out[r.cid] = { error: String(e.message).slice(0, 200) }; }
  }
  return out;
}

async function syncCid(env, cid) {
  const rows = (await env.DB.prepare("SELECT ip FROM ads_ex WHERE cid = ? AND state = 'pending' ORDER BY ts LIMIT 20").bind(cid).all()).results;
  if (!rows.length) return { done: 0 };
  const total = (await env.DB.prepare("SELECT COUNT(*) n FROM ads_ex WHERE cid = ? AND state = 'done'").bind(cid).first()).n;
  if (total >= MAX_EXCL) { await env.DB.prepare("UPDATE ads_ex SET state='full', note='500 sınırına yaklaşıldı' WHERE cid = ? AND state='pending'").bind(cid).run(); return { full: true }; }
  const camps = await adsCampaigns(env, cid);
  if (!camps.length) return { done: 0, note: 'dışlama yapılabilecek açık kampanya yok' };
  let done = 0;
  for (const { ip } of rows.slice(0, MAX_EXCL - total)) {
    try {
      const r = await mutateIp(env, cid, camps, ip, false);
      const res = ((r && r.results) || []).map(x => x.resourceName).filter(Boolean);
      const err = r && r.partialFailureError ? r.partialFailureError.message : '';
      await env.DB.prepare('UPDATE ads_ex SET state = ?, res = ?, note = ? WHERE cid = ? AND ip = ?').bind(res.length ? 'done' : 'error', JSON.stringify(res), err.slice(0, 200), cid, ip).run();
      if (res.length) done++;
    } catch (e) { await env.DB.prepare("UPDATE ads_ex SET state='error', note=? WHERE cid = ? AND ip = ?").bind(String(e.message).slice(0, 200), cid, ip).run(); }
  }
  return { done };
}

// Geri alma: eklenen tüm IP dışlamalarını Ads'ten kaldırır.
async function undoAll(env, cid) {
  const rows = (await env.DB.prepare("SELECT ip, res FROM ads_ex WHERE cid = ? AND state = 'done'").bind(cid).all()).results;
  let removed = 0;
  for (let i = 0; i < rows.length; i += 20) {
    const part = rows.slice(i, i + 20);
    const names = part.flatMap(r => JSON.parse(r.res || '[]'));
    if (!names.length) continue;
    await adsCall(env, cid, 'campaignCriteria:mutate', { operations: names.map(n => ({ remove: n })), partialFailure: true });
    await env.DB.prepare("UPDATE ads_ex SET state='removed' WHERE cid = ? AND ip IN (" + part.map(() => '?').join(',') + ')').bind(cid, ...part.map(r => r.ip)).run();
    removed += names.length;
  }
  return { removed };
}
