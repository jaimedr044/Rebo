'use strict';
(() => {
  /* ---------- Data ---------- */

  const KEY = 'rebo.library.v1';
  const OLD_KEY = 'dogear.library.v1'; // the app's first name; its library is carried over
  const SHELVES = [
    { id: 'reading', name: 'Reading now', empty: 'The books you have on the go stand here, with your latest quote beside them.' },
    { id: 'want', name: 'Want to read', empty: 'Heard about a good one? Put it here before you forget the title.' },
    { id: 'read', name: 'Read', empty: 'Finished books stay here with everything you noted in them.' },
  ];
  const shelfName = (id) => SHELVES.find((s) => s.id === id).name;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const text = (v) => (typeof v === 'string' ? v : '');
  const count = (v) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(n, 99999) : null;
  };
  const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  const isCover = (v) => /^(https?:\/\/|data:image\/)/i.test(v);
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  function cleanNote(n) {
    if (!n || !text(n.text).trim()) return null;
    return {
      id: text(n.id) || uid(),
      type: n.type === 'note' ? 'note' : 'quote',
      text: n.text,
      page: count(n.page),
      createdAt: Number(n.createdAt) || Date.now(),
    };
  }

  // Everything entering the library (new, stored or restored) passes through here.
  function cleanBook(b) {
    if (!b || !text(b.title).trim()) return null;
    const pages = count(b.pages);
    const page = count(b.page) || 0;
    return {
      id: text(b.id) || uid(),
      olKey: text(b.olKey),
      title: b.title.trim(),
      author: text(b.author).trim(),
      cover: isCover(text(b.cover)) ? b.cover : '',
      pages,
      page: pages ? Math.min(page, pages) : page,
      status: SHELVES.some((s) => s.id === b.status) ? b.status : 'want',
      rating: Math.min(5, count(b.rating) || 0),
      about: text(b.about),
      started: isDate(b.started) ? b.started : '',
      finished: isDate(b.finished) ? b.finished : '',
      shelvedAt: Number(b.shelvedAt) || Date.now(),
      notes: (Array.isArray(b.notes) ? b.notes : []).map(cleanNote).filter(Boolean),
    };
  }

  function cleanSession(s) {
    const start = Number(s && s.start);
    const seconds = Math.min(86400, Math.floor(Number(s && s.seconds)));
    if (!(start > 0 && start < 8e15) || !(seconds > 0)) return null;
    const end = Number(s.end);
    return {
      id: text(s.id) || uid(), bookId: text(s.bookId), title: text(s.title) || 'Untitled', start, seconds,
      end: end > start + seconds * 1000 && end < 8e15 ? end : start + seconds * 1000, // later than that when paused
      from: count(s.from) || 0, to: count(s.to) || 0,
    };
  }

  const cleanProfile = (p) => ({
    name: text(p && p.name).trim().slice(0, 60),
    place: text(p && p.place).trim().slice(0, 60),
    photo: /^data:image\//i.test(text(p && p.photo)) ? p.photo : '',
    goal: Math.min(600, count(p && p.goal) || 20), // minutes a day
  });

  let books = [];
  let sessions = [];
  let profile = cleanProfile();
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY));
      books = (raw && Array.isArray(raw.books) ? raw.books : []).map(cleanBook).filter(Boolean);
      sessions = (raw && Array.isArray(raw.sessions) ? raw.sessions : []).map(cleanSession).filter(Boolean);
      profile = cleanProfile(raw && raw.profile);
    } catch {
      books = [];
      sessions = [];
      profile = cleanProfile();
    }
  }

  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 2, books, sessions, profile }));
      localStorage.removeItem(OLD_KEY);
      return true;
    } catch {
      toast('Your last change was not saved because this browser’s storage is full. Download a backup, then remove some uploaded pictures.');
      return false;
    }
  }
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); };
  const flush = () => { if (saveTimer) save(); };

  const find = (id) => books.find((b) => b.id === id);

  function move(book, status) {
    if (book.status === status) return;
    const from = book.status;
    book.status = status;
    book.shelvedAt = Date.now();
    if (status === 'reading') {
      if (!book.started) book.started = today();
      // Picking a finished book up again starts it over.
      if (from === 'read') { book.finished = ''; book.page = 0; }
    }
    if (status === 'read') {
      if (from === 'reading' && !book.finished) book.finished = today();
      if (book.pages) book.page = book.pages;
    }
    save();
  }

  /* ---------- DOM helpers ---------- */

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((c) => c != null && c !== false));
    return el;
  }

  const PATHS = {
    plus: 'M12 5v14M5 12h14',
    open: 'M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
    shelf: 'M4 4h4v16H4zM8 6h4v14H8zM13.500 7.200l3.900-1 3.600 13.500-3.900 1z',
    person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.500V12l3 2',
    play: 'M7 4.500l12 7.500-12 7.500z',
    pause: 'M8 5v14M16 5v14',
    stop: 'M6 6h12v12H6z',
    next: 'M9 5l7 7-7 7',
    down: 'M12 4v11M7 10.500l5 5 5-5M4 20h16',
    up: 'M12 16V5M7 9.500l5-5 5 5M4 20h16',
    phone: 'M7 2.500h10v19H7zM11 18.500h2',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2 21 21',
    back: 'M15 5l-7 7 7 7',
    close: 'M6 6l12 12M18 6L6 18',
    star: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.200 9.600l6.100-.800z',
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', PATHS[name]);
    svg.append(p);
    return svg;
  }
  function logo() {
    const t = document.createElement('template');
    t.innerHTML = '<svg class="logo" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="24" fill="#d97706"/><path d="M25 26h15v44H25z" fill="#fffbeb"/><path d="M42 36h14v34H42z" fill="#92400e"/><path d="M66 70 56.200 33.300 69.700 29.700 79.500 66.400z" fill="#fcd9a0"/><rect x="19" y="70" width="64" height="8" rx="2" fill="#431c05"/></svg>';
    return t.content.firstChild;
  }

  const CLOTH = ['#7a2e3a', '#1f5b57', '#34506e', '#5a4636', '#92400e', '#4d5a2a'];
  function cloth(book) {
    let n = 0;
    for (const c of book.title) n = (n * 31 + c.codePointAt(0)) >>> 0;
    return CLOTH[n % CLOTH.length];
  }

  const olCover = (id, size) => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg?default=false`;
  const bigger = (url) => url.replace(/(covers\.openlibrary\.org\/b\/id\/\d+)-M\.jpg/, '$1-L.jpg');

  // A cloth-bound cover with the title is always there; the picture covers it once it loads.
  function cover(book, large) {
    const el = h('div', { class: 'cover', 'data-cover': book.id },
      h('div', { class: 'cloth', 'aria-hidden': 'true', style: `background:${cloth(book)}` },
        h('b', null, book.title), h('i', null, book.author)));
    if (book.cover) {
      const img = h('img', { alt: '', decoding: 'async', loading: large ? 'eager' : 'lazy' });
      let retried = false;
      img.addEventListener('load', () => { if (img.naturalWidth < 10) img.remove(); });
      img.addEventListener('error', () => {
        const small = book.cover;
        if (large && !retried && img.getAttribute('src') !== small) img.src = small;
        else if (!retried && navigator.onLine) { retried = true; setTimeout(() => { img.src = `${small}${small.startsWith('data:') ? '' : '&again'}`; }, 1500); } // a dropped connection
        else img.remove();
      });
      img.src = large ? bigger(book.cover) : book.cover;
      el.append(img);
    }
    return el;
  }

  function segments(label, options, current, pick, key) {
    return h('div', { class: 'segments', role: 'group', 'aria-label': label },
      options.map(([id, name]) => h('button', {
        type: 'button', 'aria-pressed': String(id === current), 'data-k': `${key}-${id}`,
        onclick: () => pick(id),
      }, name)));
  }

  /* ---------- Toasts ---------- */

  const toasts = document.getElementById('toasts');
  let toastTimer = 0;
  function toast(message, action, run) {
    clearTimeout(toastTimer);
    // Modal dialogs make the rest of the page inert, so the message goes inside an open one.
    (document.querySelector('dialog[open]') || document.body).append(toasts);
    const hide = () => toasts.replaceChildren();
    toasts.replaceChildren(h('div', { class: 'toast' }, h('span', null, message),
      action && h('button', { type: 'button', class: 'link', onclick: () => { hide(); run(); } }, action)));
    toastTimer = setTimeout(hide, action ? 8000 : 5000);
  }

  /* ---------- Time ---------- */

  const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const timeKey = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const longDay = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const clockTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const total = (list) => list.reduce((sum, s) => sum + s.seconds, 0);

  function duration(seconds) {
    if (seconds > 0 && seconds < 60) return `${Math.floor(seconds)} sec`;
    const m = Math.floor(seconds / 60);
    if (m < 60) return `${m} min`;
    return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`;
  }
  function clock(seconds) {
    const s = Math.floor(seconds);
    const two = (n) => String(n).padStart(2, '0');
    const h1 = Math.floor(s / 3600);
    return `${h1 ? `${h1}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  }

  /* ---------- Reading timer ---------- */

  // The timer is a pair of timestamps, not a running count, so it stays right
  // while the phone is locked or the app is closed.
  const LIVE_KEY = 'rebo.timer.v1';
  let live = null; // { bookId, startedAt, since, banked }: since is null while paused, banked is in ms

  const spent = () => (live.banked + (live.since ? Math.max(0, Date.now() - live.since) : 0)) / 1000;

  function loadLive() {
    live = null;
    try {
      const t = JSON.parse(localStorage.getItem(LIVE_KEY));
      if (t && find(t.bookId) && t.startedAt > 0) {
        live = { bookId: t.bookId, startedAt: Number(t.startedAt), since: Number(t.since) || null, banked: Math.max(0, Number(t.banked) || 0) };
      }
    } catch { /* no timer */ }
  }
  function saveLive() {
    try {
      if (live) localStorage.setItem(LIVE_KEY, JSON.stringify(live));
      else localStorage.removeItem(LIVE_KEY);
    } catch { toast('The timer is running, but this browser’s storage is full. Keep Rebo open until you finish.'); }
  }

  function startTimer(book) {
    if (live && live.bookId !== book.id) {
      toast(`You’re already timing ${find(live.bookId).title}`, 'Open timer', () => { location.hash = '#/timer'; });
      return;
    }
    if (!live) {
      move(book, 'reading');
      live = { bookId: book.id, startedAt: Date.now(), since: Date.now(), banked: 0 };
      saveLive();
    }
    location.hash = '#/timer';
  }
  function pauseTimer() {
    if (!live || !live.since) return;
    live.banked = spent() * 1000;
    live.since = null;
    saveLive();
  }
  function toggleTimer() {
    if (live.since) pauseTimer();
    else { live.since = Date.now(); saveLive(); }
    render();
  }

  setInterval(() => {
    if (live) for (const el of document.querySelectorAll('[data-clock]')) el.textContent = clock(spent());
  }, 500);

  function timerView() {
    const book = find(live.bookId);
    return h('main', { class: 'timer' },
      h('a', { class: 'back', href: '#/' }, icon('back'), 'Keep it running'),
      cover(book, true),
      h('h1', { tabindex: '-1' }, book.title),
      book.author && h('p', { class: 'by' }, book.author),
      h('p', { class: 'clock', role: 'timer', 'data-clock': true }, clock(spent())),
      h('p', { class: 'by' }, live.since ? `Started at ${clockTime(live.startedAt)}` : 'Paused'),
      h('div', { class: 'timer-actions' },
        h('button', { type: 'button', class: 'btn quiet', 'data-k': 'pause', onclick: toggleTimer }, icon(live.since ? 'pause' : 'play'), live.since ? 'Pause' : 'Resume'),
        h('button', { type: 'button', class: 'btn', onclick: () => { pauseTimer(); render(); openFinish(); } }, icon('stop'), 'Finish')),
      h('button', { type: 'button', class: 'link', onclick: () => { focusComposer = true; location.hash = `#/book/${book.id}`; } }, 'Add a quote or note'),
      h('p', { class: 'hint' }, 'You can lock your phone or close Rebo. The time keeps counting.'));
  }

  function openFinish() {
    const book = find(live.bookId);
    const seconds = Math.max(1, Math.floor(spent()));
    const endedAt = Date.now();
    const shown0 = String(Math.max(1, Math.round(seconds / 60)));
    const minutes = h('input', { class: 'input', type: 'number', min: '1', max: '1440', step: '1', inputmode: 'numeric', required: true, value: shown0 });
    const page = h('input', { class: 'input', type: 'number', min: '0', max: String(book.pages || 99999), step: '1', inputmode: 'numeric', value: book.page || '' });
    const done = h('input', { type: 'checkbox' });
    const dlg = dialog('Save your reading', null, h('form', {
      class: 'form',
      onsubmit: (e) => {
        e.preventDefault();
        const edited = minutes.value !== shown0;
        const secs = edited ? count(minutes.value) * 60 : seconds;
        const before = JSON.stringify(book);
        const from = book.page;
        if (page.value !== '') book.page = Math.min(count(page.value) || 0, book.pages || 99999);
        const s = cleanSession({ bookId: book.id, title: book.title, start: live.startedAt, end: edited ? 0 : endedAt, seconds: secs, from, to: book.page });
        sessions.push(s);
        if (done.checked) move(book, 'read');
        if (!save()) { sessions.pop(); Object.assign(book, JSON.parse(before)); return; }
        live = null;
        saveLive();
        dlg.close();
        location.hash = '#/';
        toast(done.checked ? `Saved ${duration(s.seconds)}. ${book.title} moved to Read` : `Saved ${duration(s.seconds)} of reading`);
      },
    },
    h('p', { class: 'big' }, duration(seconds)),
    h('p', { class: 'by' }, `${book.title}, ${clockTime(live.startedAt)} to ${clockTime(endedAt)}`),
    h('div', { class: 'pair' },
      h('label', { class: 'field' }, h('span', null, 'Minutes read'), minutes),
      h('label', { class: 'field' }, h('span', null, book.pages ? `Page (of ${book.pages})` : 'Page you’re on'), page)),
    h('label', { class: 'check' }, done, 'I finished the book'),
    h('div', { class: 'actions' },
      h('button', {
        type: 'button', class: 'link danger',
        onclick: () => {
          const old = live;
          live = null; saveLive(); dlg.close();
          location.hash = '#/';
          toast('Reading time discarded', 'Undo', () => { if (!live && find(old.bookId)) { live = old; saveLive(); location.hash = '#/timer'; render(); } });
        },
      }, 'Discard'),
      h('button', { type: 'submit', class: 'btn' }, 'Save reading'))));
  }

  // Adds a session by hand, or edits one: for when the timer was forgotten.
  function openSession(s, bookId) {
    const start = s ? s.start : Date.now() - 30 * 60000;
    const choices = books.map((b) => [b.id, b.title]);
    if (s && !find(s.bookId)) choices.unshift([s.bookId, s.title]);
    const pick = s ? s.bookId : bookId || (books.find((b) => b.status === 'reading') || books[0]).id;
    const book = h('select', { class: 'input' }, choices.map(([id, name]) => h('option', { value: id, selected: id === pick }, name)));
    const day = h('input', { class: 'input', type: 'date', required: true, max: today(), value: dayKey(start) });
    const time = h('input', { class: 'input', type: 'time', required: true, value: timeKey(start) });
    const mins0 = String(s ? Math.max(1, Math.round(s.seconds / 60)) : 30);
    const minutes = h('input', { class: 'input', type: 'number', min: '1', max: '1440', step: '1', inputmode: 'numeric', required: true, value: mins0 });
    const err = h('p', { class: 'err', role: 'alert', hidden: true });
    const dlg = dialog(s ? 'Edit reading session' : 'Add a reading session', null, h('form', {
      class: 'form',
      onsubmit: (e) => {
        e.preventDefault();
        const moved = !s || day.value !== dayKey(s.start) || time.value !== timeKey(s.start);
        const at = moved ? new Date(`${day.value}T${time.value}`).getTime() : s.start;
        if (!(at <= Date.now())) { err.textContent = 'That time hasn’t happened yet. Choose an earlier one.'; err.hidden = false; return; }
        const same = s && minutes.value === mins0;
        const next = cleanSession({
          ...(s || {}), bookId: book.value, title: choices.find(([id]) => id === book.value)[1], start: at,
          seconds: same ? s.seconds : count(minutes.value) * 60, end: same && !moved ? s.end : 0,
        });
        const before = sessions;
        sessions = s ? sessions.map((x) => (x.id === s.id ? next : x)) : [...sessions, next];
        if (!save()) { sessions = before; return; }
        dlg.close(); render(); toast(s ? 'Changes saved' : `Added ${duration(next.seconds)} of reading`);
      },
    },
    h('label', { class: 'field' }, h('span', null, 'Book'), book),
    h('div', { class: 'pair' },
      h('label', { class: 'field' }, h('span', null, 'Day'), day),
      h('label', { class: 'field' }, h('span', null, 'Started at'), time)),
    h('label', { class: 'field' }, h('span', null, 'Minutes read'), minutes),
    err,
    h('div', { class: 'actions' },
      s && h('button', {
        type: 'button', class: 'link danger',
        onclick: () => {
          sessions = sessions.filter((x) => x.id !== s.id);
          save(); dlg.close(); render();
          toast('Session deleted', 'Undo', () => { if (!sessions.some((x) => x.id === s.id)) { sessions = [...sessions, s]; save(); render(); } });
        },
      }, 'Delete'),
      h('button', { type: 'submit', class: 'btn' }, s ? 'Save changes' : 'Add session'))));
  }

  function sessionRow(s, showDay) {
    const book = find(s.bookId) || { id: s.bookId, title: s.title, author: '', cover: '' };
    const range = `${clockTime(s.start)} to ${clockTime(s.end)}`;
    const pages = s.to > s.from ? `, pages ${s.from} to ${s.to}` : '';
    return h('li', null, h('button', { type: 'button', class: 'session', onclick: () => openSession(s) },
      !showDay && cover(book),
      h('span', { class: 'what' }, h('b', null, showDay ? longDay(s.start) : book.title), h('span', null, range + pages)),
      h('strong', null, duration(s.seconds))));
  }
  const newestFirst = (list) => [...list].sort((a, b) => b.start - a.start);

  /* ---------- Screens ---------- */

  const app = document.getElementById('app');
  let query = '';
  let tab = 'want'; // the shelf open on the Library screen

  const latestFirst = (id, list) => list.filter((b) => b.status === id).sort((a, b) => b.shelvedAt - a.shelvedAt);
  const percent = (b) => (b.pages ? Math.floor((b.page / b.pages) * 100) : 0);
  const bar = (pct) => h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, pct)}%` }));

  const bookTile = (book) => h('a', { class: 'tile', href: `#/book/${book.id}` },
    cover(book), h('b', null, book.title), h('span', null, book.author));

  function nowTile(book) {
    const timing = live && live.bookId === book.id;
    return h('article', { class: 'now' },
      h('a', { class: 'tile', href: `#/book/${book.id}` },
        cover(book),
        bar(percent(book)),
        h('b', null, book.title),
        h('span', null, book.pages ? `Page ${book.page} of ${book.pages}` : `Page ${book.page}`)),
      h('button', {
        type: 'button', class: 'btn', 'aria-label': timing ? `Open the timer for ${book.title}` : `Start reading ${book.title}`,
        onclick: () => startTimer(book),
      }, icon(timing ? 'clock' : 'play'), timing ? 'Timer' : 'Read'));
  }

  const emptySlot = (s) => h('div', { class: 'empty' },
    h('button', { type: 'button', 'aria-label': `Add a book to ${s.name}`, onclick: () => openAdd(s.id) }, icon('plus')),
    h('p', null, s.empty));

  const heading = (title, id, extra) => h('div', { class: 'heading' }, h('h2', { id }, title), extra);

  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function searchResults(shelf) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const hit = (s) => { const f = fold(s); return words.every((w) => f.includes(w)); };
    const matches = books.filter((b) => hit(`${b.title} ${b.author}`));
    const notes = books.flatMap((b) => [
      ...(hit(b.about) ? [{ b, n: { type: 'about', text: b.about } }] : []),
      ...b.notes.filter((n) => hit(n.text)).map((n) => ({ b, n })),
    ]);
    const mineToo = new Set(books.map((b) => b.olKey));
    const fresh = searchShelf(query, 12).filter((d) => !mineToo.has(d.olKey)).slice(0, 6);
    return [
      matches.length > 0 && h('section', null, heading('Books'), h('div', { class: 'grid' }, matches.map(bookTile))),
      notes.length > 0 && h('section', null, heading('In your notes'),
        h('div', { class: 'found' }, notes.map(({ b, n }) => h('a', { href: `#/book/${b.id}` },
          h('p', null, n.type === 'quote' ? h('mark', { class: 'quote' }, n.text) : n.text),
          h('small', null, n.page ? `${b.title}, page ${n.page}` : b.title))))),
      !matches.length && !notes.length && h('p', { class: 'nothing' }, `Nothing in your library matches “${query.trim()}”.`),
      h('section', null, heading('Add a new book'),
        fresh.length > 0 && h('ul', { class: 'results' }, fresh.map((d) => resultRow(d, () => shelf, (b) => { location.hash = `#/book/${b.id}`; },
          (b) => toast(`Added to ${shelfName(b.status)}`, 'Open', () => { location.hash = `#/book/${b.id}`; })))),
        h('button', { type: 'button', class: 'btn quiet', onclick: () => openAdd(shelf, query.trim()) }, icon('search'), 'Search all books')),
    ].filter(Boolean);
  }

  // A screen with a big title, an Add button and a search that replaces what is below it.
  function screen(title, over, status, body) {
    const area = h('div');
    const fill = () => area.replaceChildren(...(query.trim() ? searchResults(status()) : body()).filter(Boolean));
    fill();
    if (query.trim() && !shelfBooks) loadShelf().then(fill);
    return h('main', { class: 'screen' },
      h('header', { class: 'top' },
        h('div', null, over && h('p', { class: 'over' }, over), h('h1', { tabindex: '-1' }, title)),
        h('button', { type: 'button', class: 'round', 'aria-label': 'Add a book', onclick: () => openAdd(status()) }, icon('plus'))),
      books.length > 0 && h('div', { class: 'search', role: 'search' }, icon('search'),
        h('input', {
          class: 'input', type: 'search', placeholder: 'Search your books and new ones', 'aria-label': 'Search books, quotes and notes',
          value: query, 'data-k': 'search', oninput: (e) => { query = e.target.value; fill(); if (!shelfBooks) loadShelf().then(fill); },
        })),
      area);
  }

  function readingView() {
    if (!books.length) {
      return h('main', { class: 'screen welcome' },
        logo(),
        h('h1', { tabindex: '-1' }, 'Welcome to Rebo'),
        h('p', null, 'Add the book you’re reading now. Time your reading, save the lines you love, and find them all here when you want to remember it.'),
        h('button', { type: 'button', class: 'btn', onclick: () => openAdd('reading') }, 'Add your first book'),
        h('p', { class: 'by' }, 'Moving from another device? Restore a backup from your profile.'));
    }
    return screen('In progress', longDay(Date.now()), () => 'reading', () => {
      const now = latestFirst('reading', books);
      const next = latestFirst('want', books);
      const secs = total(sessions.filter((s) => dayKey(s.start) === today()));
      return [
        h('section', { 'aria-label': 'In progress' }, now.length ? h('div', { class: 'row big-row' }, now.map(nowTile)) : emptySlot(SHELVES[0])),
        h('section', { class: 'today', 'aria-label': 'Today' },
          h('p', null, h('strong', null, secs ? duration(secs) : 'No reading yet'), secs ? ' read today' : ' today'),
          bar((secs / (profile.goal * 60)) * 100),
          h('p', { class: 'by' }, secs >= profile.goal * 60 ? `You reached your ${profile.goal} min goal` : `Your goal is ${profile.goal} min a day`)),
        h('section', { 'aria-labelledby': 'next' },
          heading('Next up', 'next', next.length > 0 && h('a', { class: 'link', href: '#/library', onclick: () => { tab = 'want'; } }, 'See all')),
          next.length ? h('div', { class: 'row' }, next.slice(0, 12).map(bookTile)) : emptySlot(SHELVES[1])),
      ];
    });
  }

  function libraryView() {
    return screen('Library', null, () => tab, () => {
      const list = latestFirst(tab, books);
      const s = SHELVES.find((x) => x.id === tab);
      return [
        segments('Shelf', ['reading', 'want', 'read'].map((id) => [id, `${shelfName(id)} ${books.filter((b) => b.status === id).length}`]), tab, (id) => { tab = id; render(); }, 'lib'),
        h('section', { 'aria-label': s.name }, list.length ? h('div', { class: 'grid' }, list.map(bookTile)) : emptySlot(s)),
      ];
    });
  }

  /* ---------- Profile ---------- */

  let weekBack = 0; // 0 is this week, 1 is last week
  let dayPicked = null;

  function avatar() {
    return profile.photo
      ? h('img', { class: 'avatar', src: profile.photo, alt: '' })
      : h('span', { class: 'avatar', 'aria-hidden': 'true' }, profile.name ? [...profile.name][0].toUpperCase() : icon('person'));
  }

  function weekCard() {
    const now = new Date();
    const monday = now.getDate() - ((now.getDay() + 6) % 7) - weekBack * 7;
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const at = new Date(now.getFullYear(), now.getMonth(), monday + i, 12).getTime();
      const key = dayKey(at);
      return { at, key, secs: total(sessions.filter((s) => dayKey(s.start) === key)) };
    });
    const top = Math.max(profile.goal * 60, ...days.map((d) => d.secs));
    const picked = days.find((d) => d.key === dayPicked);
    const short = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const name = weekBack === 0 ? 'This week' : weekBack === 1 ? 'Last week' : `${short(days[0].at)} to ${short(days[6].at)}`;
    return h('section', { class: 'week', 'aria-label': 'Reading time by day' },
      h('div', { class: 'week-head' },
        h('div', { 'aria-live': 'polite' },
          h('p', { class: 'by' }, picked ? longDay(picked.at) : name),
          h('p', { class: 'big' }, duration(picked ? picked.secs : total(days.flatMap((d) => d.secs ? [{ seconds: d.secs }] : []))))),
        h('div', { class: 'week-nav' },
          h('button', { type: 'button', class: 'plain', 'aria-label': 'Earlier week', 'data-k': 'week-back', onclick: () => { weekBack++; dayPicked = null; render(); } }, icon('back')),
          h('button', { type: 'button', class: 'plain', 'aria-label': 'Later week', 'data-k': 'week-next', disabled: weekBack === 0, onclick: () => { weekBack--; dayPicked = null; render(); } }, icon('next')))),
      h('div', { class: 'bars' },
        h('i', { class: 'goal', style: `bottom:calc(1.75rem + ${(profile.goal * 60 / top) * 6}rem)`, 'aria-hidden': 'true' }),
        days.map((d) => h('button', {
          type: 'button', 'data-k': `day-${d.key}`, 'aria-pressed': String(d === picked), 'aria-label': `${longDay(d.at)}, ${duration(d.secs)}`,
          class: d.key === today() ? 'is-today' : '', onclick: () => { dayPicked = d === picked ? null : d.key; render(); },
        }, h('span', { class: 'track' }, d.secs > 0 && h('i', { style: `height:${Math.max(4, (d.secs / top) * 100)}%` })),
        h('span', null, new Date(d.at).toLocaleDateString(undefined, { weekday: 'narrow' }))))),
      h('p', { class: 'by goal-key' }, `Your goal, ${profile.goal} min a day`));
  }

  function profileView() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { restore(file.files[0]); file.value = ''; } });
    const stat = (label, value) => h('div', null, h('dt', null, label), h('dd', null, value));
    const row = (name, label, act) => {
      const inside = [icon(name), h('span', null, label), icon('next')];
      return h('li', null, typeof act === 'string' ? h('a', { href: act }, inside) : h('button', { type: 'button', onclick: act }, inside));
    };
    const secs = total(sessions);
    return h('main', { class: 'screen profile' },
      h('header', { class: 'top' }, h('h1', { tabindex: '-1' }, 'Profile')),
      h('div', { class: 'me' }, avatar(),
        h('div', null,
          h('h2', null, profile.name || 'Your name'),
          profile.place && h('p', { class: 'by' }, profile.place),
          h('button', { type: 'button', class: 'chip', onclick: openProfile }, 'Edit profile'))),
      h('dl', { class: 'strip' },
        stat('Books read', String(books.filter((b) => b.status === 'read').length)),
        stat('Time read', duration(secs)),
        stat('Quotes and notes', String(books.reduce((n, b) => n + b.notes.length, 0)))),
      weekCard(),
      h('ul', { class: 'rows' },
        row('clock', 'Reading history', '#/history'),
        books.length > 0 && row('down', 'Download a backup', backup),
        row('up', 'Restore a backup', () => file.click()),
        installPrompt && row('phone', 'Install app', install)), file,
      h('p', { class: 'hint' }, 'Your books and profile are saved in this browser, on this device. Nobody else can see them.'),
      // iPhone and iPad have no install button, and the installed app starts with its own library.
      navigator.standalone === false && isSecureContext && h('p', { class: 'hint' }, 'To install on this device, tap Share, then Add to Home Screen. Do it before adding books: the installed app keeps its own library.'));
  }

  function openProfile() {
    let photo = profile.photo;
    const holder = h('div');
    const drop = h('button', { type: 'button', class: 'link', onclick: () => { photo = ''; draw(); } }, 'Remove photo');
    const draw = () => {
      holder.replaceChildren(photo ? h('img', { class: 'avatar', src: photo, alt: '' }) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, icon('person')));
      drop.hidden = !photo;
    };
    const err = h('p', { class: 'err', role: 'alert', hidden: true });
    const file = h('input', {
      type: 'file', accept: 'image/*', 'aria-label': 'Choose a photo',
      onchange: async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try { photo = await shrink(f, 400, 400); err.hidden = true; draw(); }
        catch { err.textContent = 'That file couldn’t be opened as a picture. Try a JPG or PNG.'; err.hidden = false; }
      },
    });
    const name = h('input', { class: 'input', maxlength: '60', autocomplete: 'given-name', value: profile.name });
    const place = h('input', { class: 'input', maxlength: '60', value: profile.place });
    const goal = h('input', { class: 'input', type: 'number', min: '1', max: '600', step: '1', inputmode: 'numeric', required: true, value: profile.goal });
    draw();
    const dlg = dialog('Edit profile', null, h('form', {
      class: 'form',
      onsubmit: (e) => {
        e.preventDefault();
        const old = profile;
        profile = cleanProfile({ name: name.value, place: place.value, goal: goal.value, photo });
        if (!save()) { profile = old; return; }
        dlg.close(); render(); toast('Profile saved');
      },
    },
    h('div', { class: 'photopick' }, holder, h('div', null, h('span', { class: 'btn quiet file' }, 'Choose a photo', file), h('div', null, drop))),
    h('label', { class: 'field' }, h('span', null, 'Name'), name),
    h('label', { class: 'field' }, h('span', null, 'Where you live (optional)'), place),
    h('label', { class: 'field' }, h('span', null, 'Daily reading goal, in minutes'), goal),
    err,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: () => dlg.close() }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn' }, 'Save profile'))));
  }

  function historyView() {
    const days = new Map();
    for (const s of newestFirst(sessions)) {
      const k = dayKey(s.start);
      if (!days.has(k)) days.set(k, []);
      days.get(k).push(s);
    }
    return h('main', { class: 'screen' },
      h('a', { class: 'back', href: '#/profile' }, icon('back'), 'Profile'),
      h('header', { class: 'top' }, h('h1', { tabindex: '-1' }, 'Reading history'),
        books.length > 0 && h('button', { type: 'button', class: 'round', 'aria-label': 'Add a reading session', onclick: () => openSession(null) }, icon('plus'))),
      days.size === 0
        ? h('p', { class: 'hint' }, books.length ? 'Press Read on a book to start the timer. Every session shows up here with its day and time. Forgot the timer? Add a session with the plus button.' : 'Add a book first, then press Read to time yourself.')
        : [...days.values()].map((list) => h('section', null,
          heading(longDay(list[0].start), null, list.length > 1 && h('span', { class: 'by' }, duration(total(list)))),
          h('ul', { class: 'sessions' }, list.map((s) => sessionRow(s, false))))));
  }

  /* ---------- Tabs and the running timer ---------- */

  const TABS = [
    { page: 'reading', href: '#/', name: 'Reading', icon: 'open' },
    { page: 'library', href: '#/library', name: 'Library', icon: 'shelf' },
    { page: 'profile', href: '#/profile', name: 'Profile', icon: 'person' },
  ];
  function chrome(current) {
    const book = live && find(live.bookId);
    return h('div', { class: 'chrome' },
      book && h('div', { class: 'mini' },
        h('a', { href: '#/timer', 'aria-label': `Open the timer for ${book.title}` }, cover(book), h('b', null, book.title), h('span', { 'data-clock': true }, clock(spent()))),
        h('button', { type: 'button', class: 'plain', 'data-k': 'mini-pause', 'aria-label': live.since ? 'Pause the timer' : 'Resume the timer', onclick: toggleTimer }, icon(live.since ? 'pause' : 'play'))),
      h('nav', { class: 'tabs', 'aria-label': 'Main' },
        h('span', { class: 'brand' }, logo(), 'Rebo'),
        TABS.map((t) => h('a', { href: t.href, 'data-k': `tab-${t.page}`, 'aria-current': t.page === current ? 'page' : null, onclick: () => { query = ''; if (t.page === current) render(); } }, icon(t.icon), t.name))));
  }

  /* ---------- Install ---------- */

  let installPrompt = null;
  async function install() {
    const p = installPrompt;
    if (!p) return;
    installPrompt = null; // the browser lets each prompt be used once
    try { await p.prompt(); } catch { /* it will offer again later */ }
    redrawProfile();
  }
  const redrawProfile = () => { if (shown && shown.page === 'profile' && !document.querySelector('dialog[open]')) render(); };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; redrawProfile(); });
  addEventListener('appinstalled', () => { installPrompt = null; redrawProfile(); toast('Rebo is installed'); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {}); // without it the app still works online
  }

  /* ---------- Backup ---------- */

  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 2, books, sessions, profile }, null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: `rebo-backup-${today()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function restore(file) {
    if (!file) return;
    let incoming;
    let raw;
    try {
      raw = JSON.parse(await file.text());
      if (!Array.isArray(raw.books)) throw new Error('not a backup');
      incoming = raw.books.map(cleanBook).filter(Boolean);
    } catch {
      toast('That file isn’t a Rebo backup. Choose a file named rebo-backup.');
      return;
    }
    // Adds what is missing and never overwrites what is already here.
    const before = JSON.stringify({ books, sessions, profile });
    let newBooks = 0;
    let newNotes = 0;
    for (const b of incoming) {
      const mine = find(b.id);
      if (!mine) { books.push(b); newBooks++; continue; }
      for (const n of b.notes) if (!mine.notes.some((m) => m.id === n.id)) { mine.notes.push(n); newNotes++; }
    }
    const newSessions = (Array.isArray(raw.sessions) ? raw.sessions : []).map(cleanSession).filter((x) => x && !sessions.some((y) => y.id === x.id));
    sessions = [...sessions, ...newSessions];
    const theirs = cleanProfile(raw.profile);
    const takeProfile = !profile.name && !profile.photo && (theirs.name || theirs.photo);
    if (takeProfile) profile = theirs;
    if (!save()) { ({ books, sessions, profile } = JSON.parse(before)); return; }
    render();
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const got = [newBooks && plural(newBooks, 'book'), newNotes && plural(newNotes, 'missing note'), newSessions.length && plural(newSessions.length, 'reading session'), takeProfile && 'your profile'].filter(Boolean);
    toast(got.length ? `Restored ${got.join(', ')}` : 'Everything in that backup is already here');
  }

  /* ---------- One book ---------- */

  const drafts = new Map(); // unsaved composer text, kept while moving around the app
  let focusComposer = false;
  let editing = null;
  let noteFilter = 'all';
  let noteSort = 'new';

  const draftOf = (id) => {
    if (!drafts.has(id)) drafts.set(id, { type: 'quote', text: '', page: '' });
    return drafts.get(id);
  };

  function noteForm({ draft, key, submitLabel, onsave, oncancel }) {
    const area = h('textarea', {
      class: 'input', rows: '3', 'data-k': `${key}-text`, 'aria-label': 'Text', value: draft.text,
      oninput: () => { draft.text = area.value; area.setCustomValidity(''); },
      onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } },
    });
    const submit = h('button', { type: 'submit', class: 'btn' });
    const toggleBox = h('div');
    const sync = () => {
      const quote = draft.type === 'quote';
      area.classList.toggle('as-quote', quote);
      area.placeholder = quote ? 'Copy the line you want to keep' : 'What do you want to remember?';
      submit.textContent = submitLabel(draft.type);
      toggleBox.replaceChildren(segments('Kind', [['quote', 'Quote'], ['note', 'Note']], draft.type, (t) => {
        draft.type = t; sync(); area.focus();
      }, key));
    };
    const form = h('form', {
      class: 'composer',
      onsubmit: (e) => {
        e.preventDefault();
        if (!draft.text.trim()) {
          area.setCustomValidity('Write something first.');
          area.reportValidity();
          return;
        }
        onsave({ type: draft.type, text: draft.text.trim(), page: count(draft.page) });
      },
    }, toggleBox, area,
    h('div', { class: 'row' },
      h('label', null, 'Page', h('input', {
        class: 'input', type: 'number', min: '1', max: '99999', step: '1', inputmode: 'numeric', value: draft.page, 'data-k': `${key}-page`,
        oninput: (e) => { draft.page = e.target.value; },
      })),
      oncancel && h('button', { type: 'button', class: 'link', onclick: oncancel }, 'Cancel'),
      submit));
    sync();
    return form;
  }

  function entry(book, n) {
    if (editing && editing.id === n.id) {
      return h('li', { class: 'entry' }, noteForm({
        draft: editing, key: 'edit', submitLabel: () => 'Save changes',
        onsave: (v) => { Object.assign(n, v); editing = null; if (save()) toast('Changes saved'); render(); },
        oncancel: () => { editing = null; render(); },
      }));
    }
    const when = new Date(n.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const kind = n.type === 'quote' ? 'quote' : 'note';
    return h('li', { class: 'entry' },
      h('p', { class: 'words' }, n.type === 'quote' ? h('mark', { class: 'quote' }, n.text) : n.text),
      h('div', { class: 'meta' },
        h('span', null, n.page ? `Page ${n.page}, saved ${when}` : `Saved ${when}`),
        h('button', { type: 'button', class: 'link', 'aria-label': `Copy ${kind}`, onclick: () => copy(book, n) }, 'Copy'),
        h('button', {
          type: 'button', class: 'link', 'aria-label': `Edit ${kind}`,
          onclick: () => { editing = { id: n.id, type: n.type, text: n.text, page: n.page || '' }; render(); focusKey('edit-text'); },
        }, 'Edit'),
        h('button', {
          type: 'button', class: 'link danger', 'aria-label': `Delete ${kind}`,
          onclick: () => {
            const at = book.notes.indexOf(n);
            book.notes.splice(at, 1);
            save(); render();
            toast(n.type === 'quote' ? 'Quote deleted' : 'Note deleted', 'Undo', () => {
              const b = find(book.id);
              if (!b || b.notes.some((m) => m.id === n.id)) return;
              b.notes.splice(at, 0, n);
              save(); render();
            });
          },
        }, 'Delete')));
  }

  async function copy(book, n) {
    const out = n.type === 'quote'
      ? `“${n.text}”\n${[book.title, book.author, n.page && `page ${n.page}`].filter(Boolean).join(', ')}`
      : n.text;
    let ok = false;
    try {
      await navigator.clipboard.writeText(out);
      ok = true;
    } catch { // no clipboard access outside https, so use the older way
      const box = h('textarea', { class: 'sr', readonly: true, value: out });
      const back = document.activeElement;
      document.body.append(box);
      box.select();
      try { ok = document.execCommand('copy'); } catch { /* reported below */ }
      box.remove();
      if (back) back.focus({ preventScroll: true });
    }
    toast(ok ? 'Copied' : 'This browser blocked copying. Select the text and copy it instead.');
  }

  function bookView(book) {
    const draft = draftOf(book.id);
    const set = (k, v) => { book[k] = v; save(); render(); };

    const pageBox = (k, label) => h('input', {
      class: 'input', type: 'number', min: '0', max: '99999', step: '1', inputmode: 'numeric', 'aria-label': label, 'data-k': k,
      value: book[k] || (k === 'page' ? 0 : ''),
      onchange: (e) => {
        book[k] = count(e.target.value) || (k === 'page' ? 0 : null);
        if (book.pages && book.page > book.pages) book.page = book.pages;
        save(); drawProgress();
      },
    });
    // Updated in place: a full redraw here would swallow the click that moved focus away.
    const pageNow = pageBox('page', 'Current page');
    const pageAll = pageBox('pages', 'Total pages');
    const progress = h('div', { class: 'meter' });
    const drawProgress = () => {
      pageNow.value = book.page;
      pageAll.value = book.pages || '';
      progress.hidden = !book.pages;
      if (!book.pages) return;
      const pct = (book.page / book.pages) * 100;
      progress.replaceChildren(bar(pct), `${Math.floor(pct)}% read`);
    };
    drawProgress();
    const dateBox = (k, label) => h('label', { class: 'field' }, h('span', null, label),
      h('input', { class: 'input', type: 'date', value: book[k], 'data-k': k, onchange: (e) => { book[k] = e.target.value; save(); } }));

    const about = h('textarea', {
      class: 'input', rows: '3', id: 'about', 'data-k': 'about', value: book.about,
      placeholder: 'The story or the main idea, in your own words. It saves as you type.',
      oninput: () => { book.about = about.value; saveSoon(); },
    });

    let list = book.notes.filter((n) => noteFilter === 'all' || n.type === noteFilter);
    list = noteSort === 'page'
      ? list.sort((a, b) => (a.page || Infinity) - (b.page || Infinity) || a.createdAt - b.createdAt)
      : list.sort((a, b) => b.createdAt - a.createdAt);
    const chooser = (label, key, options, current, pick) => h('select', { class: 'input', 'aria-label': label, 'data-k': key, onchange: (e) => pick(e.target.value) },
      options.map(([v, name]) => h('option', { value: v, selected: v === current }, name)));

    const mine = newestFirst(sessions.filter((s) => s.bookId === book.id));
    const timing = live && live.bookId === book.id;
    const home = book.status === 'reading' ? ['#/', 'Reading'] : ['#/library', 'Library'];
    const stat = (label, value) => h('div', null, h('dt', null, label), h('dd', null, value));

    return h('main', { class: 'screen detail' },
      h('a', { class: 'back', href: home[0] }, icon('back'), home[1]),
      h('header', { class: 'book-head' },
        cover(book, true),
        h('div', null,
          h('h1', { tabindex: '-1' }, book.title),
          book.author && h('p', { class: 'by' }, book.author),
          h('p', { class: 'badge' }, shelfName(book.status)),
          book.status !== 'read' && h('button', { type: 'button', class: 'btn', onclick: () => startTimer(book) },
            icon(timing ? 'clock' : 'play'), timing ? 'Open timer' : 'Start reading'))),
      h('dl', { class: 'strip' },
        stat('Length', book.pages ? `${book.pages} pages` : 'Not set'),
        stat('Time read', mine.length ? duration(total(mine)) : '0 min'),
        stat('Sessions', String(mine.length))),
      h('section', null, h('h2', null, 'Shelf'),
        segments('Shelf', SHELVES.map((s) => [s.id, s.name]), book.status, (id) => {
          if (id === book.status) return;
          move(book, id); render(); toast(`Moved to ${shelfName(id)}`);
        }, 'shelf')),
      book.status === 'reading' && h('section', null, h('h2', null, 'Where you are'),
        h('div', { class: 'pages' }, 'Page', pageNow, 'of', pageAll,
          h('button', { type: 'button', class: 'link', onclick: () => { move(book, 'read'); render(); toast('Finished. Moved to Read'); } }, 'I finished it')),
        progress),
      book.status === 'read' && h('section', null, h('h2', null, 'Your rating'),
        h('div', { class: 'stars', role: 'group', 'aria-label': 'Your rating' }, [1, 2, 3, 4, 5].map((n) => h('button', {
          type: 'button', class: n <= book.rating ? 'on' : '', 'aria-pressed': String(n === book.rating), 'data-k': `star-${n}`,
          'aria-label': `${n} star${n > 1 ? 's' : ''}`, onclick: () => set('rating', n === book.rating ? 0 : n),
        }, icon('star'))))),
      h('section', null, h('h2', null, h('label', { for: 'about' }, 'What it’s about')), about),
      h('section', { class: 'notes' },
        h('h2', null, 'Highlights and notes'),
        noteForm({
          draft, key: 'new', submitLabel: (t) => (t === 'quote' ? 'Save quote' : 'Save note'),
          onsave: (v) => {
            const n = { id: uid(), createdAt: Date.now(), ...v };
            book.notes.push(n);
            if (!save()) { book.notes.pop(); return; }
            drafts.set(book.id, { type: v.type, text: '', page: '' });
            if (noteFilter !== 'all' && noteFilter !== v.type) noteFilter = 'all';
            render(); focusKey('new-text');
            toast(v.type === 'quote' ? 'Quote saved' : 'Note saved');
          },
        }),
        book.notes.length > 1 && h('div', { class: 'tools' },
          chooser('Show', 'filter', [['all', 'Quotes and notes'], ['quote', 'Quotes only'], ['note', 'Notes only']], noteFilter, (v) => { noteFilter = v; render(); }),
          chooser('Sort', 'sort', [['new', 'Newest first'], ['page', 'In page order']], noteSort, (v) => { noteSort = v; render(); })),
        list.length > 0
          ? h('ul', { class: 'entries' }, list.map((n) => entry(book, n)))
          : h('p', { class: 'hint' }, book.notes.length
            ? `No ${noteFilter === 'quote' ? 'quotes' : 'notes'} in this book yet.`
            : 'Nothing saved from this book yet. Quotes you add show up highlighted, like a marked page.')),
      h('section', null,
        heading('When you read it', null, h('button', { type: 'button', class: 'link', onclick: () => openSession(null, book.id) }, 'Add a session')),
        mine.length ? h('ul', { class: 'sessions' }, mine.slice(0, 5).map((s) => sessionRow(s, true))) : h('p', { class: 'hint' }, 'No reading time yet.'),
        mine.length > 5 && h('a', { class: 'link', href: '#/history' }, 'See all in your history')),
      book.status !== 'want' && h('section', { class: 'pair' }, dateBox('started', 'Started'), book.status === 'read' && dateBox('finished', 'Finished')),
      h('section', { class: 'manage' },
        h('button', { type: 'button', class: 'link', onclick: () => openDetails(book) }, 'Edit details'),
        h('button', { type: 'button', class: 'link danger', onclick: () => removeBook(book) }, 'Remove book')));
  }

  function removeBook(book) {
    const at = books.indexOf(book);
    if (at < 0) return;
    const wasLive = live && live.bookId === book.id ? live : null;
    books.splice(at, 1);
    if (wasLive) { live = null; saveLive(); }
    save();
    location.hash = book.status === 'reading' ? '#/' : '#/library';
    toast(`Removed ${book.title}`, 'Undo', () => {
      if (find(book.id)) return;
      books.splice(at, 0, book);
      if (wasLive && !live) { live = wasLive; saveLive(); }
      save(); render();
    });
  }

  /* ---------- Dialogs ---------- */

  // The part of the screen the keyboard leaves free. On phones, dialogs fill exactly that.
  function fitScreen() {
    const v = window.visualViewport;
    if (!v || v.scale > 1.01) return; // zoomed in by hand: leave the layout alone
    const root = document.documentElement;
    root.style.setProperty('--seen-top', `${Math.max(0, v.offsetTop)}px`);
    root.style.setProperty('--seen-height', `${v.height}px`);
    root.classList.toggle('short', v.height < 400);
    const at = document.activeElement;
    if (at && at.matches('input, textarea') && at.closest('.dlg-body')) at.scrollIntoView({ block: 'nearest' });
  }
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', fitScreen);
    visualViewport.addEventListener('scroll', fitScreen);
  }

  function dialog(title, head, body) {
    const dlg = h('dialog', { 'aria-label': title },
      h('div', { class: 'dlg-head' },
        h('div', { class: 'dlg-title' }, h('h2', null, title),
          h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => dlg.close() }, icon('close'))),
        head),
      h('div', { class: 'dlg-body' }, body));
    let downOutside = false;
    dlg.addEventListener('pointerdown', (e) => { downOutside = e.target === dlg; });
    dlg.addEventListener('click', (e) => { if (e.target === dlg && downOutside) dlg.close(); });
    // Clean up at once: the browser may deliver the close event late.
    const cleanup = () => { if (dlg.contains(toasts)) document.body.append(toasts); dlg.remove(); };
    dlg.close = () => { HTMLDialogElement.prototype.close.call(dlg); cleanup(); };
    dlg.addEventListener('close', cleanup);
    document.body.append(dlg);
    fitScreen();
    dlg.showModal();
    return dlg;
  }

  // Shrinks an uploaded picture so hundreds of them fit in browser storage.
  async function shrink(file, maxW = 480, maxH = 720) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
      const c = h('canvas', { width: Math.max(1, Math.round(img.naturalWidth * scale)), height: Math.max(1, Math.round(img.naturalHeight * scale)) });
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function detailsForm(start, submitLabel, onsave, oncancel) {
    let picture = start.cover || '';
    const err = h('p', { class: 'err', role: 'alert', hidden: true });
    const fail = (m) => { err.textContent = m; err.hidden = !m; };
    const title = h('input', { class: 'input', required: true, maxlength: '300', value: start.title || '', oninput: () => { suggest(); preview(); } });
    const author = h('input', { class: 'input', maxlength: '300', value: start.author || '', oninput: () => { suggest(); preview(); } });
    const pages = h('input', { class: 'input', type: 'number', min: '1', max: '99999', step: '1', inputmode: 'numeric', value: start.pages || '' });
    const holder = h('div');
    const drop = h('button', { type: 'button', class: 'link', onclick: () => { picture = ''; guess = null; preview(); } }, 'Remove picture');
    // Typing a title Rebo knows brings its cover, until you choose or remove one yourself.
    let guess = start.suggest && !picture ? '' : null;
    const suggest = () => {
      if (guess === null || picture !== guess) return;
      const who = wordsOf(author.value);
      const match = searchShelf(title.value, 10).find((d) => plain(d.title) === plain(title.value) && who.every((w) => plain(d.author).includes(` ${w}`)));
      picture = guess = match ? match.cover : '';
    };
    const preview = () => {
      holder.replaceChildren(cover({ id: 'preview', title: title.value || 'Title', author: author.value, cover: picture }));
      drop.hidden = !picture;
    };
    const choices = h('div', { class: 'choices', hidden: true });
    const others = h('button', { type: 'button', class: 'link', onclick: showCovers }, start.olKey ? 'See other covers' : 'Find a cover');
    async function editionCovers() {
      const res = await fetch(`https://openlibrary.org${start.olKey}/editions.json?limit=200`, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(String(res.status));
      const { entries } = await res.json();
      // Editions titled like this book come first, which puts its own language on top.
      const same = (e) => (fold(e.title || '').startsWith(fold(start.title)) ? 0 : 1);
      return [...new Set((entries || []).sort((a, b) => same(a) - same(b)).map((e) => (e.covers || [])[0]).filter((c) => c > 0))].slice(0, 40);
    }
    // For books added by hand: covers of the books that match the title and author typed.
    async function titleCovers() {
      const q = `${title.value} ${author.value}`.trim();
      if (!q) return [];
      await loadShelf();
      const near = searchShelf(q, 12);
      const more = await askOnline(q, AbortSignal.timeout(20000)).catch((err) => { if (near.length) return []; throw err; });
      return [...new Set([...near, ...more].map((d) => (d.cover.match(/\/id\/(\d+)-/) || [])[1]).filter(Boolean))].slice(0, 40);
    }
    async function showCovers() {
      others.disabled = true;
      choices.hidden = false;
      choices.replaceChildren(h('p', { class: 'status', role: 'status' }, 'Looking for covers…'));
      try {
        const ids = start.olKey ? await editionCovers() : await titleCovers();
        others.disabled = false;
        if (!ids.length) { choices.replaceChildren(h('p', { class: 'status', role: 'status' }, 'No covers found. You can use your own picture instead.')); return; }
        choices.replaceChildren(...ids.map((id, i) => {
          const pick = h('button', {
            type: 'button', 'aria-label': `Use cover ${i + 1}`,
            onclick: () => { picture = olCover(id, 'M'); guess = null; preview(); holder.scrollIntoView({ block: 'nearest' }); },
          });
          const img = h('img', { alt: '', loading: 'lazy' });
          img.addEventListener('error', () => pick.remove());
          img.addEventListener('load', () => { if (img.naturalWidth < 10) pick.remove(); });
          img.src = olCover(id, 'M');
          pick.append(img);
          return pick;
        }));
      } catch {
        others.disabled = false;
        choices.replaceChildren(h('p', { class: 'status', role: 'status' }, 'The covers didn’t load. Check your connection and try again.'));
      }
    }
    const file = h('input', {
      type: 'file', accept: 'image/*', 'aria-label': 'Choose a cover picture',
      onchange: async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try { picture = await shrink(f); guess = null; fail(''); preview(); }
        catch { fail('That file couldn’t be opened as a picture. Try a JPG or PNG.'); }
      },
    });
    if (start.suggest) loadShelf().then(() => { suggest(); preview(); });
    preview();
    return h('form', {
      class: 'form',
      onsubmit: (e) => {
        e.preventDefault();
        if (!title.value.trim()) { fail('Enter a title.'); title.focus(); return; }
        onsave({ title: title.value.trim(), author: author.value.trim(), pages: count(pages.value), cover: picture });
      },
    },
    h('div', { class: 'coverpick' }, holder, h('div', null, h('span', { class: 'btn quiet file' }, 'Use your own picture', file), h('div', { class: 'coverlinks' }, others, drop))),
    choices,
    h('label', { class: 'field' }, h('span', null, 'Title'), title),
    h('label', { class: 'field' }, h('span', null, 'Author'), author),
    h('label', { class: 'field' }, h('span', null, 'Number of pages'), pages),
    err,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: oncancel }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn' }, submitLabel)));
  }

  function openDetails(book) {
    const dlg = dialog('Edit details', null, detailsForm(book, 'Save changes', (v) => {
      const old = { ...book };
      Object.assign(book, v);
      if (book.pages && book.page > book.pages) book.page = book.pages;
      if (!save()) { Object.assign(book, old); return; }
      dlg.close(); render(); toast('Changes saved');
    }, () => dlg.close()));
  }

  function addBook(data, status) {
    const book = cleanBook({ ...data, status, started: status === 'reading' ? today() : '' });
    if (status === 'read' && book.pages) book.page = book.pages;
    books.push(book);
    if (!save()) { books.pop(); return null; }
    tab = status;
    render();
    return book;
  }

  /* ---------- Finding books ---------- */

  // Rebo carries its own library of popular books (books.js), so finding one works
  // at once and without internet. Open Library is asked for everything else.
  // Each entry: [work number, title, author, cover, pages, year, Spanish title, Spanish cover, other names to search by]
  let shelfBooks = null; // the entries, once loaded, with a searchable text each
  let shelfLoading = null;

  // Lower case, no accents or punctuation, one space before every word.
  const plain = (s) => ` ${fold(s).replace(/['’`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
  const wordsOf = (s) => plain(s).split(' ').filter(Boolean);

  function loadShelf() {
    if (!shelfLoading) {
      shelfLoading = new Promise((done) => {
        const s = h('script', { src: 'books.js' });
        s.addEventListener('load', () => {
          shelfBooks = (window.REBO_BOOKS || []).map((e) => ({ e, title: plain(e[1]), es: e[6] ? plain(e[6]) : '', author: plain(`${e[2]} ${e[8] || ''}`) }));
          delete window.REBO_BOOKS;
          done(shelfBooks);
        });
        s.addEventListener('error', () => { shelfLoading = null; s.remove(); done([]); }); // the online search still works
        document.head.append(s);
      });
    }
    return shelfLoading;
  }

  const inSpanish = /^es\b/i.test(navigator.language || '');
  function fromShelf(b, words) {
    const [key, title, author, art, pages, year, esTitle, esArt] = b.e;
    const hits = (t) => words.filter((w) => t.includes(` ${w}`)).length;
    const es = b.es && (hits(b.es) > hits(b.title) || (inSpanish && hits(b.es) === hits(b.title)));
    return { olKey: `/works/OL${key}W`, title: es ? esTitle : title, author, cover: olCover((es && esArt) || art, 'M'), pages, year };
  }

  // True when two words are the same but for one typing slip (two in long words).
  function nearly(a, b) {
    const most = a.length > 7 ? 2 : a.length > 3 ? 1 : 0;
    if (Math.abs(a.length - b.length) > most) return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (Math.min(...next) > most) return false;
      row = next;
    }
    return row[b.length] <= most;
  }

  // The best matches in Rebo's own library; most-read first when equally good.
  function searchShelf(q, limit) {
    const words = wordsOf(q);
    if (!shelfBooks || !words.length) return [];
    const all = plain(q);
    const rank = (b) => Math.max(...[b.title, b.es].filter(Boolean).map((t) => (t === all ? 3 : t.startsWith(all) ? 2 : words.every((w) => t.includes(` ${w}`)) ? 1 : 0)));
    let hits = shelfBooks.filter((b) => { const t = `${b.title}${b.es}${b.author}`; return words.every((w) => t.includes(` ${w}`)); });
    if (!hits.length) {
      hits = shelfBooks.filter((b) => {
        const t = `${b.title}${b.es}${b.author}`;
        const each = t.split(' ');
        return words.every((w) => t.includes(` ${w}`) || each.some((x) => nearly(w, x)));
      });
    }
    return hits.map((b) => [rank(b), b]).sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, b]) => fromShelf(b, words));
  }

  // Asks Open Library, trying again once if it is busy.
  async function askOnline(q, signal) {
    const isbn = q.replace(/[\s-]/g, '');
    const isIsbn = /^(\d{9}[\dXx]|\d{13})$/.test(isbn);
    const words = q.replace(/[^\p{L}\p{N}'’]+/gu, ' ').trim(); // its search gives ? : * and others a special meaning
    const get = async (query) => {
      const params = new URLSearchParams({
        q: query, limit: '20',
        fields: 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,editions,editions.key,editions.title,editions.cover_i',
      });
      for (let tries = 0; ; tries++) {
        try {
          const res = await fetch(`https://openlibrary.org/search.json?${params}`, { signal });
          if (!res.ok) throw new Error(String(res.status));
          return (await res.json()).docs || [];
        } catch (err) {
          if (signal.aborted || tries) throw err;
          await new Promise((r) => setTimeout(r, 1200));
        }
      }
    };
    if (isIsbn) return (await get(`isbn:${isbn}`)).map((d) => fromDoc(d, ''));
    if (!words) return [];
    let docs = await get(words);
    if (!docs.length) docs = await get(`${words}*`); // the last word may be half typed
    return docs.map((d) => fromDoc(d, q)).filter((d) => d.title);
  }

  // A translated edition is used only when its title fits the search better than the
  // original's, so searching in Spanish gives the Spanish title and cover.
  function fromDoc(d, q) {
    const words = wordsOf(q);
    const score = (t) => words.filter((w) => plain(t || '').includes(w)).length;
    let ed = (d.editions && d.editions.docs && d.editions.docs[0]) || {};
    if (score(ed.title) <= score(d.title)) ed = {};
    const art = ed.cover_i > 0 ? ed.cover_i : d.cover_i;
    return {
      olKey: d.key, title: ed.title || d.title || '', author: (d.author_name || []).slice(0, 2).join(', '),
      cover: art > 0 ? olCover(art, 'M') : '', pages: d.number_of_pages_median, year: d.first_publish_year,
    };
  }

  // One found book, with a button that adds it, or opens it when it is already yours.
  function resultRow(d, shelf, open, added) {
    const slot = h('div');
    const owned = (b) => slot.replaceChildren(h('button', {
      type: 'button', class: 'link', 'aria-label': `Open ${b.title}, on your ${shelfName(b.status)} shelf`,
      onclick: () => open(b),
    }, `In ${shelfName(b.status)}`));
    const have = books.find((b) => b.olKey && b.olKey === d.olKey);
    if (have) owned(have);
    else {
      slot.append(h('button', {
        type: 'button', class: 'btn', 'aria-label': `Add ${d.title}`,
        onclick: () => {
          const book = addBook(d, shelf());
          if (!book) return;
          owned(book);
          if (slot.isConnected) slot.firstChild.focus();
          added(book);
        },
      }, 'Add'));
    }
    return h('li', null, cover({ id: 'result', ...d }),
      h('div', { class: 'what' }, h('b', null, d.title), h('span', null, [d.author, d.year].filter(Boolean).join(', '))), slot);
  }

  function openAdd(status, startQuery = '') {
    let quick = 0;
    let timer = 0;
    let ctrl = null;
    let turn = 0;
    const touch = matchMedia('(pointer: coarse)').matches;
    const shelfBox = h('div');
    const drawShelf = () => shelfBox.replaceChildren(segments('Add to shelf', SHELVES.map((s) => [s.id, s.name]), status, (id) => {
      status = id; drawShelf(); shelfBox.querySelector('[aria-pressed="true"]').focus();
    }, 'add'));
    drawShelf();

    // On a phone the keyboard waits until the box is tapped, so the books are in view first.
    const input = h('input', {
      class: 'input', type: 'search', placeholder: 'Title, author or ISBN', 'aria-label': 'Find a book by title, author or ISBN', autofocus: !touch, value: startQuery,
      enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
      oninput: () => { clearTimeout(quick); quick = setTimeout(lookup, 150); },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(quick); lookup(true); if (touch) input.blur(); } },
    });
    const searchBox = h('div', { class: 'search' }, icon('search'), input);
    const lead = h('h3', { class: 'lead' });
    const results = h('ul', { class: 'results' });
    const message = h('p', { class: 'status', role: 'status' });
    const again = h('button', { type: 'button', class: 'btn quiet', hidden: true, onclick: () => lookup(true) }, 'Try again');
    const byHand = h('div', { class: 'byhand' },
      h('button', { type: 'button', class: 'link', onclick: showForm }, 'Can’t find it? Add it by hand'));
    const parts = [lead, results, message, again, byHand];
    const body = h('div', null, parts);
    const dlg = dialog('Add a book', h('div', null, shelfBox, searchBox), body);
    dlg.addEventListener('close', stop);

    const say = (m, retry) => { message.textContent = m; message.hidden = !m; again.hidden = !retry; };
    const row = (d) => resultRow(d, () => status,
      (b) => { dlg.close(); location.hash = `#/book/${b.id}`; },
      (b) => toast(`Added to ${shelfName(b.status)}`, 'Open', () => { dlg.close(); location.hash = `#/book/${b.id}`; }));
    function stop() { turn++; clearTimeout(quick); clearTimeout(timer); if (ctrl) ctrl.abort(); }

    say('Opening the library…');
    loadShelf().then(() => { if (dlg.isConnected && !searchBox.hidden) lookup(); });

    function showForm() {
      stop();
      searchBox.hidden = true;
      const form = detailsForm({ title: input.value.trim(), suggest: true }, 'Add book', (v) => {
        const book = addBook(v, status);
        if (book) { dlg.close(); toast(`Added to ${shelfName(book.status)}`, 'Open', () => { location.hash = `#/book/${book.id}`; }); }
      }, () => { searchBox.hidden = false; body.replaceChildren(...parts); input.focus(); lookup(); });
      body.replaceChildren(form);
      form.querySelector('input:not([type="file"])').focus();
    }

    // Rebo's own library answers while you type; the online results join below it.
    function lookup(now) {
      stop();
      const mine = turn;
      const q = input.value.trim();
      body.parentElement.scrollTop = 0;
      if (q.length < 2) {
        const popular = (shelfBooks || []).slice(0, 40).map((b) => fromShelf(b, []));
        lead.textContent = 'Popular books';
        lead.hidden = !popular.length;
        results.replaceChildren(...popular.map(row));
        say(popular.length ? 'Search above to find any other book.' : 'Search by title, author or ISBN.');
        return;
      }
      lead.hidden = true;
      const found = searchShelf(q, 30);
      results.replaceChildren(...found.map(row));
      say(found.length ? 'Looking for more online…' : 'Searching…');
      timer = setTimeout(async () => {
        ctrl = new AbortController();
        const mineCtrl = ctrl;
        const slow = setTimeout(() => mineCtrl.abort(), 20000);
        try {
          const seen = new Set(found.map((d) => d.olKey));
          const more = (await askOnline(q, mineCtrl.signal)).filter((d) => !seen.has(d.olKey));
          if (mine !== turn) return;
          results.append(...more.map(row));
          say(results.children.length ? '' : `No books found for “${q}”. Check the spelling, or add it by hand.`);
        } catch {
          if (mine !== turn) return;
          say(found.length ? 'The online search didn’t answer, so these are only the books saved in Rebo.' : 'That book isn’t in Rebo’s own library, and the online search didn’t answer. Check your connection.', true);
        } finally {
          clearTimeout(slow);
        }
      }, now ? 0 : 450);
    }
  }

  /* ---------- Routing ---------- */

  const focusKey = (k) => { const el = app.querySelector(`[data-k="${k}"]`); if (el) el.focus(); return el; };
  const VIEWS = { reading: readingView, library: libraryView, profile: profileView, history: historyView, timer: timerView };
  const NAMES = { library: 'Library', profile: 'Profile', history: 'Reading history', timer: 'Timer' };

  // Works out the screen from the address, falling back to Reading when it no longer exists.
  function route() {
    const [, page = '', id = ''] = location.hash.split('/');
    if (page === 'book') { const book = find(id); return book ? { page, book, key: `book/${id}` } : { page: 'reading', key: 'reading', lost: true }; }
    if (page === 'timer') return live ? { page, book: find(live.bookId), key: page } : { page: 'reading', key: 'reading', lost: true };
    return VIEWS[page] ? { page, key: page } : { page: 'reading', key: 'reading' };
  }

  let shown = null;
  const scrolls = {};

  // Redraws the current screen, keeping keyboard focus and scroll where they were.
  function render() {
    const active = document.activeElement;
    const key = app.contains(active) ? active.getAttribute('data-k') : null;
    const y = scrollY;
    const sideways = [...app.querySelectorAll('.row')].map((r) => r.scrollLeft);
    const r = route();
    if (r.lost) history.replaceState(null, '', '#/');
    const same = shown && shown.key === r.key;
    shown = r;
    const current = r.page === 'book' ? (r.book.status === 'reading' ? 'reading' : 'library') : r.page === 'history' ? 'profile' : r.page;
    app.replaceChildren(r.page === 'book' ? bookView(r.book) : VIEWS[r.page](), ...(r.page === 'timer' ? [] : [chrome(current)]));
    document.body.classList.toggle('has-mini', !!live && r.page !== 'timer');
    document.title = r.page === 'book' ? `${r.book.title} | Rebo` : NAMES[r.page] ? `${NAMES[r.page]} | Rebo` : 'Rebo';
    if (same) app.querySelectorAll('.row').forEach((row, i) => { row.scrollLeft = sideways[i] || 0; });
    scrollTo(0, y);
    if (key) { const el = focusKey(key); if (el) el.focus({ preventScroll: true }); }
  }

  function navigate() {
    const from = shown;
    const to = route();
    if (from && from.key === to.key) { render(); return; }
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (from) scrolls[from.key] = scrollY;
    if (from && from.page === 'book' && find(from.book.id) && from.book.status !== 'reading' && tab !== from.book.status) { tab = from.book.status; scrolls.library = 0; }
    editing = null;
    noteFilter = 'all';
    flush();

    const coverOf = (r) => r && r.book && [...app.querySelectorAll('main [data-cover]')].find((c) => c.dataset.cover === r.book.id);
    const animated = !!(to.book || (from && from.book)) && !!document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let named = coverOf(to);
    const goingBack = !to.book;
    const swap = () => {
      if (named) named.style.viewTransitionName = '';
      render();
      scrollTo(0, goingBack ? scrolls[shown.key] || 0 : 0);
      if (shown.page === 'book' && focusComposer) focusKey('new-text');
      else {
        const back = goingBack ? coverOf(from) : null;
        const link = back && back.closest('a');
        (link || app.querySelector('h1')).focus({ preventScroll: true });
        if (back && animated) { named = back; back.style.viewTransitionName = 'cover'; }
      }
      focusComposer = false;
    };
    if (!animated) { swap(); return; }
    if (named) named.style.viewTransitionName = 'cover';
    const t = document.startViewTransition(swap);
    t.ready.catch(() => {});
    t.finished.catch(() => {}).then(() => { if (named) named.style.viewTransitionName = ''; });
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('hashchange', navigate);
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  // Another tab changed the library: show its version instead of overwriting it later.
  addEventListener('storage', (e) => {
    if (![KEY, LIVE_KEY, null].includes(e.key)) return;
    clearTimeout(saveTimer);
    saveTimer = 0;
    load();
    loadLive();
    render();
  });

  load();
  loadLive();
  render();
  if (navigator.storage && navigator.storage.persist && books.length) navigator.storage.persist().catch(() => {});
})();
