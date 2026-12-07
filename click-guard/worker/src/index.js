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

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim());
    const cors = allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type' } });

    if (url.pathname === '/e' && req.method === 'POST') {
      if (!allowed.includes(origin)) return new Response('forbidden', { status: 403 });
      let d; try { d = JSON.parse(await req.text()); } catch { return new Response('bad', { status: 400, headers: cors }); }
      if (!d || !d.gclid || !['view', 'interact', 'call', 'wa', 'leave', 'geo'].includes(d.type)) return new Response('bad', { status: 400, headers: cors });
      const s = (v, n) => (v == null ? null : String(v).slice(0, n));
      const i = v => (v != null && Number.isFinite(+v) ? Math.round(+v) : null);
      const num = v => (v != null && v !== '' && Number.isFinite(+v) ? +v : null);
      const cf = req.cf || {};
      const ua = req.headers.get('User-Agent') || '';
      const dv = parseUA(ua);
      await env.DB.prepare('INSERT INTO events (ts,type,sid,vid,gclid,ip,country,asn,org,ua,path,ref,dur,inter,sw,sh,lang,tz,city,region,device,browser,lat,lon,postal,glat,glon,gacc,ipk) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(Math.floor(Date.now() / 1000), d.type, s(d.sid, 40), s(d.vid, 60), s(d.gclid, 200),
          req.headers.get('CF-Connecting-IP'), cf.country || null, cf.asn || null, s(cf.asOrganization, 100),
          s(ua, 250), s(d.path, 120), s(d.ref, 200), i(d.dur), i(d.inter), i(d.sw), i(d.sh), s(d.lang, 20), s(d.tz, 40), s(cf.city, 60), s(cf.region, 60), dv.device, dv.browser,
          num(cf.latitude), num(cf.longitude), s(cf.postalCode, 12), num(d.glat), num(d.glon), i(d.gacc), ipKey(req.headers.get('CF-Connecting-IP')))
        .run();
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/b' && req.method === 'GET') {
      if (!allowed.includes(origin)) return new Response('forbidden', { status: 403 });
      const hdr = { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' };
      const off = new Response('{"blocked":false}', { headers: hdr });
      if (env.BLOCK_ENABLED !== '1') return off;
      if (/Googlebot|AdsBot|Mediapartners|Google-|bingbot/i.test(req.headers.get('User-Agent') || '')) return off;
      const ipk = ipKey(req.headers.get('CF-Connecting-IP'));
      const vid = (url.searchParams.get('vid') || '').slice(0, 60);
      const since = Math.floor(Date.now() / 1000) - DAY;
      const rows = (await env.DB.prepare("SELECT type,gclid,vid,ip,ipk FROM events WHERE ts > ? AND (ipk = ? OR (vid = ? AND vid != ''))").bind(since, ipk, vid).all()).results;
      return new Response(JSON.stringify({ blocked: decideBlock(rows, ipk, vid, env) }), { headers: hdr });
    }

    if (url.pathname === '/report' || url.pathname === '/report.json') {
      if (!env.REPORT_KEY || url.searchParams.get('key') !== env.REPORT_KEY) return new Response('unauthorized', { status: 401 });
      const days = Math.min(30, Math.max(1, +url.searchParams.get('days') || 7));
      const rows = (await env.DB.prepare('SELECT * FROM events WHERE ts > ? ORDER BY ts').bind(Math.floor(Date.now() / 1000) - days * DAY).all()).results;
      const out = analyze(rows, env);
      if (url.pathname === '/report.json') return Response.json(out);
      return new Response(html(out, days), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    return new Response('click-guard', { status: 200 });
  },

  async scheduled(_e, env) {
    await env.DB.prepare('DELETE FROM events WHERE ts < ?').bind(Math.floor(Date.now() / 1000) - 30 * DAY).run();
  },
};

// Engel kararı: arayan/yazan/konum paylaşan asla engellenmez.
// Aynı cihaz kimliği BLOCK_CLICKS (3) veya aynı IP BLOCK_IP_CLICKS (5) farklı reklam tıklaması yaparsa engellenir.
function decideBlock(rows, ipk, vid, env) {
  if (!rows.length) return false;
  if (rows.some(r => r.type === 'call' || r.type === 'wa' || r.type === 'geo')) return false;
  const byVid = new Set(rows.filter(r => vid && r.vid === vid).map(r => r.gclid)).size;
  const byIp = new Set(rows.filter(r => (r.ipk || ipKey(r.ip)) === ipk).map(r => r.gclid)).size;
  return byVid >= (+env.BLOCK_CLICKS || 3) || byIp >= (+env.BLOCK_IP_CLICKS || 5);
}

function analyze(rows, env) {
  const maxClicks = +env.MAX_ADS_CLICKS_PER_IP_24H || 2, minEng = +env.MIN_ENGAGED_SECONDS || 3;
  const byIp = {};
  // arayan/yazan her cihaz kimliği korumalıdır; başka ağdan gelse bile engellenmez
  const protectedVids = new Set(rows.filter(r => (r.type === 'call' || r.type === 'wa' || r.type === 'geo') && r.vid).map(r => r.vid));
  for (const r of rows) {
    if (!r.ip) continue;
    const key = r.ipk || ipKey(r.ip);
    const g = (byIp[key] ||= { ip: key, country: r.country, city: r.city, region: r.region, device: r.device, browser: r.browser, org: r.org, asn: r.asn, ua: r.ua, first: r.ts, last: r.ts, gclids: [], sids: {}, vids: new Set(), views: [] });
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
    const isProtected = !noAction || [...g.vids].some(v => protectedVids.has(v));
    if (isProtected) { score = 0; reasons.length = 0; reasons.push('arayan/yazan müşteri: korumalı'); }
    list.push({ ip: g.ip, score, reasons, clicks24, sessions: sess.length, calledOrWrote: isProtected, gps: g.gps || null, lat: g.lat ?? null, lon: g.lon ?? null, postal: g.postal || null, noAction: sess.filter(x => !x.action).length, country: g.country, city: g.city, region: g.region, device: g.device, browser: g.browser, org: g.org, last: new Date(g.last * 1000).toISOString() });
  }
  list.sort((a, b) => b.score - a.score || b.sessions - a.sessions);
  const totalSessions = new Set(rows.map(r => r.sid)).size;
  const actions = new Set(rows.filter(r => r.type === 'call' || r.type === 'wa').map(r => r.sid)).size;
  const recent = list.slice().sort((a, b) => (a.last < b.last ? 1 : -1)).slice(0, 100);
  return { totalSessions, actions, suspicious: list.filter(x => x.score >= 3), others: list.filter(x => x.score < 3).length, recent };
}

const mapLink = (lat, lon, label) => (lat == null ? '' : `<a href="https://maps.google.com/?q=${lat},${lon}" target=_blank rel=noopener>${esc(label)}</a>`);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function html(o, days) {
  const rows = o.suspicious.map(x => `<tr><td><code>${esc(x.ip)}</code></td><td>${x.score}</td><td>${esc(x.reasons.join('; '))}</td><td>${x.clicks24}</td><td>${x.sessions}</td><td>${x.calledOrWrote ? 'evet' : 'hayır'}</td><td>${esc([x.city, x.region, x.country].filter(Boolean).join(', '))}</td><td>${esc(x.org)}</td><td>${esc([x.device, x.browser].filter(Boolean).join(' · '))}</td><td>${esc(x.last.replace('T', ' ').slice(0, 16))}</td></tr>`).join('');
  const recentRows = (o.recent || []).map(x => `<tr><td><code>${esc(x.ip)}</code></td><td>${x.calledOrWrote ? 'müşteri (aradı/yazdı/konum verdi)' : 'aramadı'}</td><td>${esc([x.city, x.region].filter(Boolean).join(', '))} ${esc(x.postal || '')} ${mapLink(x.lat, x.lon, 'harita')}</td><td>${x.gps ? mapLink(x.gps.lat, x.gps.lon, 'tam konum ±' + (x.gps.acc ?? '?') + ' m') : '-'}</td><td>${esc(x.org)}</td><td>${esc([x.device, x.browser].filter(Boolean).join(' · '))}</td><td>${x.clicks24}</td><td>${esc(x.last.replace('T', ' ').slice(0, 16))}</td></tr>`).join('');
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Tıklama koruması</title>
<style>body{font:15px system-ui;margin:24px;max-width:1100px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#f5f5f5}.k{display:flex;gap:16px;margin:16px 0}.k div{background:#f5f5f5;padding:12px 16px;border-radius:8px}</style>
<h1>Tıklama koruması (son ${days} gün)</h1>
<div class=k><div><b>${o.totalSessions}</b><br>reklam ziyareti</div><div><b>${o.actions}</b><br>arama/WhatsApp</div><div><b>${o.suspicious.length}</b><br>şüpheli IP</div></div>
<p>Bu liste yalnızca öneridir. Google Ads'te IP engellemeyi sen elle yaparsın (Kampanya → Ayarlar → IP hariç tutmaları). Puan ≥3 olanlar listelenir; Arayan/yazan müşteriler hiçbir zaman listelenmez. IP konumu yaklaşıktır (mobil hatlarda yanlış çıkabilir). Tam konum yalnızca ziyaretçi tarayıcıda izin verirse görünür.</p>
<h2>Şüpheli IP'ler</h2>
<table><tr><th>IP<th>Puan<th>Neden<th>24s tıklama<th>Ziyaret<th>Aradı/yazdı<th>Konum (yaklaşık)<th>Operatör<th>Cihaz<th>Son görülme</tr>${rows || '<tr><td colspan=10>Şüpheli IP yok.</td></tr>'}</table>
<h2>Son ziyaretler (tüm reklam ziyaretçileri)</h2>
<table><tr><th>IP<th>Durum<th>Yaklaşık konum (IP)<th>Doğrulanmış konum (GPS)<th>Operatör<th>Cihaz<th>Tıklama<th>Son görülme</tr>${recentRows || '<tr><td colspan=8>Henüz kayıt yok.</td></tr>'}</table>`;
}
