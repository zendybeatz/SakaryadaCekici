/* Tıklama koruması.
   - Yalnızca Google Ads'ten (gclid ile) gelen ziyaretleri kaydeder.
   - Engelli ziyaretçiye koruma ekranı gösterir (sunucuda BLOCK_ENABLED=1 ise).
   <meta name="guard-endpoint"> yoksa hiçbir şey yapmaz. */
(function () {
  'use strict';
  var meta = document.querySelector('meta[name="guard-endpoint"]');
  var ENDPOINT = meta && meta.content;
  if (!ENDPOINT) return;
  var ORIGIN = ENDPOINT.replace(/\/e$/, '');

  function store(k, v) { try { if (v !== undefined) sessionStorage.setItem(k, v); return sessionStorage.getItem(k); } catch (e) { return v || null; } }
  var q = new URLSearchParams(location.search);
  /* gclid; iOS gizlilik tıklamalarında gbraid/wbraid gelir */
  var gclid = store('g_gclid', q.get('gclid') || q.get('gbraid') || q.get('wbraid') || undefined);

  var vid = null;
  try { vid = localStorage.getItem('g_vid'); if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('g_vid', vid); } } catch (e) {}

  /* ---- Koruma ekranı ---- */
  function showBlock() {
    if (document.getElementById('guard-block')) return;
    var d = document.createElement('div');
    d.id = 'guard-block';
    d.setAttribute('style', 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;background:#16181C;color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font:17px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;overflow:auto');
    d.innerHTML = '<div style="max-width:440px">' +
      '<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#E5381C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/></svg>' +
      '<h1 style="margin:16px 0 8px;font-size:26px;line-height:1.2">Bu site AG tarafından korunmaktadır</h1>' +
      '<p style="margin:0 0 16px;color:#cfd2d6">Bu bağlantıdan alışılmadık tıklama davranışı algılandı ve erişim geçici olarak kısıtlandı.</p>' +
      '<p style="margin:0 0 12px;color:#9aa0a8;font-size:15px">Gerçekten çekiciye ihtiyacınız varsa ve yanlışlıkla engellendiyseniz bizi arayın:</p>' +
      '<a data-guard-skip href="tel:+905368170589" style="display:inline-block;background:#E5381C;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px;font-size:20px">0536 817 05 89</a>' +
      '<p style="margin:24px 0 0;color:#6f757d;font-size:13px">AG · Ataç Group</p></div>';
    document.documentElement.appendChild(d);
    document.documentElement.style.overflow = 'hidden';
  }
  try {
    fetch(ORIGIN + '/b?vid=' + encodeURIComponent(vid || ''), { mode: 'cors', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.blocked) showBlock(); })
      .catch(function () {});
  } catch (e) {}

  /* ---- Kayıt (yalnızca reklam ziyaretleri) ---- */
  if (!gclid) return;
  var sid = store('g_sid') || store('g_sid', (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)));
  var t0 = Date.now(), interacted = false, left = false;

  function send(type, extra) {
    var d = { type: type, sid: sid, vid: vid, gclid: gclid, path: location.pathname,
      ref: document.referrer ? document.referrer.slice(0, 200) : '', dur: Math.round((Date.now() - t0) / 1000),
      inter: interacted ? 1 : 0, sw: screen.width, sh: screen.height, lang: navigator.language, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || '') };
    if (extra) for (var k in extra) d[k] = extra[k];
    var body = JSON.stringify(d);
    try { if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' }))) return; } catch (e) {}
    try { fetch(ENDPOINT, { method: 'POST', body: body, keepalive: true, mode: 'cors' }); } catch (e) {}
  }

  send('view');

  function mark() { if (interacted) return; interacted = true; send('interact'); }
  ['scroll', 'mousemove', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, mark, { once: true, passive: true }); });

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a'); if (!a || a.hasAttribute('data-guard-skip')) return;
    var h = a.getAttribute('href') || '';
    if (h.indexOf('tel:') === 0) send('call');
    else if (h.indexOf('wa.me') > -1 || h.indexOf('whatsapp') > -1) send('wa');
  }, true);

  /* Ziyaretçi konum izni verirse (WhatsApp düğmesi) tam konum kaydedilir */
  window.addEventListener('guard-geo', function (e) {
    var g = e.detail || {};
    if (typeof g.lat !== 'number' || typeof g.lon !== 'number') return;
    send('geo', { glat: Math.round(g.lat * 1e5) / 1e5, glon: Math.round(g.lon * 1e5) / 1e5, gacc: Math.round(g.acc || 0) });
  });

  function leave() { if (left) return; left = true; send('leave'); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leave(); });
  window.addEventListener('pagehide', leave);
})();
