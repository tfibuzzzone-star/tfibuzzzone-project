// Seat map for the web (G-03 B-014/B-015, G-10 B-017): one plain DOM widget, no React per seat.
//
// The same code runs twice:
//   1. inlined into index.html by scripts/export-web.mjs, where the boot script (src/web/boot.js) draws the seat
//      map as soon as the show data arrives, before the app bundle has loaded;
//   2. imported by src/components/SeatMap.web.tsx, which adopts the boot's widget (same DOM nodes, same selection)
//      or creates a new one.
// So this file must stay plain JavaScript with no imports, and every export must be a function or var declaration
// (the inliner drops the `export ` keyword).
//
// Rendering: one HTML string for all seats, then one click listener on the map (event delegation). A tap changes
// only that seat's attributes, so a tap costs well under a frame even with 850 seats on a slow phone.
// Accessibility: each seat is a <button role="checkbox"> with aria-checked and a spoken label; taken seats are
// disabled. Keyboard: Tab to a seat, Space or Enter toggles it.
// Zoom (B-017): seats are drawn at a size that fits the screen; the − / + buttons and a two-finger pinch zoom the
// map up to seats of 46 px (≥ 44 × 44 px touch targets) and the map pans by scrolling in both directions.

export var SEAT_MAP_CSS =
  '.tbz-sm{position:relative;width:100%}' +
  '.tbz-sm-scroll{overflow:auto;touch-action:pan-x pan-y;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}' +
  '.tbz-sm-in{margin:0 auto;padding:8px 0;display:flex;flex-direction:column;align-items:center;--s:18px;--g:3px}' +
  '.tbz-sm-screen{width:82%;height:10px;border-top:4px solid #D4AF37;border-radius:200px 200px 0 0;box-shadow:0 -8px 24px -6px rgba(212,175,55,.8);margin-bottom:4px;box-sizing:content-box}' +
  '.tbz-sm-sl{font:11px/15px Inter_400Regular,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#A3A7B4;letter-spacing:6px;margin-bottom:20px}' +
  '.tbz-sm-row{display:flex;align-items:center;margin-bottom:calc(var(--g) + 2px)}' +
  '.tbz-sm-rl{width:24px;flex:none;text-align:center;font:11px/15px Inter_400Regular,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#A3A7B4}' +
  '.tbz-sm-gap{flex:none;width:calc(var(--s) * .9);margin:0 calc(var(--g) / 2)}' +
  '.tbz-seat{-webkit-appearance:none;appearance:none;box-sizing:border-box;flex:none;border:0;padding:0;margin:0 calc(var(--g) / 2);width:var(--s);height:var(--s);' +
  'border-radius:calc(var(--s) * .28) calc(var(--s) * .28) calc(var(--s) * .12) calc(var(--s) * .12);background:#2B3142;color:#B4B8C4;' +
  'font:600 max(8px, calc(var(--s) * .36))/1 Inter_600SemiBold,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;' +
  'display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:transform .12s}' +
  '.tbz-seat.t-premium{background:#33405E}' +
  '.tbz-seat.t-recliner{background:#3E3354;box-shadow:inset 0 0 0 1px #7C6AA8}' +
  '.tbz-seat.is-hi{box-shadow:inset 0 0 0 2px #F0D78A}' +
  '.tbz-seat.is-sel{background:#D4AF37;color:#07080C;box-shadow:none}' +
  '.tbz-seat.is-taken{background:#1B1E27;color:#3A3E4A;opacity:.55;cursor:default;box-shadow:none}' +
  '.tbz-seat:disabled{cursor:default}' +
  '.tbz-seat:focus-visible{outline:2px solid #F0D78A;outline-offset:2px}' +
  '@media (hover:hover){.tbz-seat:not(:disabled):hover{transform:scale(1.12)}}' +
  '.tbz-sm-zoom{position:absolute;right:0;top:0;display:flex;gap:8px;z-index:1}' +
  '.tbz-sm-zb{-webkit-appearance:none;appearance:none;width:44px;height:44px;border-radius:999px;border:1px solid #2A2E3B;background:#11131A;color:#D4AF37;' +
  'font:700 22px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}' +
  '.tbz-sm-zb:disabled{opacity:.4;cursor:default}' +
  '.tbz-sm-zb:focus-visible{outline:2px solid #F0D78A;outline-offset:2px}';

/** Adds the seat map styles to the page once. */
export function ensureSeatMapCss(doc) {
  if (doc.getElementById('tbz-seatmap-css')) return;
  var s = doc.createElement('style');
  s.id = 'tbz-seatmap-css';
  s.textContent = SEAT_MAP_CSS;
  doc.head.appendChild(s);
}

/** The largest seat touch target the zoom reaches, in CSS pixels (G-10: at least 44). */
export var SEAT_ZOOM_TARGET = 46;

/** Seat size that fits the window (same rule as the native seat map), the gap and the map width. */
export function seatMetrics(layout, viewportWidth) {
  var widest = 1;
  for (var i = 0; i < layout.rows.length; i++) widest = Math.max(widest, layout.rows[i].positions.length);
  var avail = Math.min(viewportWidth, 1120) - 32 - 48;
  var size = Math.max(18, Math.min(34, Math.floor(avail / widest) - 4));
  return { widest: widest, size: size, gap: size < 24 ? 3 : 4 };
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'; });
}

/**
 * Draws the seat map into host and returns its controller.
 * opts: status {key: 'free'|'held'|'booked'|'blocked'}, selected (array of keys), highlight (array), readOnly,
 *       max (seats per booking), locked (taps ignored, e.g. while seats are held), onToggle(key, selectedKeys),
 *       onLimit(), screenLabel, mapLabel, zoomInLabel, zoomOutLabel, showId.
 */
export function createSeatMap(host, layout, opts) {
  var doc = host.ownerDocument;
  ensureSeatMapCss(doc);
  var win = doc.defaultView;
  var o = opts || {};
  var status = o.status || {};
  var selected = new Set(o.selected || []);
  var highlight = new Set(o.highlight || []);
  var readOnly = !!o.readOnly;
  var locked = !!o.locked;
  var max = o.max || 10;
  var handlers = { toggle: o.onToggle || null, limit: o.onLimit || null };
  var zoom = 1;
  var m = seatMetrics(layout, win.innerWidth);

  var html = '<div class="tbz-sm-scroll"><div class="tbz-sm-in" role="group" aria-label="' + esc(o.mapLabel || 'Seat map') + '">' +
    '<div class="tbz-sm-screen"></div><div class="tbz-sm-sl">' + esc(o.screenLabel || 'SCREEN') + '</div>';
  // Seats are written with their final state straight into the HTML (no second pass over 850 nodes).
  for (var r = 0; r < layout.rows.length; r++) {
    var row = layout.rows[r];
    html += '<div class="tbz-sm-row"><span class="tbz-sm-rl" aria-hidden="true">' + esc(row.label) + '</span>';
    for (var p = 0; p < row.positions.length; p++) {
      var s = row.positions[p];
      if (s.kind !== 'seat') { html += '<span class="tbz-sm-gap"></span>'; continue; }
      var v = view(s.key, s.label, row.label, s.tier, s.accessible);
      html += '<button type="button" role="checkbox" class="' + v.cls + '" data-k="' + esc(s.key) + '" data-testid="seat-' + esc(s.key) + '"' +
        ' data-l="' + esc(s.label) + '" data-r="' + esc(row.label) + '" data-t="' + esc(s.tier) + '"' + (s.accessible ? ' data-a="1"' : '') +
        ' aria-checked="' + v.checked + '" aria-label="' + esc(v.label) + '"' + (v.disabled ? ' disabled aria-disabled="true"' : '') + '>' + esc(v.text) + '</button>';
    }
    html += '<span class="tbz-sm-rl" aria-hidden="true">' + esc(row.label) + '</span></div>';
  }
  html += '</div></div>';

  var root = doc.createElement('div');
  root.className = 'tbz-sm';
  if (o.showId) root.setAttribute('data-show', o.showId);
  root.setAttribute('data-layout', layout.id || '');
  root.innerHTML = html;
  var scroller = root.firstChild;
  var inner = scroller.firstChild;
  var seats = {};
  var list = inner.querySelectorAll('button.tbz-seat');
  for (var i = 0; i < list.length; i++) seats[list[i].getAttribute('data-k')] = list[i];

  // Zoom buttons (only when seats are drawn below the touch-target size).
  var zoomBar = doc.createElement('div');
  zoomBar.className = 'tbz-sm-zoom';
  zoomBar.innerHTML = '<button type="button" class="tbz-sm-zb" data-z="-1" data-testid="map-zoom-out" aria-label="' + esc(o.zoomOutLabel || 'Zoom out') + '">−</button>' +
    '<button type="button" class="tbz-sm-zb" data-z="1" data-testid="map-zoom-in" aria-label="' + esc(o.zoomInLabel || 'Zoom in') + '">+</button>';
  root.insertBefore(zoomBar, scroller);
  var zOut = zoomBar.firstChild;
  var zIn = zoomBar.lastChild;

  function maxZoom() { return Math.max(1, SEAT_ZOOM_TARGET / m.size); }

  function applyMetrics() {
    var size = m.size * zoom;
    var gap = m.gap * zoom;
    inner.style.setProperty('--s', size + 'px');
    inner.style.setProperty('--g', gap + 'px');
    inner.style.width = (m.widest * (size + gap) + 48) + 'px';
    var zoomable = maxZoom() > 1.01;
    zoomBar.style.display = zoomable ? 'flex' : 'none';
    inner.style.paddingTop = zoomable ? '52px' : '8px';
    zOut.disabled = zoom <= 1.001;
    zIn.disabled = zoom >= maxZoom() - 0.001;
    root.setAttribute('data-seat-size', String(Math.round(size)));
  }

  /** What a seat shows for the current status, selection and highlight. */
  function view(key, label, rowLabel, tier, accessible) {
    var free = (status[key] || 'free') === 'free';
    var sel = selected.has(key);
    return {
      cls: 'tbz-seat t-' + tier + (sel ? ' is-sel' : '') + (!free && !sel ? ' is-taken' : '') + (highlight.has(key) && !sel ? ' is-hi' : ''),
      text: free || sel ? (accessible ? '♿' : label) : '×',
      checked: sel ? 'true' : 'false',
      disabled: readOnly || (!free && !sel),
      label: 'Row ' + rowLabel + ' seat ' + label + ', ' + tier + (free ? '' : ', taken'),
    };
  }

  function paint(key) {
    var el = seats[key];
    if (!el) return;
    var v = view(key, el.getAttribute('data-l'), el.getAttribute('data-r'), el.getAttribute('data-t'), !!el.getAttribute('data-a'));
    if (el.className !== v.cls) el.className = v.cls;
    if (el.textContent !== v.text) el.textContent = v.text;
    if (el.getAttribute('aria-checked') !== v.checked) el.setAttribute('aria-checked', v.checked);
    if (v.disabled !== el.disabled) el.disabled = v.disabled;
    if (v.disabled) { if (el.getAttribute('aria-disabled') !== 'true') el.setAttribute('aria-disabled', 'true'); }
    else if (el.hasAttribute('aria-disabled')) el.removeAttribute('aria-disabled');
    if (el.getAttribute('aria-label') !== v.label) el.setAttribute('aria-label', v.label);
  }
  function paintAll() { for (var k in seats) paint(k); }

  function setZoom(z, cx, cy) {
    var next = Math.min(maxZoom(), Math.max(1, z));
    if (Math.abs(next - zoom) < 0.001) return;
    var rect = scroller.getBoundingClientRect();
    var px = cx == null ? rect.width / 2 : cx - rect.left;
    var py = cy == null ? rect.height / 2 : cy - rect.top;
    var fx = (scroller.scrollLeft + px) / Math.max(1, scroller.scrollWidth);
    var fy = (scroller.scrollTop + py) / Math.max(1, scroller.scrollHeight);
    zoom = next;
    applyMetrics();
    scroller.scrollLeft = fx * scroller.scrollWidth - px;
    scroller.scrollTop = fy * scroller.scrollHeight - py;
  }

  function onClick(e) {
    var zb = e.target.closest ? e.target.closest('.tbz-sm-zb') : null;
    if (zb) { setZoom(zb.getAttribute('data-z') === '1' ? zoom * 1.6 : zoom / 1.6); return; }
    var el = e.target.closest ? e.target.closest('button.tbz-seat') : null;
    if (!el || el.disabled || readOnly || locked) return;
    var key = el.getAttribute('data-k');
    if (selected.has(key)) selected.delete(key);
    else if (selected.size >= max) { if (handlers.limit) handlers.limit(); return; }
    else selected.add(key);
    paint(key);
    if (handlers.toggle) handlers.toggle(key, Array.from(selected));
  }
  root.addEventListener('click', onClick);

  // Two-finger pinch zoom (the browser's own pinch is switched off on the map by touch-action).
  var pinch = null;
  function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  function onTouchStart(e) {
    if (e.touches.length === 2) pinch = { d: dist(e.touches), z: zoom };
  }
  function onTouchMove(e) {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    var t = e.touches;
    setZoom(pinch.z * dist(t) / Math.max(1, pinch.d), (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2);
  }
  function onTouchEnd(e) { if (e.touches.length < 2) pinch = null; }
  scroller.addEventListener('touchstart', onTouchStart, { passive: true });
  scroller.addEventListener('touchmove', onTouchMove, { passive: false });
  scroller.addEventListener('touchend', onTouchEnd, { passive: true });
  scroller.addEventListener('touchcancel', onTouchEnd, { passive: true });

  function onResize() {
    var next = seatMetrics(layout, win.innerWidth);
    if (next.size === m.size && next.gap === m.gap) return;
    m = next;
    zoom = Math.min(zoom, maxZoom());
    applyMetrics();
  }
  win.addEventListener('resize', onResize);

  applyMetrics();
  host.appendChild(root);
  // Centre the map when it is wider than the screen (the middle of the hall is where most people look first).
  if (scroller.scrollWidth > scroller.clientWidth) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;

  function sameSet(a, b) {
    if (a.size !== b.size) return false;
    var same = true;
    a.forEach(function (k) { if (!b.has(k)) same = false; });
    return same;
  }

  return {
    root: root,
    layoutId: layout.id,
    showId: o.showId || null,
    /** Moves the map into another container (the app adopting the boot's map). */
    mount: function (next) { if (root.parentNode !== next) next.appendChild(root); },
    getSelected: function () { return Array.from(selected); },
    setStatus: function (next) {
      var prev = status;
      status = next || {};
      for (var k in seats) if ((prev[k] || 'free') !== (status[k] || 'free')) paint(k);
    },
    setSelected: function (keys) {
      var next = new Set(keys || []);
      if (sameSet(next, selected)) return;
      var prev = selected;
      selected = next;
      prev.forEach(function (k) { if (!next.has(k)) paint(k); });
      next.forEach(function (k) { if (!prev.has(k)) paint(k); });
    },
    setHighlight: function (keys) {
      var next = new Set(keys || []);
      if (sameSet(next, highlight)) return;
      var prev = highlight;
      highlight = next;
      prev.forEach(function (k) { paint(k); });
      next.forEach(function (k) { paint(k); });
    },
    setOptions: function (x) {
      if ('locked' in x) locked = !!x.locked;
      if ('max' in x && x.max) max = x.max;
      if ('onToggle' in x) handlers.toggle = x.onToggle;
      if ('onLimit' in x) handlers.limit = x.onLimit;
      if ('readOnly' in x && !!x.readOnly !== readOnly) { readOnly = !!x.readOnly; paintAll(); }
    },
    setLabels: function (l) {
      if (l.screenLabel != null) inner.querySelector('.tbz-sm-sl').textContent = l.screenLabel;
      if (l.mapLabel != null) inner.setAttribute('aria-label', l.mapLabel);
      if (l.zoomInLabel != null) zIn.setAttribute('aria-label', l.zoomInLabel);
      if (l.zoomOutLabel != null) zOut.setAttribute('aria-label', l.zoomOutLabel);
    },
    zoomIn: function () { setZoom(zoom * 1.6); },
    zoomOut: function () { setZoom(zoom / 1.6); },
    getZoom: function () { return zoom; },
    destroy: function () {
      win.removeEventListener('resize', onResize);
      root.removeEventListener('click', onClick);
      if (root.parentNode) root.parentNode.removeChild(root);
    },
  };
}
