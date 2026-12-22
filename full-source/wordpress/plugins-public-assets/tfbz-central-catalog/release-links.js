(() => {
  const browse = document.querySelector('#tfbz-browse:is([data-mode="cinemas"],[data-mode="upcoming"])');
  const options = window.tfbzReleaseLinks;
  if (!browse || !options?.endpoint) return;
  const lookup = new Map();
  let pending;
  let timer;

  function refresh() {
    const titles = new Map();
    for (const item of browse.querySelectorAll('.tb-grid .tb-card')) {
      const label = item.querySelector('.tb-t a')?.textContent.trim();
      const existing = item.querySelector('.tb-t a');
      if (!label || (existing && /^\/movies\/[^/]+/.test(new URL(existing.href).pathname))) continue;
      const release = item.querySelector('.tb-d')?.textContent.trim();
      const dated = release?.match(/^Releases? (\d{1,2} [A-Z][a-z]{2})(?: (\d{4}))?$/);
      const year = dated ? dated[2] || new Date().getFullYear() : '';
      const key = year ? `${label} (${year})` : label;
      if (!titles.has(key)) titles.set(key, []);
      titles.get(key).push(item);
    }
    for (const [title,items] of titles) {
      const link = lookup.get(title);
      if (!link) continue;
      for (const item of items) {
        for (const anchor of item.querySelectorAll('.tb-art,.tb-t a')) {
          anchor.href = link;
          anchor.removeAttribute('target');
          anchor.removeAttribute('rel');
        }
      }
    }
    const unknown = [...titles.keys()].filter(title => !lookup.has(title)).slice(0,50);
    if (!unknown.length || pending) return;
    const url = new URL(options.endpoint);
    unknown.forEach(title => url.searchParams.append('title[]',title));
    pending = fetch(url,{credentials:'same-origin'}).then(response => {
      if (!response.ok) throw new Error('Catalogue lookup unavailable');
      return response.json();
    }).then(rows => {
      unknown.forEach(title => lookup.set(title,''));
      for (const {title,link} of rows) if (new URL(link).origin === location.origin) lookup.set(title,link);
    }).catch(() => {
      unknown.forEach(title => lookup.set(title,''));
    }).finally(() => {pending = undefined; refresh();});
  }
  new MutationObserver(() => {clearTimeout(timer); timer = setTimeout(refresh,40);})
    .observe(browse,{childList:true,subtree:true});
  refresh();
})();
