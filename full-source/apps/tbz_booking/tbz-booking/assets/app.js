(() => {
  'use strict';

  const root = document.getElementById('tbz-booking');
  const config = window.TBZBooking;
  if (!root || !config) return;

  const make = (tag, className, content) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  };
  const button = (label, className, action) => {
    const element = make('button', className, label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
  };
  const money = (value, currency) => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency, maximumFractionDigits: 2
  }).format(value);
  const showTime = (value) => new Intl.DateTimeFormat('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric',
    minute: '2-digit', timeZone: 'Asia/Kolkata'
  }).format(new Date(value)) + ' IST';
  async function request(path, body) {
    const url = new URL(config.api, window.location.href);
    if (url.searchParams.has('rest_route')) {
      url.searchParams.set('rest_route', url.searchParams.get('rest_route').replace(/\/?$/, '/') + path);
    } else {
      url.pathname = url.pathname.replace(/\/?$/, '/') + path;
    }
    const options = { method: body ? 'POST' : 'GET', credentials: 'same-origin',
      cache: 'no-store', headers: {} };
    if (body) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || 'Unable to reach the booking service.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  const main = make('section', 'tbz-shell');
  const header = make('header', 'tbz-header');
  const brand = make('span', 'tbz-brand', 'TFI BUZZ ZONE');
  const h = make('h2', '', 'Book a cinema seat');
  header.append(brand, h, make('p', '', 'Try a demo booking with sample theatres and seating. No payment or valid ticket is issued.'));
  const status = make('div', 'tbz-status');
  status.setAttribute('role', 'status');
  const body = make('div', 'tbz-body');
  main.append(header, status, body);
  root.replaceChildren(main);

  let shows = [];
  let show;
  let seats = [];
  let selection = new Set();
  let timer;
  let busy = false;
  let loadId = 0;
  const notice = (message) => { status.textContent = message; };
  function heading(text) {
    const title = make('h3', '', text);
    title.tabIndex = -1;
    return title;
  }

  async function start() {
    clearInterval(timer);
    body.replaceChildren();
    notice('Loading shows…');
    try {
      ({ shows } = await request('shows'));
      listShows();
    } catch (e) {
      notice(e.message);
      body.append(button('Retry loading shows', 'tbz-primary', start));
    }
  }

  function listShows(focus = false) {
    loadId++;
    selection = new Set();
    const title = heading('Choose a show');
    const list = make('div', 'tbz-shows');
    for (const item of shows) {
      const card = make('article', 'tbz-card');
      const details = make('div');
      details.append(make('span', 'tbz-location', item.city + ' · ' + item.state),
        make('h4', '', item.title), make('p', '', item.theatre + ' · ' + item.screen),
        make('p', 'tbz-time', showTime(item.time)));
      const select = button('Choose seats', 'tbz-primary', () => openSeats(item));
      select.setAttribute('aria-label', 'Choose seats for ' + item.title + ', ' + item.city + ', ' + showTime(item.time));
      card.append(details, select);
      list.append(card);
    }
    body.replaceChildren(title, list);
    notice(shows.length ? '' : 'No demo shows are available.');
    if (focus) title.focus();
  }

  async function openSeats(item, message = '') {
    show = item;
    selection = new Set();
    const version = ++loadId;
    body.replaceChildren(button('Back to shows', 'tbz-back', () => listShows(true)));
    notice('Loading seat availability…');
    try {
      const result = await request('shows/' + encodeURIComponent(item.id) + '/seats');
      if (version !== loadId) return;
      seats = result.seats;
      drawSeats(result.aisleAfter, message);
    } catch (e) {
      if (version !== loadId) return;
      notice(e.message);
      body.append(button('Retry seat map', 'tbz-primary', () => openSeats(item)));
    }
  }

  function drawSeats(aisle, message) {
    const title = heading('Choose your seats');
    const panel = make('div', 'tbz-panel');
    const info = make('p', 'tbz-detail', show.title + ' · ' + show.theatre + ' · ' + show.screen + ' · ' + showTime(show.time));
    const map = make('div', 'tbz-map');
    map.setAttribute('role', 'group');
    map.setAttribute('aria-label', 'Seat map');
    const rows = new Map();
    const price = money(show.price, show.currency);
    const summary = make('p', 'tbz-summary');
    const next = button('Hold selected seats', 'tbz-primary', holdSeats);
    const seatButtons = [];
    const sync = () => {
      const ids = [...selection];
      summary.textContent = ids.length ? ids.join(', ') + ' · ' + money(ids.length * show.price, show.currency) : 'Select up to 6 seats · ' + price + ' per seat';
      next.disabled = !ids.length || busy;
    };
    for (const seat of seats) {
      if (!rows.has(seat.row)) {
        const row = make('div', 'tbz-row');
        row.append(make('span', 'tbz-row-label', seat.row));
        rows.set(seat.row, row);
        map.append(row);
      }
      const pick = button(String(seat.number), 'tbz-seat', () => {
        if (selection.has(seat.id)) selection.delete(seat.id);
        else if (selection.size < 6) selection.add(seat.id);
        else { notice('You can select up to six seats per booking.'); return; }
        pick.setAttribute('aria-pressed', String(selection.has(seat.id)));
        notice(selection.size + (selection.size === 1 ? ' seat selected.' : ' seats selected.'));
        sync();
      });
      pick.disabled = seat.status !== 'available';
      pick.setAttribute('aria-label', seat.id + ', ' + seat.status);
      pick.setAttribute('aria-pressed', 'false');
      if (Number(seat.number) === Number(aisle) + 1) pick.classList.add('tbz-after-aisle');
      rows.get(seat.row).append(pick);
      seatButtons.push(pick);
    }
    const legend = make('div', 'tbz-legend');
    for (const [name, style] of [['Available', 'free'], ['Selected', 'chosen'], ['Unavailable', 'used']]) {
      const key = make('span', 'tbz-key', name);
      key.prepend(make('i', 'tbz-swatch ' + style));
      legend.append(key);
    }
    const back = button('Back to shows', 'tbz-back', () => listShows(true));
    async function holdSeats() {
      if (busy || !selection.size) return;
      busy = true; sync(); back.disabled = true;
      seatButtons.forEach(b => { b.disabled = true; });
      notice('Holding your seats…');
      try {
        const hold = await request('holds', { showId: show.id, seats: [...selection] });
        checkout(hold);
      } catch (e) {
        busy = false;
        await openSeats(show, /again/i.test(e.message) ? e.message : e.message + ' Please select your seats again.');
      } finally { busy = false; }
    }
    sync();
    panel.append(make('div', 'tbz-screen', 'SCREEN'), map, legend);
    body.replaceChildren(back, title, info, panel, summary, next);
    notice(message);
    title.focus();
  }

  function checkout(hold) {
    const title = heading('Review your demo booking');
    const countdown = make('p', 'tbz-countdown');
    countdown.setAttribute('role', 'timer');
    const confirm = button('Confirm demo booking', 'tbz-primary', async () => {
      if (busy) return;
      busy = true; confirm.disabled = true;
      notice('Confirming your booking…');
      try {
        const result = await request('confirm', { token: hold.token });
        clearInterval(timer);
        const done = heading('Demo booking confirmed');
        const receipt = make('div', 'tbz-receipt');
        receipt.append(make('p', 'tbz-location', 'BOOKING REFERENCE'),
          make('strong', 'tbz-reference', result.reference), make('p', '', show.title + ' · ' + show.theatre),
          make('p', '', showTime(show.time)), make('p', '', 'Seats ' + result.seats.join(', ')));
        body.replaceChildren(done, receipt, button('Browse shows', 'tbz-primary', () => listShows(true)));
        notice('Demo only. No payment was taken.');
        done.focus();
      } catch (e) {
        if (e.status === 409 || e.status === 410 || e.status === 404) {
          clearInterval(timer);
          await openSeats(show, e.message);
        } else { notice(e.message + ' You can retry confirmation.'); confirm.disabled = false; }
      } finally { busy = false; }
    });
    function tick() {
      const seconds = Math.max(0, Math.ceil((Date.parse(hold.expiresAt) - Date.now()) / 1000));
      countdown.textContent = 'Seats held for ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      if (!seconds && !busy) {
        clearInterval(timer);
        openSeats(show, 'The hold expired. Choose your seats again.');
      }
    }
    const detail = make('div', 'tbz-receipt');
    detail.append(make('h4', '', show.title), make('p', '', show.theatre + ' · ' + show.screen),
      make('p', '', showTime(show.time)), make('p', '', 'Seats ' + [...selection].join(', ')),
      make('strong', '', 'Demo total ' + money(selection.size * show.price, show.currency)));
    body.replaceChildren(title, detail, countdown, confirm);
    notice('Your seats are held. Confirm before the timer ends.');
    title.focus();
    tick();
    timer = setInterval(tick, 1000);
  }
  start();
})();
