/* Tıklama koruması: yalnızca Google Ads'ten (gclid ile) gelen ziyaretleri kaydeder.
   Uç nokta, sayfadaki <meta name="guard-endpoint"> yoksa kapalıdır (hiçbir şey göndermez). */
(function () {
  'use strict';
  var meta = document.querySelector('meta[name="guard-endpoint"]');
  var ENDPOINT = meta && meta.content;
  if (!ENDPOINT) return;

  function store(k, v) { try { if (v !== undefined) sessionStorage.setItem(k, v); return sessionStorage.getItem(k); } catch (e) { return v || null; } }
  var q = new URLSearchParams(location.search);
  var gclid = store('g_gclid', q.get('gclid') || undefined);
  if (!gclid) return; // reklam dışı ziyaretler kaydedilmez

  var vid = null;
  try { vid = localStorage.getItem('g_vid'); if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('g_vid', vid); } } catch (e) {}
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
    var a = e.target.closest && e.target.closest('a'); if (!a) return;
    var h = a.getAttribute('href') || '';
    if (h.indexOf('tel:') === 0) send('call');
    else if (h.indexOf('wa.me') > -1 || h.indexOf('whatsapp') > -1) send('wa');
  }, true);

  function leave() { if (left) return; left = true; send('leave'); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leave(); });
  window.addEventListener('pagehide', leave);
})();
