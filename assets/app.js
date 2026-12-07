(function () {
  'use strict';

  /* Hero slider */
  var root = document.querySelector('[data-slider]');
  if (root) {
    var slides = root.querySelector('.slides');
    var count = slides.children.length;
    var dots = root.querySelectorAll('.dots button');
    var cur = 0, timer = null;
    function show(i) {
      cur = (i + count) % count;
      slides.style.transform = 'translateX(-' + cur * 100 + '%)';
      for (var k = 0; k < dots.length; k++) dots[k].classList.toggle('on', k === cur);
    }
    function auto() {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      stop(); timer = setInterval(function () { show(cur + 1); }, 7000);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    root.querySelector('.prev').addEventListener('click', function () { show(cur - 1); auto(); });
    root.querySelector('.next').addEventListener('click', function () { show(cur + 1); auto(); });
    for (var d = 0; d < dots.length; d++) (function (n) {
      dots[n].addEventListener('click', function () { show(n); auto(); });
    })(d);
    root.addEventListener('mouseenter', stop);
    root.addEventListener('mouseleave', auto);
    var sx = null;
    root.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; stop(); }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (sx !== null) {
        var dx = e.changedTouches[0].clientX - sx;
        if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
      }
      sx = null; auto();
    });
    show(0); auto();
  }

  /* WhatsApp: konum paylaşımına izin verilirse mesaja harita bağlantısı eklenir */
  var NUMBER = '905368170589';
  function waUrl(msg, loc) {
    var text = msg + (loc ? '\nKonumum: https://maps.google.com/?q=' + loc.latitude + ',' + loc.longitude : '');
    return 'https://wa.me/' + NUMBER + '?text=' + encodeURIComponent(text);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-wa]') : null;
    if (!a) return;
    e.preventDefault();
    var msg = a.getAttribute('data-msg') || 'Merhaba, çekici lazım.';
    var done = false;
    function go(loc) { if (done) return; done = true; window.location.href = waUrl(msg, loc); }
    if (!navigator.geolocation) { go(null); return; }
    var guard = setTimeout(function () { go(null); }, 9000);
    navigator.geolocation.getCurrentPosition(
      function (p) { clearTimeout(guard); try { window.dispatchEvent(new CustomEvent('guard-geo', { detail: { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy } })); } catch (e) {} go(p.coords); },
      function () { clearTimeout(guard); go(null); },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });
})();
