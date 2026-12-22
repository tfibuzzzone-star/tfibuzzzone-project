(() => {
  'use strict';

  const { venues, governmentSource, checked } = window.tbzDirectory;
  const demo = window.tbzDemo;
  const { shows, layouts } = demo;
  const serverDemo = demo.mode === 'server';
  const pageSize = 12;
  const numberFormat = new Intl.NumberFormat('en-IN');
  const venueIndex = venues.map((venue) => ({
    venue,
    search: [
      venue.name, venue.city, venue.area, venue.state, venue.district, venue.address, venue.pin, venue.aliases,
      ...venue.records.flatMap((record) => [record.id, record.name, record.sourceArea, record.sourceCity]),
    ].join(' ').toLowerCase(),
  }));

  const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const holdDuration = demo.holdSeconds * 1000;

  function makeToken() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function element(tag, className, label) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (label) item.textContent = label;
    return item;
  }

  function setup(app) {
    const get = (name) => app.querySelector(`[data-${name}]`);
    const results = get('results');
    const dialog = get('venue-dialog');
    const booking = get('booking');
    let opener = get('open-demo');
    let listingPage = 0;
    let showIndex = 0;
    let selected = new Set();
    let perspectiveSeat;
    let comparisonOpen = false;
    let perspectiveOpen = false;
    let hold;
    let reference = 0;
    let timer;
    let busy = false;
    let ready = !serverDemo;
    let serverUnavailable = new Set();
    let attemptToken;
    const sessionKey = `tbz-demo:${demo.restBase}`;
    const demoSales = shows.map(() => new Set());

    function addSource(facts, href, label) {
      if (!href) return;
      const link = element('a', '', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      facts.append(link);
    }

    function venueDetails(venue) {
      get('venue-title').textContent = venue.name;
      get('venue-location').textContent = [venue.city, venue.state].filter(Boolean).join(', ');
      const facts = get('venue-facts');
      facts.replaceChildren();
      const lines = [venue.statusEvidence || 'Operating status awaiting confirmation'];
      if (venue.district) lines.push(`District · ${venue.district}`);
      else if (venue.area) lines.push(`Directory area · ${venue.area}`);
      if (venue.address) lines.push(`Listed address · ${[venue.address, venue.pin].filter(Boolean).join(', ')}`);
      const [first] = venue.records;
      if (venue.records.length === 1 && !first.screen) {
        if (first.seats) lines.push(`Directory-reported capacity · ${numberFormat.format(first.seats)} seats`);
        lines.push(`Directory ID · ${first.id}`);
      }
      if (venue.screenNote) lines.push(venue.screenNote);
      if (venue.candidate) lines.push(venue.candidate);
      for (const line of lines) facts.append(element('p', '', line));
      if (venue.records.length > 1 || first?.screen) {
        facts.append(element('strong', '', 'Government directory records'));
        const list = element('ul', 'tbz-source-records');
        for (const record of venue.records) {
          const label = record.screen || record.name;
          const seats = record.seats ? ` · ${numberFormat.format(record.seats)} reported seats` : '';
          list.append(element('li', '', `${label} · ${record.id}${seats}`));
        }
        facts.append(list);
      }
      if (first) addSource(facts, governmentSource, 'Central Bureau of Communication directory');
      addSource(facts, venue.source, venue.sourceLabel || 'BookMyShow listing');
      addSource(facts, venue.screenSource, 'Hyderabad Theatres, reported screen details');
      facts.append(element('p', 'tbz-source-date', `Sources checked ${checked}`));
      dialog.showModal();
    }

    function renderDistricts() {
      const state = get('state').value;
      const areas = new Set(venues.filter((venue) => (!state || venue.state === state) && venue.area).map((venue) => venue.area));
      const dropdown = get('district');
      dropdown.replaceChildren(new Option('All areas', ''));
      for (const area of Array.from(areas).sort((a, b) => a.localeCompare(b))) {
        dropdown.add(new Option(area, area));
      }
    }

    function renderVenues() {
      const terms = get('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const state = get('state').value;
      const area = get('district').value;
      const visible = venueIndex.filter(({ venue, search }) => {
        return (!state || venue.state === state) && (!area || venue.area === area) && terms.every((term) => search.includes(term));
      });

      const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
      listingPage = Math.min(listingPage, pageCount - 1);
      const start = listingPage * pageSize;
      get('result-count').textContent = `${numberFormat.format(visible.length)} ${visible.length === 1 ? 'theatre listing' : 'theatre listings'}`;
      get('pagination').hidden = pageCount === 1;
      get('page-label').textContent = `Page ${listingPage + 1} of ${pageCount}`;
      get('previous').disabled = listingPage === 0;
      get('next').disabled = listingPage === pageCount - 1;
      results.replaceChildren();
      if (!visible.length) {
        results.append(element('p', 'tbz-no-results', 'No matching theatres. Try a different name, state or area.'));
      }

      for (const { venue } of visible.slice(start, start + pageSize)) {
        const card = element('button', 'tbz-venue-card');
        card.type = 'button';
        const symbol = element('span', 'tbz-venue-symbol');
        symbol.setAttribute('aria-hidden', 'true');
        const body = element('span', 'tbz-venue-body');
        body.append(
          element('strong', '', venue.name),
          element('span', 'tbz-city', [venue.city || venue.area, venue.state].filter(Boolean).join(', ')),
        );
        const chevron = element('span', 'tbz-card-chevron');
        chevron.setAttribute('aria-hidden', 'true');
        card.append(symbol, body, chevron);
        card.addEventListener('click', () => venueDetails(venue));
        results.append(card);
      }
    }

    function activeShow() {
      return shows[showIndex];
    }

    function unavailable(seat) {
      if (serverDemo) {
        return activeShow().blocked.includes(seat) || (serverUnavailable.has(seat) && !(hold && selected.has(seat)));
      }
      return activeShow().blocked.includes(seat) || demoSales[showIndex].has(seat);
    }

    function message(text = '') {
      get('message').textContent = text;
    }

    function finishHold() {
      clearInterval(timer);
      hold = undefined;
      selected = new Set();
    }

    function updateToken(token) {
      attemptToken = token;
      if (token) sessionStorage.setItem(sessionKey, JSON.stringify({ show: activeShow().id, token }));
      else sessionStorage.removeItem(sessionKey);
    }

    function restoreToken() {
      const saved = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
      if (!saved || !/^[a-f0-9]{64}$/.test(saved.token)) return;
      const index = shows.findIndex((show) => show.id === saved.show);
      if (index >= 0) {
        showIndex = index;
        attemptToken = saved.token;
      }
    }

    async function inventoryRequest(action) {
      const headers = { 'X-WP-Nonce': demo.nonce };
      const options = { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers };
      if (attemptToken) headers['X-TBZ-Hold'] = attemptToken;
      if (action) {
        headers['Content-Type'] = 'application/json';
        options.method = 'POST';
        options.body = JSON.stringify({ action, seats: Array.from(selected) });
      }

      const response = await fetch(demo.restBase + activeShow().id, options);
      const payload = await response.json();
      if (!response.ok) {
        const error = new Error(payload.message || 'The demo inventory is unavailable.');
        error.status = response.status;
        throw error;
      }
      return payload;
    }

    function acceptInventory(data) {
      serverUnavailable = new Set(data.unavailable);
      ready = true;
      const attempt = data.attempt;
      if (attempt?.state === 'held') {
        selected = new Set(attempt.seats);
        hold = { expires: Date.now() + (attempt.expiresAt - data.serverNow) * 1000 };
        clearInterval(timer);
        timer = setInterval(updateCountdown, 250);
        return 'Demo hold active. No payment is required.';
      }

      if (attemptToken) updateToken(undefined);
      if (attempt?.state === 'confirmed') {
        finishHold();
        return `Demo booking confirmed · ${attempt.reference}`;
      }
      if (attempt?.state === 'reset') {
        finishHold();
        return 'This demo booking was reset. Choose your seats again.';
      }
      if (attempt?.state === 'released') {
        finishHold();
        return 'Demo hold released.';
      }
      if (attempt?.state === 'expired') {
        finishHold();
        return 'Your demo hold expired. Unclaimed seats are available again.';
      }
      if (hold) finishHold();
      selected = new Set(Array.from(selected).filter((seat) => !unavailable(seat)));
      return '';
    }

    async function updateServer(action, note = '') {
      if (busy) return false;
      busy = true;
      if (!action) ready = false;
      get('refresh').disabled = true;
      renderShow();
      try {
        const result = acceptInventory(await inventoryRequest(action));
        message(result || note);
        return true;
      } catch (error) {
        // After a failed write, read the same attempt before offering another hold.
        if (action) {
          try {
            const recovered = acceptInventory(await inventoryRequest());
            message(recovered || error.message);
            return Boolean(recovered);
          } catch {
            ready = false;
          }
        }
        message('Demo availability could not be checked. Refresh to recover your selection.');
        return false;
      } finally {
        busy = false;
        get('refresh').disabled = false;
        renderShow();
      }
    }

    function expireHold() {
      if (!hold || Date.now() < hold.expires) return false;
      finishHold();
      const note = 'Your demo hold expired. Unclaimed seats are available again.';
      message(note);
      if (serverDemo && !busy) void updateServer(undefined, note);
      return true;
    }

    function updateCountdown() {
      if (expireHold()) {
        renderShow();
        return;
      }
      const seconds = Math.max(0, Math.ceil((hold.expires - Date.now()) / 1000));
      get('countdown').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    }

    function paintPerspective(figure, seat) {
      const layout = layouts[activeShow().layout];
      const key = activeShow().id + ':' + seat;
      if (key === figure.dataset.seatViewKey) return;
      figure.dataset.seatViewKey = key;
      figure.querySelector('[data-view-title]').textContent = `View from seat ${seat} · ${layout.screen}`;
      const row = layout.rows.findIndex((name) => seat.startsWith(name));
      const columns = layout.groups.flat();
      const column = columns.indexOf(Number(seat.slice(layout.rows[row].length)));
      const depth = row === 0 ? 'Front row' : row === layout.rows.length - 1 ? 'Back row' : 'Middle rows';
      const side = column < columns.length / 3 ? 'left side' : column >= columns.length * 2 / 3 ? 'right side' : 'near the centre';
      const canvas = figure.querySelector('[data-view-canvas]');
      canvas.hidden = !window.tbzDrawSeatView?.(canvas, layout, seat);
      figure.querySelector('[data-view-description]').textContent = `${depth}, ${side}, facing the screen.`;
    }

    function renderPerspective() {
      if (!selected.has(perspectiveSeat)) perspectiveSeat = selected.values().next().value;
      const viewToggle = get('view-toggle');
      viewToggle.disabled = !perspectiveSeat;
      if (!perspectiveSeat) perspectiveOpen = false;
      viewToggle.setAttribute('aria-expanded', String(perspectiveOpen));
      viewToggle.textContent = perspectiveOpen ? 'Hide seat view' : 'View from seat';
      get('seat-view').hidden = !perspectiveOpen;
      if (!perspectiveOpen) {
        comparisonOpen = false;
        return;
      }

      paintPerspective(get('primary-view'), perspectiveSeat);
      const compare = get('compare');
      const alternatives = [...selected].filter((seat) => seat !== perspectiveSeat);
      if (!alternatives.length) comparisonOpen = false;
      compare.hidden = !alternatives.length;
      compare.textContent = comparisonOpen ? 'Hide comparison' : 'Compare two seats';
      compare.setAttribute('aria-expanded', String(comparisonOpen));
      get('view-grid').classList.toggle('tbz-comparing', comparisonOpen);
      get('secondary-view').hidden = !comparisonOpen;
      if (!comparisonOpen) return;

      const chooser = get('compare-seat');
      const comparisonSeat = alternatives.includes(chooser.value) ? chooser.value : alternatives[0];
      if (alternatives.join(',') !== chooser.dataset.seats) {
        chooser.replaceChildren(...alternatives.map((seat) => new Option(seat, seat)));
        chooser.dataset.seats = alternatives.join(',');
        chooser.value = comparisonSeat;
      }
      paintPerspective(get('secondary-view'), comparisonSeat);
    }

    function renderSelection() {
      const seats = Array.from(selected).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      get('selection').textContent = seats.length ? seats.join(', ') : 'Choose up to 4 seats.';
      get('total').textContent = currency.format(seats.length * activeShow().price);
      get('hold').disabled = !selected.size || busy || !ready;
      get('hold').hidden = Boolean(hold);
      get('suggest').disabled = Boolean(hold) || busy || !ready;
      get('checkout').hidden = !hold;
      get('confirm').disabled = busy || !ready;
      get('release').disabled = busy || !ready;
      get('reset').disabled = busy || !ready || Boolean(hold);
      for (const seat of get('seat-grid').querySelectorAll('.tbz-seat')) {
        const isSelected = selected.has(seat.dataset.seat);
        seat.setAttribute('aria-pressed', String(isSelected));
        seat.disabled = Boolean(hold) || busy || !ready || unavailable(seat.dataset.seat);
      }
      if (hold) updateCountdown();
      renderPerspective();
    }

    function toggleSeat(seat) {
      if (hold || busy || !ready || unavailable(seat)) return;
      if (!selected.delete(seat)) {
        if (selected.size >= 4) {
          message('Choose up to four seats. Deselect a seat to swap it.');
          return;
        }
        selected.add(seat);
        perspectiveSeat = seat;
      }
      message();
      renderSelection();
    }

    function renderShow() {
      const show = activeShow();
      const layout = layouts[show.layout];
      get('show-info').textContent = `The Last Frame · ${layout.screen} · ${currency.format(show.price)} per seat`;
      Array.from(get('shows').children).forEach((button, index) => {
        button.setAttribute('aria-pressed', String(index === showIndex));
        button.disabled = busy || ((hold || attemptToken) && index !== showIndex);
      });

      const grid = get('seat-grid');
      grid.replaceChildren();
      for (const row of layout.rows) {
        const line = element('div', 'tbz-seat-row');
        if (row === layout.aisleBefore) line.classList.add('tbz-row-aisle');
        line.append(element('span', 'tbz-row-label', row));

        for (const group of layout.groups) {
          const block = element('div', 'tbz-seat-block');
          for (const number of group) {
            const seat = `${row}${number}`;
            const wheelchair = layout.wheelchair.includes(seat);
            const button = element('button', 'tbz-seat', String(number));
            button.type = 'button';
            button.dataset.seat = seat;
            if (wheelchair) button.classList.add('tbz-space');
            if (unavailable(seat)) button.classList.add('tbz-unavailable');
            const kind = wheelchair ? 'Wheelchair space' : 'Seat';
            button.setAttribute('aria-label', `${kind} ${seat}${unavailable(seat) ? ', unavailable' : ''}`);
            button.addEventListener('click', () => toggleSeat(seat));
            block.append(button);
          }
          line.append(block);
        }
        grid.append(line);
      }
      renderSelection();
    }

    function findFour() {
      const layout = layouts[activeShow().layout];
      const candidateRows = [...layout.rows.slice(1), layout.rows[0]];
      for (const row of candidateRows) {
        for (const group of layout.groups) {
          for (let index = 0; index <= group.length - 4; index++) {
            const candidate = group.slice(index, index + 4).map((number) => `${row}${number}`);
            if (candidate.every((seat) => !layout.wheelchair.includes(seat) && !unavailable(seat))) {
              selected = new Set(candidate);
              renderSelection();
              message('Four seats together selected.');
              return;
            }
          }
        }
      }
      message('No group of four is available together for this show.');
    }

    shows.forEach((show, index) => {
      const choice = element('button', 'tbz-show');
      const information = element('span', 'tbz-show-info');
      information.append(
        element('strong', '', show.time),
        element('span', '', layouts[show.layout].screen),
      );
      choice.append(information, element('span', 'tbz-show-price', `${currency.format(show.price)} / seat`));
      choice.type = 'button';
      choice.addEventListener('click', () => {
        if (index === showIndex || hold || busy || attemptToken) return;
        showIndex = index;
        selected = new Set();
        serverUnavailable = new Set();
        message();
        if (serverDemo) void updateServer();
        else renderShow();
      });
      get('shows').append(choice);
    });

    function resetResults() {
      listingPage = 0;
      renderVenues();
    }

    get('search').addEventListener('input', resetResults);
    get('district').addEventListener('change', resetResults);
    get('state').addEventListener('change', () => {
      renderDistricts();
      resetResults();
    });
    get('previous').addEventListener('click', () => {
      listingPage -= 1;
      renderVenues();
      results.querySelector('button')?.focus();
    });
    get('next').addEventListener('click', () => {
      listingPage += 1;
      renderVenues();
      results.querySelector('button')?.focus();
    });
    function openDemo(event) {
      opener = event.currentTarget;
      booking.hidden = false;
      renderShow();
      booking.scrollIntoView({ block: 'start' });
      app.querySelector('#tbz-booking-heading').focus({ preventScroll: true });
      if (serverDemo) void updateServer();
    }
    get('open-demo').addEventListener('click', openDemo);
    get('film-demo').addEventListener('click', openDemo);
    get('close-demo').addEventListener('click', () => {
      booking.hidden = true;
      opener.focus();
    });
    get('refresh').addEventListener('click', () => void updateServer());
    if (serverDemo && demo.canReset) {
      get('reset').hidden = false;
      get('reset').addEventListener('click', () => {
        if (!window.confirm(`Clear confirmed test bookings for the ${activeShow().time} show on this draft?`)) return;
        selected.clear();
        void updateServer('reset', 'Demo seats reset for this show. You can book them again.');
      });
    }
    get('suggest').addEventListener('click', findFour);
    get('view-toggle').addEventListener('click', () => {
      perspectiveOpen = !perspectiveOpen;
      renderPerspective();
    });
    get('compare').addEventListener('click', () => {
      comparisonOpen = !comparisonOpen;
      renderPerspective();
    });
    get('compare-seat').addEventListener('change', renderPerspective);
    get('hold').addEventListener('click', async () => {
      if (hold || !ready || busy || !selected.size || Array.from(selected).some(unavailable)) return;
      if (serverDemo) {
        if (!attemptToken) updateToken(makeToken());
        if (await updateServer('hold') && hold) get('confirm').focus();
        return;
      }
      hold = { expires: Date.now() + holdDuration };
      renderShow();
      timer = setInterval(updateCountdown, 250);
      message('Demo hold active. No payment is required.');
      get('confirm').focus();
    });
    get('release').addEventListener('click', async () => {
      if (serverDemo) {
        if (await updateServer('release') && !hold) get('suggest').focus();
        return;
      }
      finishHold();
      renderShow();
      message('Demo hold released.');
      get('suggest').focus();
    });
    get('confirm').addEventListener('click', async () => {
      if (!hold) return;
      if (expireHold()) {
        renderShow();
        return;
      }
      if (serverDemo) {
        if (await updateServer('confirm') && !hold) get('suggest').focus();
        return;
      }
      for (const seat of selected) demoSales[showIndex].add(seat);
      reference += 1;
      finishHold();
      renderShow();
      message(`Demo booking confirmed · TBZ-DEMO-${String(reference).padStart(3, '0')}`);
      get('suggest').focus();
    });
    if (serverDemo) {
      get('refresh').hidden = false;
      restoreToken();
    }
    if (demo.mode === 'locked') {
      get('open-demo').disabled = true;
      get('film-demo').hidden = true;
      get('demo-locked').hidden = false;
    }
    renderDistricts();
    renderVenues();
  }

  for (const app of document.querySelectorAll('[data-tbz-app]')) setup(app);
})();
