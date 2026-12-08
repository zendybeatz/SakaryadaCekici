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
  /* Telefon: sunucudan (sitenin kayıtlı numarası) gelir; yoksa sayfadaki ilk tel: bağlantısı kullanılır. */
  function fmtPhone(p) {
    var m = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(p || '');
    return m ? '0' + m[1] + ' ' + m[2] + ' ' + m[3] + ' ' + m[4] : (p || '');
  }
  function findPhone(p) {
    if (p) return p;
    var a = document.querySelector('a[href^="tel:"]:not([data-guard-skip])');
    return a ? a.getAttribute('href').slice(4).replace(/\s+/g, '') : '';
  }
  function showBlock(phone) {
    if (document.getElementById('guard-block')) return;
    phone = findPhone(phone);
    var callBtn = phone ? '<a data-guard-skip href="tel:' + phone.replace(/[^+\d]/g, '') + '" style="display:block;background:#E5381C;color:#fff;text-decoration:none;font-weight:800;padding:15px 20px;border-radius:14px;font-size:20px">' + fmtPhone(phone).replace(/[<>&"]/g, '') + '</a>' : '';
    var d = document.createElement('div');
    d.id = 'guard-block';
    d.setAttribute('style', 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;background:#F6F5F3;display:flex;align-items:center;justify-content:center;padding:20px;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;overflow:auto;-webkit-font-smoothing:antialiased');
    d.innerHTML = '<div style="width:100%;max-width:420px;background:#fff;border-radius:24px;box-shadow:0 8px 40px rgba(0,0,0,.08);border:1px solid #ECEAE6;padding:36px 28px 28px;text-align:center;color:#1B1B1B">' +
      '<div style="display:inline-flex;align-items:center;gap:10px;margin-bottom:22px"><span style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:#16181C;color:#fff;font-weight:900;font-size:20px;letter-spacing:-1px">AG</span><span style="font-weight:800;font-size:20px;letter-spacing:-.3px">Ataç Group</span></div>' +
      '<h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-.5px"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#E5381C;margin-right:8px;vertical-align:middle"></span>Erişiminiz Kısıtlandı</h1>' +
      '<p style="margin:0 0 14px;color:#4A4A4A">Bu site <b>AG</b> tarafından sahte tıklamalara karşı korunmaktadır. Şüpheli aktivite nedeniyle erişiminiz geçici olarak kısıtlanmıştır.</p>' +
      '<p style="margin:0 0 20px;color:#4A4A4A">Bunun bir hata olduğunu düşünüyorsanız ve çekiciye ihtiyacınız varsa bizi arayın:</p>' +
      callBtn +
      '<button type="button" id="guard-how" style="margin-top:12px;background:#16181C;color:#fff;border:0;border-radius:14px;padding:13px 20px;font:700 16px system-ui,sans-serif;cursor:pointer;width:100%">Nasıl Çalışır?</button>' +
      '<p id="guard-how-t" style="display:none;margin:14px 0 0;color:#6B6B6B;font-size:14px;text-align:left">Reklam tıklamalarında kısa sürede tekrarlayan, arama yapmadan sürekli giriş-çıkış yapan ve bot benzeri davranışlar otomatik olarak algılanır. Arayan veya WhatsApp ile yazan gerçek müşteriler hiçbir zaman engellenmez.</p>' +
      '<p style="margin:22px 0 0;color:#9A9A9A;font-size:13px">AG tarafından korunmaktadır</p></div>';
    var hb = d.querySelector('#guard-how'), ht = d.querySelector('#guard-how-t');
    if (hb) hb.addEventListener('click', function () { ht.style.display = ht.style.display === 'none' ? 'block' : 'none'; });
    document.documentElement.appendChild(d);
    document.documentElement.style.overflow = 'hidden';
  }
  try {
    fetch(ORIGIN + '/b?vid=' + encodeURIComponent(vid || ''), { mode: 'cors', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.blocked) showBlock(j.phone); })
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
