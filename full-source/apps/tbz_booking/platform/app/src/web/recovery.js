// Runs before the deferred Expo bundle so startup failures can be shown without React.
(function () {
  var w = window, d = document, mounted = false, timer, active = false;
  function describe(value) {
    if (value && typeof value.message === 'string') return (value.name ? value.name + ': ' : '') + value.message;
    return String(value == null ? 'The browser did not provide error details.' : value);
  }
  function show(value) {
    if (active) return;
    active = true;
    clearTimeout(timer);
    function render() {
      var panel = d.createElement('section'), title = d.createElement('h1'), detail = d.createElement('pre'), retry = d.createElement('button');
      panel.id = 'tbz-startup-error';
      panel.setAttribute('role', 'alert');
      panel.setAttribute('tabindex', '-1');
      panel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;overflow:auto;box-sizing:border-box;padding:clamp(20px,6vw,64px);background:#10121a;color:#fff;font:16px system-ui,sans-serif';
      title.textContent = 'TBZ Booking could not load';
      detail.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;color:#ffcf80';
      detail.textContent = describe(value);
      retry.textContent = 'Reload booking';
      retry.style.cssText = 'min-height:44px;padding:8px 16px;font:inherit';
      retry.onclick = function () { w.location.reload(); };
      panel.appendChild(title);
      panel.appendChild(detail);
      panel.appendChild(retry);
      d.body.appendChild(panel);
      panel.focus();
    }
    if (d.body) render(); else d.addEventListener('DOMContentLoaded', render, { once: true });
  }
  function appScript(url) {
    try {
      var asset = new URL(url, w.location.href);
      return asset.origin === w.location.origin && asset.pathname.indexOf('/_expo/static/js/') !== -1;
    } catch (_) { return false; }
  }
  w.__tbzRecovery = {
    begin: function () {
      if (!mounted && !active && !timer) timer = setTimeout(function () {
        show(new Error('The booking app did not start within 30 seconds.'));
      }, 30000);
    },
    mounted: function () {
      if (!mounted) {
        var panel = d.getElementById('tbz-startup-error');
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        active = false;
      }
      mounted = true;
      clearTimeout(timer);
    },
    show: show
  };
  w.addEventListener('error', function (event) {
    var target = event.target;
    if (target && target.tagName === 'SCRIPT' && appScript(target.src)) {
      if (!mounted) show(new Error('Failed to load booking script: ' + new URL(target.src).pathname));
    } else if (event.message && (appScript(event.filename) ||
      (!mounted && (!event.filename || event.filename === w.location.href)))) {
      show(event.error || event.message);
    }
  }, true);
  w.addEventListener('unhandledrejection', function (event) {
    if (!mounted || (event.reason && /\/_expo\/static\/js\//.test(String(event.reason.stack || '')))) show(event.reason);
  });
})();
