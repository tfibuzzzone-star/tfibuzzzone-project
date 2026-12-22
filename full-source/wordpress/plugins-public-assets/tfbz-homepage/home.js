(() => {
  const home = document.querySelector('#tfbzdh.tfbz-home-upgrade');
  if (!home) return;

  const header = document.querySelector('.tfbz-home-primary > #tfbz-premium-nav, body:not(.tfbz-separate-shelves) .wp-site-blocks > header');
  if (header && 'ResizeObserver' in window) {
    const updateHeader = () => document.documentElement.style.setProperty('--tfbz-header-height', header.offsetHeight + 'px');
    updateHeader();
    new ResizeObserver(updateHeader).observe(header);
  }

  const refined = home.hasAttribute('data-tfbz-refined');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canTilt = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const touchWidth = matchMedia('(max-width: 1023px) and (prefers-reduced-motion: no-preference)');
  const hasViewTimeline = CSS.supports('animation-timeline: view()');
  const canvas = refined ? null : document.createElement('canvas');
  if (canvas) canvas.width = canvas.height = 4;
  const context = canvas?.getContext('2d', { willReadFrequently: true });
  const samples = new Map();
  const validRGB = /^\d{1,3}, \d{1,3}, \d{1,3}$/;
  const gold = '245, 197, 24';

  function dominantColor(image) {
    context.clearRect(0, 0, 4, 4);
    context.drawImage(image, 0, 0, 4, 4);
    const pixels = context.getImageData(0, 0, 4, 4).data;
    const bins = new Map();
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 64) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const high = Math.max(r, g, b), low = Math.min(r, g, b);
      let weight = 1 + 2 * (high - low) / 255;
      if (high < 30 || low > 225) weight *= .3;
      const key = (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6);
      const bin = bins.get(key) || [0, 0, 0, 0];
      bin[0] += weight;
      bin[1] += r * weight;
      bin[2] += g * weight;
      bin[3] += b * weight;
      bins.set(key, bin);
    }
    let best = [0, 0, 0, 0];
    for (const bin of bins.values()) if (bin[0] > best[0]) best = bin;
    return best[0] ? best.slice(1).map(value => Math.round(value / best[0])).join(', ') : gold;
  }

  function sample(url, original) {
    if (samples.has(url)) return samples.get(url);
    const key = 'tfbz:glow:v1:' + url;
    const result = new Promise(resolve => {
      try {
        const stored = sessionStorage.getItem(key);
        if (validRGB.test(stored || '') && stored.split(', ').every(value => Number(value) <= 255)) {
          resolve(stored);
          return;
        }
      } catch { /* Private browsing can disable session storage. */ }

      const finish = rgb => {
        try { sessionStorage.setItem(key, rgb); } catch { /* In-memory cache still applies. */ }
        resolve(rgb);
      };
      const read = image => {
        try { finish(dominantColor(image)); }
        catch {
          canvas.width = 4;
          finish(gold);
        }
      };
      if (!context) return finish(gold);
      const origin = new URL(url, location.href).origin;
      if (origin === location.origin && original.complete && original.naturalWidth) return read(original);
      // Request anonymous pixels only from providers with an established CORS policy.
      if (origin !== location.origin && origin !== 'https://image.tmdb.org' && !/^https:\/\/i[0-3]\.wp\.com$/.test(origin)) {
        return finish(gold);
      }
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => read(image);
      image.onerror = () => finish(gold);
      image.src = url;
    });
    samples.set(url, result);
    return result;
  }

  const imageSelector = '.tfbz-art-clip img, .tfbz-hero-picture img, .tfbz-story-art img';
  function light(image) {
    if (refined) return;
    const card = image.closest('[data-tfbz-lit="client"]');
    const url = image.currentSrc || image.src;
    if (!card || !url || !image.complete || !image.naturalWidth) return;
    sample(url, image).then(rgb => {
      if (card.isConnected && (image.currentSrc || image.src) === url) {
        card.style.setProperty('--card-glow', rgb);
      }
    });
  }

  const guardedArtwork = imageSelector + ', #dh-stars .dh-av img, .dh-wlitem .dh-saved-art img, [data-tfbz-refined] .dh-brand img, [data-tfbz-refined] .tfbz-release-grid .dh-f img';

  function keepEmptyFrame(image, frame) {
    image.hidden = true;
    frame.setAttribute('data-tfbz-image-unavailable', '');
  }

  function handleArtworkError(image) {
    if (!image.matches(guardedArtwork) || image.naturalWidth || !image.complete) return;
    const original = image.dataset.tfbzFallbackSrc;
    if (original && image.getAttribute('src') !== original) {
      delete image.dataset.tfbzFallbackSrc;
      image.removeAttribute('srcset');
      image.removeAttribute('sizes');
      image.src = original;
      return;
    }
    const picture = image.closest('.tfbz-hero-picture');
    if (picture) {
      const sources = picture.querySelectorAll('source');
      if (sources.length && image.currentSrc && image.currentSrc !== image.src) {
        sources.forEach(source => source.remove());
        return;
      }
      if (refined) {
        keepEmptyFrame(image, picture);
        return;
      }
      const slide = picture.closest('.dh-hero');
      const track = slide?.parentElement;
      if (!track || slide.hasAttribute('data-tfbz-art-failed')) return;
      slide.setAttribute('data-tfbz-art-failed', '');
      const slides = [...track.children];
      const dots = [...home.querySelectorAll('.dh-dots button')];
      const index = slides.indexOf(slide);
      if (dots[index]) dots[index].hidden = true;
      if (slides.every(item => item.hasAttribute('data-tfbz-art-failed'))) {
        track.closest('.dh-carw')?.setAttribute('data-tfbz-art-failed', '');
        home.querySelector('.dh-carousel-tools')?.setAttribute('data-tfbz-art-failed', '');
      } else if (dots[index]?.hasAttribute('aria-current') || !slide.inert) {
        const next = slides.findIndex(item => !item.hasAttribute('data-tfbz-art-failed'));
        dots[next]?.click();
      }
      return;
    }
    const frame = refined && image.closest('.tfbz-depth-art, .tfbz-release-grid .dh-watchart .dh-f, .tfbz-story-art, .dh-collection-card .dh-bi, .dh-star .dh-av');
    if (frame) {
      keepEmptyFrame(image, frame);
      return;
    }
    const card = image.closest('.tfbz-poster-card, .tfbz-home-stories > li, .dh-wlitem, .dh-brand, .tfbz-release-grid > .dh-watchcard');
    const failed = card || image;
    failed.hidden = true;
    failed.setAttribute('data-tfbz-art-failed', '');
  }

  document.addEventListener('error', event => {
    if (event.target instanceof HTMLImageElement) handleArtworkError(event.target);
  }, true);
  document.querySelectorAll(guardedArtwork).forEach(handleArtworkError);

  if (refined) {
    for (const image of home.querySelectorAll('img[data-tfbz-first-shelf]:not([fetchpriority="high"])')) {
      const bounds = image.getBoundingClientRect();
      const shelf = image.closest('.tfbz-poster-shelf').getBoundingClientRect();
      if (!bounds.height || bounds.right <= shelf.left || bounds.left >= Math.min(innerWidth, shelf.right)) continue;
      image.fetchPriority = 'high';
      image.loading = 'eager';
    }

    let openCard;
    const ott = home.querySelector('[data-tfbz-section="ott"]');
    if (ott) {
      document.addEventListener('click', event => {
        const art = event.target.closest('#dh-panel-1 a.tfbz-depth-art');
        const card = art?.closest('.tfbz-poster-card');
        if (openCard && !openCard.contains(event.target)) {
          openCard.removeAttribute('data-tfbz-show-platforms');
          openCard = null;
        }
        if (event.pointerType !== 'touch' || !card?.querySelector('.tfbz-home-platform') || card === openCard) return;
        event.preventDefault();
        openCard = card;
        card.setAttribute('data-tfbz-show-platforms', '');
      });
    }
  }

  document.addEventListener('load', event => {
    if (event.target instanceof HTMLImageElement && event.target.matches(imageSelector)) light(event.target);
  }, true);
  document.querySelectorAll(imageSelector).forEach(light);

  let tiltCard, pointer, tiltFrame = 0;
  function resetTilt() {
    if (!tiltCard) return;
    tiltCard.removeAttribute('data-tfbz-tilt');
    for (const property of ['--rx', '--ry', '--my']) tiltCard.style.removeProperty(property);
    tiltCard.querySelector('.tfbz-art-glass')?.style.removeProperty('--mx');
    tiltCard = null;
  }
  home.addEventListener('pointermove', event => {
    if (refined || !canTilt.matches || event.pointerType === 'touch') return;
    const card = event.target.closest('.tfbz-poster-card');
    const art = card?.querySelector('.tfbz-depth-art');
    if (!art || !art.contains(event.target)) return resetTilt();
    if (card !== tiltCard) resetTilt();
    tiltCard = card;
    pointer = [event.clientX, event.clientY];
    if (tiltFrame) return;
    tiltFrame = requestAnimationFrame(() => {
      tiltFrame = 0;
      if (!tiltCard || tiltCard !== card) return;
      const bounds = card.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (pointer[0] - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (pointer[1] - bounds.top) / art.offsetHeight));
      card.setAttribute('data-tfbz-tilt', '');
      card.style.setProperty('--rx', ((.5 - y) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((x - .5) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      art.querySelector('.tfbz-art-glass').style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    });
  }, { passive: true });
  home.addEventListener('pointerout', event => {
    if (tiltCard && !tiltCard.contains(event.relatedTarget)) resetTilt();
  }, { passive: true });
  canTilt.addEventListener('change', resetTilt);

  const carousel = home.querySelector('.dh-carw');
  const track = carousel?.querySelector('.dh-track');
  if (!refined && track && 'IntersectionObserver' in window) {
    const visible = new IntersectionObserver(entries => {
      for (const entry of entries) {
        entry.target.toggleAttribute('data-tfbz-current', entry.intersectionRatio > .55);
      }
    }, { root: track, threshold: [.55] });
    Array.from(track.children).forEach(slide => visible.observe(slide));
    // An offscreen hero never runs the ambient zoom compositor animation.
    new IntersectionObserver(([entry]) => {
      carousel.toggleAttribute('data-tfbz-offscreen', !entry.isIntersecting);
    }).observe(carousel);
  }

  if (!refined && carousel && !CSS.supports('animation-timeline: scroll()')) {
    let frame = 0, height = carousel.offsetHeight;
    const updateHero = () => {
      frame = 0;
      const progress = reducedMotion.matches ? 0 : Math.min(1, Math.max(0, window.scrollY / height));
      carousel.style.setProperty('--tfbz-hero-scale', 1 - .05 * progress);
      carousel.style.setProperty('--tfbz-hero-opacity', 1 - progress);
    };
    const queueHero = () => {
      if (!frame) frame = requestAnimationFrame(updateHero);
    };
    addEventListener('scroll', queueHero, { passive: true });
    addEventListener('resize', () => {
      height = carousel.offsetHeight || 1;
      queueHero();
    }, { passive: true });
    reducedMotion.addEventListener('change', queueHero);
    queueHero();
  }

  const city = home.querySelector('.tfbz-city-control select');
  if (city) {
    const cinema = city.closest('[data-tfbz-section="cinemas"]');
    const listing = cinema.querySelector('.tfbz-section-link');
    const localListing = listing.href;
    const key = 'tfbz-home-cinema-city';
    try {
      const stored = localStorage.getItem(key);
      if ([...city.options].some(option => option.value === stored)) city.value = stored;
    } catch { /* The chooser still works when storage is unavailable. */ }
    const updateCity = () => {
      const away = city.value !== 'hyderabad';
      const label = city.selectedOptions[0].textContent;
      cinema.toggleAttribute('data-tfbz-away', away);
      listing.href = away ? 'https://in.bookmyshow.com/explore/movies-' + city.value : localListing;
      listing.setAttribute('aria-label', 'Browse all cinemas in ' + label);
    };
    city.addEventListener('change', () => {
      try { localStorage.setItem(key, city.value); } catch { /* Use the current selection. */ }
      updateCity();
    });
    updateCity();
  }

  const rails = refined ? '.tfbz-poster-shelf, .dh-brands, .dh-yrow, .dh-strow, #tfbz-home-story-grid' : '.tfbz-poster-shelf';
  home.querySelectorAll(rails).forEach(shelf => {
    const section = shelf.closest('section');
    if (!section) return;
    const scroll = (direction) => shelf.scrollBy({
      left: direction * shelf.clientWidth * .88,
      behavior: reducedMotion.matches ? 'instant' : 'smooth',
    });
    if (refined) {
      if (!shelf.hasAttribute('aria-label') && !shelf.hasAttribute('aria-labelledby')) {
        const label = section.getAttribute('aria-labelledby');
        if (label) shelf.setAttribute('aria-labelledby', label);
      }
      shelf.addEventListener('keydown', event => {
        if (event.target !== shelf) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          scroll(event.key === 'ArrowLeft' ? -1 : 1);
        }
      });
    }
    const buttons = ['previous', 'next'].map((direction, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tfbz-shelf-button';
      button.dataset.direction = direction;
      button.setAttribute('aria-label', index ? 'Scroll shelf right' : 'Scroll shelf left');
      button.textContent = index ? '›' : '‹';
      button.addEventListener('click', () => scroll(index ? 1 : -1));
      section.append(button);
      return button;
    });

    let frame = 0;
    const measure = () => {
      frame = 0;
      const remaining = shelf.scrollWidth - shelf.clientWidth;
      if (refined) shelf.tabIndex = remaining > 2 ? 0 : -1;
      const previous = shelf.scrollLeft <= 2;
      const next = shelf.scrollLeft >= remaining - 2;
      // Keep focused controls in place until the user leaves them.
      for (const [i, disabled] of [previous, next].entries()) {
        buttons[i].setAttribute('aria-disabled', String(disabled));
        buttons[i].hidden = disabled && document.activeElement !== buttons[i];
      }
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(measure); };
    shelf.addEventListener('scroll', queue, { passive: true });
    buttons.forEach(button => button.addEventListener('blur', queue));
    if ('ResizeObserver' in window) new ResizeObserver(queue).observe(shelf);
    else addEventListener('resize', queue, { passive: true });
    new MutationObserver(queue).observe(shelf, { childList: true, attributes: true, subtree: true, attributeFilter: ['hidden', 'class'] });
    measure();

    if (refined || hasViewTimeline || !('IntersectionObserver' in window)) return;
    const center = new IntersectionObserver(entries => {
      for (const entry of entries) {
        entry.target.toggleAttribute('data-tfbz-center', touchWidth.matches && entry.isIntersecting);
      }
    }, { root: shelf, rootMargin: '0px -49% 0px -49%' });
    Array.from(shelf.children).forEach(card => center.observe(card));
    touchWidth.addEventListener('change', () => {
      center.disconnect();
      for (const card of shelf.children) {
        card.removeAttribute('data-tfbz-center');
        if (touchWidth.matches) center.observe(card);
      }
    });
  });
})();
