// Boot shell (G-03 B-013/B-014): paints the home, film and show pages from plain HTML and the first API response
// while the 1.1 MB app bundle is still on its way, then hands over to the app.
//
// scripts/export-web.mjs inlines this file (after src/web/seatmap-dom.js) into index.html at build time and fills in
// BUILD (API address and base path). It must stay plain JavaScript with no imports.
//
// Order of events on a phone over 4G:
//   1. index.html arrives; this script starts the page's API request at once and draws the page frame (header,
//      skeleton) in an overlay (#tbz-boot) above the empty app root.
//   2. The API answer arrives: the overlay shows the real content (hero, show times, a working seat map). The
//      answer is kept in window.__tbzBoot so the app does not ask again (src/lib/boot.ts, src/lib/api.ts).
//   3. Only now the app bundle starts downloading (window.__tbzLoad), so it does not compete with the API answer for
//      the phone's bandwidth.
//   4. The app renders the same page underneath (hidden), adopts the seat map (same DOM nodes and selection, see
//      SeatMap.web.tsx) and calls __tbzBoot.done(), which removes the overlay.
// Other routes (search, cinemas, bookings, ticket) load the bundle straight away and draw nothing here.
var BUILD = { api: 'http://localhost:8787', base: '' };

(function () {
  var w = window;
  var d = document;
  var load = function () { if (w.__tbzLoad) w.__tbzLoad(); };
  var B = (w.__tbzBoot = { data: {}, pending: {}, at: {}, selected: [], seatMap: null, showId: null, active: false, after: [], done: function () {} });
  // The app bundle starts once the customer pauses (no tap or key for 0.6 s), or 4 s after it has downloaded at the
  // latest (see the loader in scripts/export-web.mjs).
  var lastInput = 0;
  var mark = function () { lastInput = Date.now(); };
  d.addEventListener('pointerdown', mark, true);
  d.addEventListener('keydown', mark, true);
  w.__tbzWhenIdle = function (run) {
    var since = Date.now();
    (function tick() {
      if (Date.now() - lastInput > 600 || Date.now() - since > 4000) {
        d.removeEventListener('pointerdown', mark, true);
        d.removeEventListener('keydown', mark, true);
        run();
      } else setTimeout(tick, 100);
    })();
  };
  var flush = function () { var a = B.after; B.after = []; for (var i = 0; i < a.length; i++) { try { a[i](); } catch (e) {} } };
  try {
    var cfg = w.TBZ_CONFIG || {};
    var runtimeBase = cfg.apiUrl ? String(cfg.apiUrl).replace(/\/$/, '') : '';
    var apiBase = String(BUILD.api || 'http://localhost:8787').replace(/\/$/, '');
    // Same mapping as src/lib/api.ts apiUrl().
    var apiUrl = function (path) {
      if (!runtimeBase) return apiBase + path;
      var rest = path.replace(/^\/v1(?=\/|$)/, '');
      var q = rest.indexOf('?');
      var pathname = q < 0 ? rest : rest.slice(0, q);
      var query = q < 0 ? '' : rest.slice(q + 1);
      if (runtimeBase.indexOf('?') >= 0) return runtimeBase + pathname + (query ? '&' + query : '');
      return runtimeBase + pathname + (query ? '?' + query : '');
    };

    var base = String(BUILD.base || '').replace(/\/$/, '');
    var path = location.pathname;
    if (base && path.indexOf(base) === 0) path = path.slice(base.length);
    path = path.replace(/\/index\.html$/, '/').replace(/\/+$/, '') || '/';
    var m = /^\/(movie|show)\/([^/]+)$/.exec(path);
    var page = path === '/' ? 'home' : m ? (m[1] === 'movie' ? 'film' : 'show') : null;
    var id = m ? decodeURIComponent(m[2]) : null;
    if (!page || !d.body) { load(); return; }

    var get = function (p) {
      if (B.pending[p]) return B.pending[p];
      var pr = fetch(apiUrl(p)).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (json) { B.data[p] = json; B.at[p] = Date.now(); return json; });
      pr.catch(function () { delete B.pending[p]; });
      B.pending[p] = pr;
      return pr;
    };
    var main = page === 'home' ? '/v1/movies' : page === 'film' ? '/v1/movies/' + id : '/v1/shows/' + id;
    var request = get(main);
    // The bundle waits for the page's data (or 2.5 s at most), so the data gets the bandwidth first.
    var loaded = false;
    var loadOnce = function () { if (!loaded) { loaded = true; load(); } };
    // After the content is on screen: the next frame is painted first, then the bundle starts (it must not run, and
    // remove this overlay, before the customer has seen the content).
    var afterPaint = function (fn) {
      if (w.requestAnimationFrame) w.requestAnimationFrame(function () { setTimeout(fn, 0); });
      else setTimeout(fn, 16);
    };
    setTimeout(loadOnce, 2500);

    // ---------- helpers ----------
    var C = { bg: '#07080C', surface: '#11131A', raised: '#1A1D27', line: '#2A2E3B', text: '#F5F3EE', muted: '#A3A7B4', gold: '#D4AF37', goldSoft: '#F0D78A', warning: '#F2B84B' };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'; }); };
    var TE = /[ఀ-౿]/;
    var SUFFIX = { '400': '400Regular', '600': '600SemiBold', '700': '700Bold', '800': '800ExtraBold', '900': '900Black' };
    // Same text style as <T> in src/components/ui.tsx: one font family per weight, system font until it loads.
    var t = function (text, size, weight, color, extra, lines) {
      var te = TE.test(String(text));
      var fam = (te ? 'NotoSansTelugu_' : 'Inter_') + (SUFFIX[weight || '400'] || '400Regular');
      var lh = Math.round(size * (te ? 1.6 : 1.4));
      var clamp = lines ? 'display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:' + lines + ';overflow:hidden;' : '';
      return '<div class="bt-t" style="font-family:' + fam + ',' + SYS + ';font-size:' + size + 'px;line-height:' + lh + 'px;color:' + (color || C.text) + ';' + clamp + (extra || '') + '">' + esc(text) + '</div>';
    };
    var SYS = '-apple-system,BlinkMacSystemFont,&quot;Segoe UI&quot;,Roboto,Helvetica,Arial,sans-serif';
    var palette = function (seed) {
      var h = 2166136261;
      for (var i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
      var hue = (h >>> 0) % 360;
      return ['hsl(' + hue + ' 70% 42%)', 'hsl(' + ((hue + 40) % 360) + ' 65% 18%)', 'hsl(' + ((hue + 200) % 360) + ' 60% 8%)'];
    };
    var tz = { timeZone: 'Asia/Kolkata' };
    var time = function (iso) { return new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }); };
    var day = function (iso) { return new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' }); };
    var dayKey = function (iso) { return new Date(iso).toLocaleDateString('en-CA', tz); };
    var runtime = function (min) { return min ? Math.floor(min / 60) + 'h ' + (min % 60) + 'm' : ''; };
    var rupees = function (n) { return '₹' + n.toLocaleString('en-IN'); };
    var join = function (a, sep) { return a.filter(function (x) { return x; }).join(sep); };
    // Gradient angle as expo-linear-gradient computes it on the web (depends on the element's size).
    var grad = function (el, colors, s, e) {
      var px = (e[0] - s[0]) * el.offsetWidth;
      var py = (e[1] - s[1]) * el.offsetHeight;
      el.style.backgroundImage = 'linear-gradient(' + (90 + (Math.atan2(py, px) * 180) / Math.PI) + 'deg, ' + colors.join(', ') + ')';
    };
    var width = function () { return w.innerWidth || d.documentElement.clientWidth || 412; };

    // ---------- styles (mirror the React Native Web layout so the hand-over does not move anything) ----------
    var css = d.createElement('style');
    css.id = 'tbz-boot-css';
    css.textContent =
      'body.tbz-booting #root{visibility:hidden}' +
      '#tbz-boot{position:fixed;inset:0;z-index:5;background:' + C.bg + ';display:flex;flex-direction:column}' +
      '#tbz-boot *{box-sizing:border-box}' +
      '.bt-t{white-space:pre-wrap;overflow-wrap:break-word}' +
      '.bt-head{height:64px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 12px 0 16px}' +
      '.bt-scroll{flex:1;overflow:auto}' +
      '.bt-inner{width:100%;max-width:1120px;margin:0 auto;padding:12px 16px 120px;display:flex;flex-direction:column;gap:20px}' +
      '.bt-row{display:flex;flex-direction:row;align-items:center;gap:8px;flex-wrap:wrap}' +
      '.bt-card{background:' + C.surface + ';border-radius:14px;border:1px solid ' + C.line + ';padding:16px}' +
      '.bt-demo{border:1px solid #5a4718;background:#1c170a;border-radius:10px;padding:8px 12px}' +
      '.bt-bone{background:' + C.raised + ';border-radius:8px;opacity:.7}' +
      '.bt-chip{min-height:44px;padding:6px 14px;border-radius:12px;border:1px solid ' + C.line + ';background:' + C.surface + ';display:flex;flex-direction:column;justify-content:center;align-items:center}' +
      '.bt-chip.on{background:' + C.gold + ';border-color:' + C.gold + '}' +
      '.bt-btn{min-height:48px;padding:0 20px;border-radius:999px;background:' + C.gold + ';display:flex;align-items:center;justify-content:center}' +
      '.bt-btn.off{opacity:.45}' +
      '.bt-hero{position:relative;overflow:hidden;border:1px solid ' + C.line + ';display:flex;flex-direction:row;align-items:center}' +
      '.bt-blob{position:absolute;border-radius:9999px}' +
      '.bt-poster{position:relative;flex:none;border-radius:14px;overflow:hidden;border:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;justify-content:flex-end}' +
      '.bt-poster img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover}' +
      '.bt-cert{position:absolute;top:10px;left:10px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.35);border-radius:4px;padding:0 5px}' +
      '.bt-bar{position:fixed;left:0;right:0;bottom:0;background:' + C.surface + ';border-top:1px solid ' + C.line + ';padding:14px;box-shadow:0 0 24px rgba(0,0,0,.6)}' +
      '.bt-legend{display:flex;flex-wrap:wrap;gap:14px;justify-content:center}' +
      '.bt-sw{width:14px;height:14px;border-radius:4px}';
    d.head.appendChild(css);

    var root = d.createElement('div');
    root.id = 'tbz-boot';
    root.setAttribute('aria-busy', 'true');
    var compact = width() < 480;
    root.innerHTML =
      '<div class="bt-head">' +
      '<div class="bt-row" style="align-items:baseline;gap:0">' + t('TBZ ', 20, '900', C.gold, 'letter-spacing:2px') + (compact ? '' : t('CINEMAS', 14, '600', C.muted, 'letter-spacing:3px')) + '</div>' +
      '<div class="bt-row" style="gap:8px;flex-wrap:nowrap">' +
      '<div style="padding:8px 6px;min-width:32px;display:flex;justify-content:center">' + t('⌕', 22, '700', C.gold) + '</div>' +
      (compact ? '' : '<div style="padding:8px 6px">' + t('Cinemas', 14, '600') + '</div>') +
      '<div style="padding:8px 6px">' + t('My bookings', 14, '600') + '</div>' +
      '<div style="border:1px solid ' + C.gold + ';border-radius:999px;padding:6px 12px">' + t('తెలుగు', 13, '700', C.gold) + '</div>' +
      '</div></div>' +
      '<div class="bt-scroll"><div class="bt-inner"></div></div>';
    d.body.classList.add('tbz-booting');
    d.body.appendChild(root);
    var inner = root.querySelector('.bt-inner');
    var demo = '<div class="bt-demo">' + t('Demo: fictional films and shows. No payment, no valid ticket.', 12, '400', C.warning) + '</div>';
    // Same as <Skeleton> in src/components/ui.tsx: announced once as "Loading", same test ids.
    var skeleton = function (testId, html) { return '<div data-testid="' + testId + '" role="progressbar" aria-label="Loading" aria-busy="true" style="display:flex;flex-direction:column;gap:20px">' + html + '</div>'; };
    var bone = function (wd, h, r, extra) { return '<div class="bt-bone" style="width:' + (typeof wd === 'number' ? wd + 'px' : wd) + ';height:' + h + 'px;border-radius:' + (r == null ? 8 : r) + 'px;' + (extra || '') + '"></div>'; };

    var done = false;
    B.active = true;
    B.done = function () {
      if (done) return;
      done = true;
      B.active = false;
      if (root.parentNode) root.parentNode.removeChild(root);
      d.body.classList.remove('tbz-booting');
      flush(); // e.g. the web fonts (src/lib/fonts.web.ts) wait for the hand-over
    };
    var fail = function () { loadOnce(); B.done(); }; // the app shows its own error state with recovery buttons

    var poster = function (mv, pw) {
      var p = palette(mv.id);
      var ph = Math.round(pw * 1.5);
      var pad = Math.max(10, pw * 0.07);
      return '<div class="bt-poster" data-grad="' + esc(JSON.stringify([p, [0.1, 0], [0.9, 1]])) + '" style="width:' + pw + 'px;height:' + ph + 'px;padding:' + pad + 'px">' +
        '<div class="bt-blob" style="top:' + (-pw * 0.3) + 'px;right:' + (-pw * 0.3) + 'px;width:' + pw * 0.9 + 'px;height:' + pw * 0.9 + 'px;background:rgba(255,255,255,.08)"></div>' +
        (mv.title_te ? t(mv.title_te, Math.max(14, pw * 0.11), '800', C.goldSoft, '', 2) : '') +
        t(mv.title, Math.max(12, pw * 0.085), '700', C.text, 'text-transform:uppercase;letter-spacing:1px', 2) +
        (mv.poster_url ? '<img alt="" src="' + esc(mv.poster_url) + '">' : '') +
        (mv.certificate ? '<div class="bt-cert">' + t(mv.certificate, 10, '700') + '</div>' : '') +
        '</div>';
    };
    var paintGradients = function () {
      var els = inner.querySelectorAll('[data-grad]');
      for (var i = 0; i < els.length; i++) {
        var g = JSON.parse(els[i].getAttribute('data-grad'));
        grad(els[i], g[0], g[1], g[2]);
      }
    };
    var ready = function () { paintGradients(); inner.classList.add('bt-ready'); };

    // ---------- home ----------
    if (page === 'home') {
      var wide = width() > 760;
      var gridW = Math.min(width(), 1120) - 32;
      var cols = gridW > 960 ? 5 : gridW > 660 ? 4 : gridW > 400 ? 3 : 2;
      var posterW = Math.floor((gridW - (cols - 1) * 14) / cols) - 1;
      var search = '<div style="min-height:52px;border-radius:999px;border:1px solid ' + C.line + ';background:' + C.surface + ';display:flex;flex-direction:row;align-items:center;gap:10px;padding:0 18px">' +
        t('⌕', 18, '400', C.gold) + t('Search films, cinemas or towns', 16, '400', C.muted) + '</div>';
      var hp = wide ? 240 : 118;
      inner.innerHTML = search + demo + skeleton('skeleton',
        '<div class="bt-hero" style="border-radius:22px;padding:' + (wide ? 40 : 18) + 'px;gap:' + (wide ? 36 : 16) + 'px">' + bone(hp, Math.round(hp * 1.5), 14) +
        '<div style="flex:1;display:flex;flex-direction:column;gap:12px">' + bone(80, 12) + bone('80%', wide ? 48 : 26) + bone('60%', 14) + '</div></div>');
      request.then(function (r) {
        var movies = r.movies || [];
        afterPaint(function () {
          loadOnce();
          if (movies[0]) get('/v1/movies/' + movies[0].id).catch(function () {});
        });
        if (!movies.length) { fail(); return; }
        var mv = movies[0];
        var p = palette(mv.id);
        var meta = join([mv.certificate, mv.language, runtime(mv.runtime_min), (mv.genres || []).join(' · ')], ' · ');
        var hero = '<div class="bt-hero" data-grad="' + esc(JSON.stringify([[p[1], C.bg], [0, 0], [0.7, 1]])) + '" style="border-radius:22px;padding:' + (wide ? 40 : 18) + 'px;gap:' + (wide ? 36 : 16) + 'px">' +
          '<div class="bt-blob" style="right:-120px;top:-140px;width:420px;height:420px;background:' + p[0] + ';opacity:.22"></div>' +
          '<div class="bt-blob" style="left:-80px;bottom:-160px;width:300px;height:300px;background:' + C.gold + ';opacity:.06"></div>' +
          '<div style="position:relative;border-radius:14px;box-shadow:0 12px 40px ' + p[0] + '">' + poster(mv, hp) + '</div>' +
          '<div style="flex:1;display:flex;flex-direction:column;gap:' + (wide ? 14 : 8) + 'px;min-width:0;position:relative">' +
          t('Featured', 12, '800', C.gold, 'letter-spacing:2px;text-transform:uppercase') +
          t(mv.title, wide ? 48 : 26, '900', C.text, 'letter-spacing:-0.5px', 2) +
          t(meta, wide ? 15 : 13, '400', C.muted, 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis') +
          (wide && mv.synopsis ? t(mv.synopsis, 16, '400', C.muted, 'max-width:560px', 2) : '') +
          (wide ? '<div class="bt-row"><div class="bt-btn">' + t('Book tickets', 16, '700', C.bg) + '</div></div><div style="height:84px"></div>' : '') +
          '</div></div>';
        var footer = wide ? '' : '<div style="display:flex;flex-direction:column;gap:12px"><div class="bt-btn">' + t('Book tickets', 16, '700', C.bg) + '</div><div style="height:84px"></div></div>';
        var grid = '';
        for (var i = 0; i < movies.length; i++) {
          var x = movies[i];
          grid += '<div style="width:' + posterW + 'px;display:flex;flex-direction:column;gap:6px">' + poster(x, posterW) +
            t(x.title, 16, '700', C.text, '', 1) + t(join([x.language, runtime(x.runtime_min), (x.genres || []).join(' · ')], ' · '), 12, '400', C.muted, '', 1) + '</div>';
        }
        inner.innerHTML = search + demo + hero + footer +
          '<div class="bt-row" style="justify-content:space-between;margin-top:8px">' + t('Now showing', 24, '800') +
          '<div style="min-height:44px;display:flex;align-items:center;padding:0 4px">' + t('Find a cinema ›', 15, '700', C.gold) + '</div></div>' +
          '<div style="display:flex;flex-direction:row;flex-wrap:wrap;gap:24px 14px">' + grid + '</div>';
        ready();
      }, fail);
      return;
    }

    // ---------- film ----------
    if (page === 'film') {
      var fwide = width() > 760;
      var fpw = fwide ? 260 : 132;
      var heroBox = function (mv) {
        var p = palette(mv ? mv.id : id);
        var right = mv
          ? t(mv.title, fwide ? 44 : 26, '900', C.text, 'letter-spacing:-0.5px') +
            t(join([mv.certificate, mv.language, runtime(mv.runtime_min), (mv.genres || []).join(', ')], '  ·  '), fwide ? 15 : 13, '400', C.muted) +
            (mv.synopsis ? t(mv.synopsis, fwide ? 16 : 14, '400', C.muted, 'max-width:640px', fwide ? 4 : 3) : '')
          : bone('80%', 30) + bone('50%', 14);
        return '<div class="bt-hero" data-grad="' + esc(JSON.stringify([[p[1], C.bg], [0, 0], [0.6, 1]])) + '" style="border-radius:22px;padding:' + (fwide ? 36 : 16) + 'px;gap:' + (fwide ? 32 : 16) + 'px;align-items:' + (fwide ? 'flex-end' : 'center') + '">' +
          '<div class="bt-blob" style="right:-100px;top:-120px;width:380px;height:380px;background:' + p[0] + ';opacity:.22"></div>' +
          (mv ? '<div style="position:relative;border-radius:14px;box-shadow:0 12px 40px ' + p[0] + '">' + poster(mv, fpw) + '</div>' : bone(fpw, Math.round(fpw * 1.5), 14)) +
          '<div style="flex:1;display:flex;flex-direction:column;gap:8px;min-width:0;position:relative">' + right + '</div></div>';
      };
      var showsSkeleton = '<div class="bt-row" style="flex-wrap:nowrap">' + bone(96, 44, 12) + bone(96, 44, 12) + bone(96, 44, 12) + bone(96, 44, 12) + '</div>' +
        [0, 1, 2].map(function () { return '<div class="bt-card" style="display:flex;flex-direction:column;gap:12px">' + bone('50%', 18) + bone('35%', 12) + '<div class="bt-row">' + bone(84, 52, 12) + bone(84, 52, 12) + bone(84, 52, 12) + '</div></div>'; }).join('');
      inner.innerHTML = demo + heroBox(null) + skeleton('shows-skeleton', showsSkeleton);
      paintGradients();
      request.then(function (mv) {
        afterPaint(loadOnce);
        var now = Date.now() - 15 * 60000;
        var upcoming = (mv.shows || []).filter(function (s) { return new Date(s.starts_at).getTime() > now; })
          .sort(function (a, b) { return a.starts_at < b.starts_at ? -1 : a.starts_at > b.starts_at ? 1 : 0; });
        var body;
        if (!upcoming.length) {
          body = '<div class="bt-card" style="display:flex;flex-direction:column;gap:12px">' + t('No shows listed yet. You can still explore the seat map.', 16) + '<div class="bt-btn">' + t('Find a cinema', 16, '700', C.bg) + '</div></div>';
        } else {
          var dates = [];
          upcoming.forEach(function (s) { var k = dayKey(s.starts_at); if (dates.indexOf(k) < 0) dates.push(k); });
          var chips = dates.map(function (k, i) {
            var iso = upcoming.filter(function (s) { return dayKey(s.starts_at) === k; })[0].starts_at;
            return '<div class="bt-chip' + (i === 0 ? ' on' : '') + '" style="flex:none">' + t(day(iso), 14, '600', i === 0 ? C.bg : C.text) + '</div>';
          }).join('');
          var byTheatre = [];
          var seen = {};
          upcoming.forEach(function (s) {
            if (dayKey(s.starts_at) !== dates[0]) return;
            if (!seen[s.theatre_id]) { seen[s.theatre_id] = []; byTheatre.push(seen[s.theatre_id]); }
            seen[s.theatre_id].push(s);
          });
          body = '<div style="display:flex;flex-direction:row;gap:8px;overflow:hidden">' + chips + '</div>' +
            byTheatre.slice(0, 12).map(function (shows) {
              var s0 = shows[0];
              var where = [s0.locality, s0.district].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(', ');
              return '<div class="bt-card" style="display:flex;flex-direction:column;gap:12px"><div>' + t(s0.theatre, 17, '700') + t(where, 13, '400', C.muted) + '</div><div class="bt-row">' +
                shows.map(function (s) {
                  var low = s.free / Math.max(1, s.capacity) < 0.2;
                  return '<div class="bt-chip"' + (low ? ' style="border-color:' + C.warning + '"' : '') + '>' + t(time(s.starts_at), 14, '600') + t(low ? 'Filling fast' : s.format, 11, '400', C.muted) + '</div>';
                }).join('') + '</div></div>';
            }).join('');
        }
        inner.innerHTML = demo + heroBox(mv) + body;
        ready();
      }, fail);
      return;
    }

    // ---------- show (seat map) ----------
    var narrow = width() < 640;
    var cols2 = narrow ? 12 : 18;
    var skel = '<div style="display:flex;flex-direction:column;gap:8px">' + bone('55%', 26) + bone('75%', 14) + '</div>' +
      '<div class="bt-card" style="display:flex;flex-direction:column;gap:10px">' + bone(140, 16) + '<div class="bt-row">' + [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return bone(44, 44, 12); }).join('') + '</div>' + bone('100%', 48, 999) + '</div>' +
      '<div style="display:flex;flex-direction:column;align-items:center;gap:6px">' + bone('70%', 6, 6) +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function () { var r = ''; for (var c = 0; c < cols2; c++) r += bone(narrow ? 22 : 30, narrow ? 22 : 30, 6); return '<div class="bt-row" style="gap:4px;flex-wrap:nowrap">' + r + '</div>'; }).join('') + '</div>';
    inner.innerHTML = demo + skeleton('show-skeleton', skel);
    B.showId = id;
    request.then(function (show) {
      afterPaint(loadOnce);
      var seatsList = show.seats || [];
      var status = {};
      for (var i = 0; i < seatsList.length; i++) status[seatsList[i].seat_key] = seatsList[i].status;
      var p = palette(show.movie_id || show.title || 'tbz');
      var when = day(show.starts_at) + ' · ' + time(show.starts_at);
      var prices = (show.layout && show.layout.tierPrices) || {};
      var tierOf = {};
      (show.layout.rows || []).forEach(function (r) { r.positions.forEach(function (x) { if (x.kind === 'seat') tierOf[x.key] = x.tier; }); });
      var chipsHtml = [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return '<div class="bt-chip' + (n === 2 ? ' on' : '') + '">' + t(String(n), 14, '600', n === 2 ? C.bg : C.text) + '</div>'; }).join('');
      var tierColor = { classic: '#2B3142', premium: '#33405E', recliner: '#3E3354' };
      var legend = ['classic', 'premium', 'recliner'].map(function (k) {
        return '<div class="bt-row" style="gap:6px;flex-wrap:nowrap"><div class="bt-sw" style="background:' + tierColor[k] + '"></div>' + t(k.charAt(0).toUpperCase() + k.slice(1) + ' ' + rupees(prices[k] || 0), 12, '400', C.muted) + '</div>';
      }).join('') + '<div class="bt-row" style="gap:6px;flex-wrap:nowrap"><div class="bt-sw" style="background:' + C.gold + '"></div>' + t('Selected', 12, '400', C.muted) + '</div>' +
        '<div class="bt-row" style="gap:6px;flex-wrap:nowrap"><div class="bt-sw" style="background:#1B1E27"></div>' + t('Taken', 12, '400', C.muted) + '</div>';
      inner.innerHTML = demo +
        '<div class="bt-hero" data-grad="' + esc(JSON.stringify([[p[1], C.bg], [0, 0], [1, 1]])) + '" style="border-radius:14px;padding:16px;gap:4px;flex-direction:column;align-items:stretch">' +
        '<div class="bt-blob" style="right:-60px;top:-80px;width:220px;height:220px;background:' + p[0] + ';opacity:.2"></div>' +
        '<div style="position:relative;display:flex;flex-direction:column;gap:4px">' + t(show.title, 24, '900') +
        t(show.theatre + ' · ' + show.screen + ' · ' + show.format + ' · ' + when, 16, '400', C.muted) +
        (show.layout.illustrative ? t('Illustrative seat map until the cinema confirms its chart', 12, '400', C.warning) : '') + '</div></div>' +
        '<div class="bt-card" style="display:flex;flex-direction:column;gap:10px">' + t('How many seats?', 16, '700') + '<div class="bt-row">' + chipsHtml + '</div>' +
        '<div class="bt-btn">' + t('✦ Best seats for me', 16, '700', C.bg) + '</div>' + t('Tap seats on the map, or let us pick the best ones.', 13, '400', C.muted) + '</div>' +
        '<div class="bt-map"></div><div class="bt-legend">' + legend + '</div>' + t('● Live seat status', 11, '400', C.muted, 'text-align:center') +
        (narrow ? '<div style="height:90px"></div>' : '');
      var bar = d.createElement('div');
      bar.className = 'bt-bar';
      bar.innerHTML = '<div style="width:100%;max-width:1120px;margin:0 auto;display:flex;flex-direction:row;align-items:center;gap:12px;flex-wrap:' + (narrow ? 'wrap' : 'nowrap') + '">' +
        '<div style="flex:1;min-width:150px"><div class="bt-seats">' + t('Choose seats', 14, '400', C.muted, '', 1) + '</div><div class="bt-total">' + t(rupees(0), 20, '800') + '</div></div>' +
        '<div class="bt-btn off" style="' + (narrow ? 'min-width:140px;flex-grow:1' : 'min-width:180px') + '">' + t('Continue →', 16, '700', C.bg) + '</div></div>';
      root.appendChild(bar);
      var seatsEl = bar.querySelector('.bt-seats');
      var totalEl = bar.querySelector('.bt-total');
      var cont = bar.querySelector('.bt-btn');
      B.seatMap = createSeatMap(inner.querySelector('.bt-map'), show.layout, {
        status: status, showId: id, max: 10,
        onToggle: function (key, keys) {
          B.selected = keys;
          var sorted = keys.slice().sort(function (a, b) { return a.localeCompare(b, 'en', { numeric: true }); });
          var total = 0;
          for (var j = 0; j < keys.length; j++) total += prices[tierOf[keys[j]] || 'classic'] || 0;
          seatsEl.innerHTML = t(keys.length ? sorted.join(', ') + ' · ' + keys.length + ' ' + (keys.length === 1 ? 'seat' : 'seats') : 'Choose seats', 14, '400', C.muted, '', 1);
          totalEl.innerHTML = t(rupees(total), 20, '800');
          cont.className = 'bt-btn' + (keys.length ? '' : ' off');
        },
      });
      ready();
    }, fail);
  } catch (e) {
    // Never leave the page covered: drop the overlay and let the app draw everything.
    var b = d.getElementById('tbz-boot');
    if (b && b.parentNode) b.parentNode.removeChild(b);
    if (d.body) d.body.classList.remove('tbz-booting');
    B.active = false;
    B.seatMap = null;
    load();
    flush();
  }
})();
