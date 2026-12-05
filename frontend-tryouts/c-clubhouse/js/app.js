/* CedarScholar: shared behaviour for every page.
   - State that makes the site feel alive across pages (joins, requests, RSVPs, ratings, connections,
     notifications, AI quota and saved answers) lives in localStorage under one key, inside try/catch.
   - The shell (top bar, workspace rail, bell, account menu, search, tab bar) is written in each page's HTML;
     this file wires it up and keeps its live parts (workspaces, unread count) in step with the state.
   - Shared pieces (avatars, club cards, the join ladder, "Why this rank", dialogs, toasts) are exported on
     window.CS for the page scripts in js/pages/. Needs js/data.js first. */
(() => {
  'use strict';
  const D = window.CS_DATA;
  const PAGE = document.body.dataset.page || '';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, c = '') => `<svg class="i ${c}" aria-hidden="true" focusable="false"><use href="#i-${n}"></use></svg>`;
  const param = k => new URLSearchParams(location.search).get(k);
  const now = () => Date.now();

  /* ---------- Icons (Lucide paths, the set shadcn/ui uses), injected once as a sprite ---------- */
  const ICONS = {
    home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    clubs: '<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
    book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
    'user-check': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    'search-x': '<path d="m13.5 8.5-5 5"/><path d="m8.5 8.5 5 5"/><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    door: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
    calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    filter: '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    settings: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    building: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z"/>',
    message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>'
  };
  function injectSprite() {
    if ($('#cs-sprite')) return;
    const symbols = Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `<svg id="cs-sprite" class="sprite" aria-hidden="true" focusable="false">${symbols}</svg>`);
  }

  /* ---------- State ---------- */
  const KEY = 'cedarscholar.v2';
  const defaults = () => ({
    ws: 'beirut-ai',
    rel: {},       // clubId -> member | none | pending | asked | invited (overrides the club's starting relationship)
    waits: {},     // clubId -> { at, by, msg }: a join request or invite ask waiting for an answer
    inviter: {},   // clubId -> personId who invited Karim
    fresh: {},     // clubId -> true right after joining: first steps show
    steps: {},     // clubId -> { paper, intro }
    rsvp: {},      // clubId -> true
    ratings: {},   // clubId -> Karim's stars
    conn: Object.fromEntries(D.CONNECTED.map(id => [id, 'connected'])),
    congrats: {},  // "personId:index" -> true
    requests: D.REQUESTS.map(r => r.id),
    members: D.MEMBERS.map(m => ({ ...m })),
    notifs: D.NOTIFS.map(n => ({ ...n })),
    seen: D.NOTIFS.filter(n => !n.unread).map(n => n.id),
    quota: { left: D.QUOTA.left, start: now() - D.QUOTA.usedMinAgo * 60000 },
    saved: { 'beirut-ai:attention': ['summary'] }, // AI answers saved for a workspace: "ws:paper" -> modes
    added: [],     // papers Karim added: { id, ws, title, done }
    retried: {},   // "ws:paper" -> true once a failed paper is indexed again
    theme: 'system',
    signedIn: true,
    email: ''
  });
  let S;
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = defaults(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: changes last for this page */ } }

  /* ---------- Data helpers ---------- */
  const person = id => D.PEOPLE.find(p => p.id === id);
  const me = () => person(D.ME);
  const club = id => D.CLUBS.find(c => c.id === id);
  const paperOf = id => D.PAPERS[id] || (S.added.find(a => a.id === id) && { title: S.added.find(a => a.id === id).title, by: 'Details appear once it is read', year: '', ref: '', abs: '' });
  const where = p => p.abroad ? `Abroad · ${p.city}` : [p.inst, p.city].filter(Boolean).join(' · ');
  const verifiedCount = p => p.ach.filter(a => a.st === 'verified').length;
  const relOf = id => S.rel[id] || club(id).start;           // founder | member | none | pending | asked | invited
  const isIn = id => ['member', 'founder'].includes(relOf(id));
  function stats(c) {                                         // the club's ratings, with Karim's own if he rated it
    const r = S.ratings[c.id];
    return r ? { v: c.v + 1, R: (c.R * c.v + r) / (c.v + 1) } : { v: c.v, R: c.R };
  }
  const fair = c => { const { v, R } = stats(c); return v / (v + D.M) * R + D.M / (v + D.M) * D.C; };
  const f2 = x => (Math.round(x * 100 + 1e-9) / 100).toFixed(2);
  const pct = x => Math.round(x * 100) + '%';
  const ranked = () => D.CLUBS.slice().sort((a, b) => fair(b) - fair(a));
  const rankOf = id => ranked().findIndex(c => c.id === id) + 1;
  function memberCount(c) {
    let n = c.members;
    if (c.start === 'none' && relOf(c.id) === 'member') n++;
    if (c.start === 'member' && relOf(c.id) !== 'member') n--;
    if (c.id === 'cedar-nlp') n += S.members.length - D.MEMBERS.length;
    return n;
  }
  function spaces() {
    const clubs = D.CLUBS.filter(c => isIn(c.id)).map(c => ({ id: c.id, name: c.name, short: c.short, mono: c.mono, col: c.col, kind: 'Club', role: relOf(c.id) === 'founder' ? 'Admin, founder' : 'Member', club: true }));
    return [D.SPACES[0], ...clubs, D.SPACES[1]];
  }
  const space = id => spaces().find(w => w.id === id);
  const curWs = () => space(S.ws) ? S.ws : 'personal';
  function lib(ws) {
    // A paper you add indexes 2 pages every half second (simulated), so it is ready in about 5 seconds
    const added = S.added.filter(a => a.ws === ws).slice().reverse().map(a => {
      const done = a.done ? 20 : Math.min(20, Math.floor((now() - a.at) / 500) * 2);
      return { id: a.id, st: done >= 20 ? 'indexed' : 'indexing', done, total: 20, lists: [], isNew: true, added: true };
    });
    const base = (D.LIB[ws] || []).map(it => S.retried[`${ws}:${it.id}`] ? { ...it, st: 'indexed', isNew: true } : it);
    return [...added, ...base];
  }
  const holders = pid => spaces().filter(w => lib(w.id).some(it => it.id === pid));
  const wsHref = w => (['library', 'paper'].includes(PAGE) || !w.club) ? `library.html?ws=${w.id}` : `club.html?id=${w.id}`;
  function quota() {
    if (S.quota.start && now() - S.quota.start > D.QUOTA.windowMin * 60000) S.quota = { left: D.QUOTA.max, start: null };
    return S.quota;
  }
  function resetAt() {
    const t = new Date((S.quota.start || now()) + D.QUOTA.windowMin * 60000);
    return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  }
  function useQuestion() { const q = quota(); if (!q.start) q.start = now(); q.left = Math.max(0, q.left - 1); }

  /* ---------- Small renderers ---------- */
  const av = (p, size = '') => `<span class="av${size ? ' av-' + size : ''} k-${p.col}" aria-hidden="true">${esc(p.ini)}</span>`;
  const mono = (x, size = '') => `<span class="mono${size ? ' mono-' + size : ''} k-${x.col}" aria-hidden="true">${esc(x.mono)}</span>`;
  const stack = (ids, size = 'xs') => `<span class="stack">${ids.map(id => av(person(id), size)).join('')}</span>`;
  function names(ids, total) {
    const n = ids.map(id => person(id).name), rest = (total ?? n.length) - n.length;
    if (rest > 0) return `${n.join(', ')} and ${rest} other${rest > 1 ? 's' : ''}`;
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : (n[0] || '');
  }
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const verifiedBadge = n => n ? `<span class="badge badge-verified">${ic('shield-check', 'i-sm')} ${n} verified</span>` : '';
  const progress = (v, max, label) => `<div class="progress" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="${max}"><span style="width:${(v / max * 100).toFixed(1)}%"></span></div>`;
  const empty = (icon, title, text, actions = '') => `<div class="empty"><span class="empty-ic">${ic(icon)}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${actions ? `<div class="btn-row center">${actions}</div>` : ''}</div>`;
  const policyBadge = c => { const p = D.POLICY[c.policy]; return `<span class="meta-item">${ic(p.icon, 'i-sm')} ${p.label}</span>`; };
  const relBadge = id => ({
    founder: `<span class="badge badge-k">${ic('shield-check', 'i-sm')} Founder</span>`,
    member: `<span class="badge badge-k">${ic('check', 'i-sm')} Member</span>`,
    pending: `<span class="badge badge-pending">${ic('clock', 'i-sm')} Request sent</span>`,
    asked: `<span class="badge badge-pending">${ic('clock', 'i-sm')} Invite asked</span>`,
    invited: `<span class="badge badge-pending">${ic('mail', 'i-sm')} Invited</span>`
  }[relOf(id)] || '');
  function scoreButton(c, extra = '') {
    const { v } = stats(c);
    return `<button class="score-btn" type="button" data-action="why" data-id="${c.id}" aria-label="Fair score ${f2(fair(c))} from ${plural(v, 'rating')}. Why this rank">${ic('star', 'i-sm star-i')}<strong>${f2(fair(c))}</strong><span class="muted">${plural(v, 'rating')}</span>${extra}${ic('info', 'i-sm muted')}</button>`;
  }
  // A club in a list: the whole card opens the club; the score opens "Why this rank"
  function clubCard(c, o = {}) {
    const r = relOf(c.id), others = c.known.filter(id => id !== D.ME);
    const knowLine = c.id === 'cedar-nlp' ? '' : c.knownCount ? `${stack(others.slice(0, 3))}<span>${esc(names(others.slice(0, 3), c.knownCount))} ${c.knownCount > 1 ? 'are members' : 'is a member'}</span>` : '';
    return `<li class="card club-card k-${c.col}">
      ${o.rank ? `<span class="rank" aria-label="Rank ${o.rank}">${o.rank}</span>` : ''}
      ${mono(c, 'lg')}
      <div class="club-card-body">
        <h3><a class="stretched" href="club.html?id=${c.id}" data-inline="1">${esc(c.name)}</a></h3>
        <p class="meta"><span class="meta-item">${ic('users', 'i-sm')} ${memberCount(c)} members</span>${policyBadge(c)}<span class="meta-item">${ic('calendar', 'i-sm')} ${esc(c.cadence)}</span></p>
        <div class="tags">${relBadge(c.id)}${c.tags.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>
        ${knowLine ? `<p class="know">${knowLine}</p>` : ''}
      </div>
      <div class="club-card-score">${scoreButton(c)}</div>
    </li>`;
  }
  // "Why this rank": draws how much of each score comes from the club's own ratings vs the platform average
  const tryText = (v, R) => { const s = v / (v + D.M); return `${pct(s)} its own ratings, ${pct(1 - s)} platform average: score ${f2(s * R + (1 - s) * D.C)}`; };
  function whyHTML(id, where = 'dialog') {
    const c = club(id), cs = stats(c), tid = `try-${where}`;
    const row = x => {
      const st = stats(x), s = st.v / (st.v + D.M);
      return `<div class="wrow k-${x.col}">
        <div class="wrow-top"><span><strong>${esc(x.short)}</strong> <span class="muted">${plural(st.v, 'rating')}, average ${st.R.toFixed(1)}</span></span><span class="wscore">${f2(fair(x))}</span></div>
        <div class="wbar" role="img" aria-label="${pct(s)} from its own ratings, ${pct(1 - s)} from the platform average"><span style="width:${(s * 100).toFixed(1)}%"></span></div>
        <p class="sm muted">${pct(s)} its own ratings · ${pct(1 - s)} platform average</p>
      </div>`;
    };
    return `<p>Every club starts with ${D.M} stand-in ratings at the platform average, ${D.C}. Each real rating pulls the score toward the club's own average, so one five-star vote can't beat many strong reviews.</p>
      <h3 class="wh">1 rating versus 25 ratings</h3>${row(club('byblos-quantum'))}${row(club('beirut-ai'))}
      ${['beirut-ai', 'byblos-quantum'].includes(id) ? '' : `<h3 class="wh">${esc(c.short)}</h3>${row(c)}`}
      <div class="try"><label for="${tid}">Try it: a club averaging ${cs.R.toFixed(1)} with <strong class="try-v">${cs.v}</strong> ratings</label>
        <input id="${tid}" class="tryv" type="range" min="1" max="60" value="${cs.v}" data-r="${cs.R}">
        <p class="sm try-out" aria-live="polite">${tryText(cs.v, cs.R)}</p></div>
      <p class="sm muted formula">Score = v ÷ (v + ${D.M}) × the club's average + ${D.M} ÷ (v + ${D.M}) × ${D.C}, where v is the number of ratings.</p>`;
  }
  // The join ladder: how joining works for this club's policy, and where Karim is on it
  function ladderSteps(c) {
    const founder = person(c.founder);
    if (c.policy === 'open') return [['Join the club', 'Anyone can join, and you can leave any time.'], ["You're in", 'Sessions, papers and the club’s AI help open at once.']];
    if (c.policy === 'approval') return [['Send a short request', 'Say who you are and why this club.'], [`${founder.name} reviews it`, 'The founder reads each request, usually within 2 days.'], ["You're in", 'The next session and its paper are yours.']];
    const who = S.inviter[c.id] || (S.waits[c.id] && S.waits[c.id].by);
    return [['Ask someone you know there', `You know ${names(c.known)} in this club.`], [who ? `${person(who).name} ${relOf(c.id) === 'invited' ? 'invited you' : 'sends the invite'}` : 'They send you an invite', 'Members invite the people they want to read with.'], ["You're in", 'Accept the invite and the club opens.']];
  }
  function ladderHTML(c) {
    const r = relOf(c.id), stage = { none: 0, pending: 1, asked: 1, invited: 2 }[r] ?? 0;
    return `<ol class="ladder">${ladderSteps(c).map((s, i) => `<li class="${i < stage ? 'done' : i === stage ? 'now' : ''}"><span class="dot">${i < stage ? ic('check', 'i-sm') : i + 1}</span><span><strong>${esc(s[0])}</strong><span class="sm muted">${esc(s[1])}</span></span></li>`).join('')}</ol>`;
  }
  function firstPaper(id) {
    const c = club(id), items = lib(id);
    if (c.session && c.session.paper && items.some(it => it.id === c.session.paper)) return { href: `paper.html?id=${c.session.paper}&ws=${id}`, label: "Open the next session's paper", sub: paperOf(c.session.paper).title };
    return { href: `library.html?ws=${id}`, label: "Browse the club's papers", sub: items.length ? plural(items.length, 'paper') : 'The library is empty for now' };
  }
  function firstStepsHTML(id) {
    const st = S.steps[id] || {}, fp = firstPaper(id);
    const steps = [
      { done: true, t: 'Join the club', d: relOf(id) === 'member' ? 'Done. Welcome in.' : '' },
      { done: !!st.paper, t: fp.label, d: fp.sub, a: `<a class="btn btn-outline btn-sm" href="${fp.href}">Open</a>` },
      { done: !!st.intro, t: 'Introduce yourself', d: 'One line so members know who you are', a: `<button class="btn btn-outline btn-sm" type="button" data-action="intro" data-id="${id}">Write</button>` },
      { lock: true, t: 'Rate the club', d: 'You can rate it after your first session' }
    ];
    const n = steps.filter(s => s.done).length;
    return `<div class="fs-head"><h3>Your first steps</h3><span class="sm muted">${n} of 4 done</span></div>${progress(n, 4, 'First steps done')}
      <ul class="steps">${steps.map(s => `<li class="step${s.done ? ' done' : ''}${s.lock ? ' locked' : ''}"><span class="dot">${s.done ? ic('check', 'i-sm') : s.lock ? ic('lock', 'i-sm') : ''}</span><span class="step-t"><strong>${esc(s.t)}</strong><span class="sm muted">${esc(s.d)}</span></span>${s.done || s.lock ? '' : s.a}</li>`).join('')}</ul>`;
  }
  function sessionHTML(id, o = {}) {
    const c = club(id), s = c.session, r = relOf(id), inClub = isIn(id), host = person(s.host), hosting = s.host === D.ME;
    const going = S.rsvp[id] ? s.going + 1 : s.going, known = s.goingKnown.filter(x => x !== D.ME);
    const goingText = `${S.rsvp[id] ? 'You, ' : ''}${names(known, going - (S.rsvp[id] ? 1 : 0))} ${going > 1 ? 'are' : 'is'} going`;
    const p = D.PAPERS[s.paper], canOpen = inClub && lib(id).some(it => it.id === s.paper);
    const action = !inClub ? `<p class="sm muted">${ic('lock', 'i-sm')} Members can RSVP and get the online link.</p>`
      : hosting ? `<span class="badge badge-k">${ic('user', 'i-sm')} You're hosting</span>`
      : `<button class="btn ${S.rsvp[id] ? 'btn-outline' : o.primary ? 'btn-primary' : 'btn-secondary'}" type="button" data-action="rsvp" data-id="${id}" aria-pressed="${!!S.rsvp[id]}">${S.rsvp[id] ? ic('check', 'i-sm') + ' Going' : "I'm going"}</button>`;
    return `<article class="session card k-${c.col}${o.compact ? ' compact' : ''}">
      <div class="session-top">
        <span class="datebox"><span>${s.day}</span><strong>${s.date}</strong><span>${s.mon}</span></span>
        <div class="session-t">
          ${o.showClub ? `<a class="sm club-link" href="club.html?id=${id}" data-inline="1">${esc(c.name)}</a>` : ''}
          <h3>${esc(s.title)}</h3>
          <p class="sm muted">${s.long} · ${s.time}</p>
        </div>
      </div>
      ${o.compact ? '' : `<ul class="facts">
        <li>${ic('file', 'i-sm')}<span>Focus paper: ${canOpen ? `<a href="paper.html?id=${s.paper}&ws=${id}" data-inline="1">${esc(p.title)}</a>` : esc(p.title)}</span></li>
        <li>${ic('user', 'i-sm')}<span>Host: ${hosting ? 'you' : `<a href="profile.html?id=${host.id}" data-inline="1">${esc(host.name)}</a>`}</span></li>
        ${s.place === 'Online' ? '' : `<li>${ic('pin', 'i-sm')}<span>${esc(s.place)}</span></li>`}
        ${s.online ? `<li>${ic('video', 'i-sm')}<span>${s.place === 'Online' ? 'Online' : 'Online too'}: ${inClub ? 'the link opens 10 minutes before' : 'the link is shared with members'}</span></li>` : ''}
      </ul>`}
      <div class="session-foot"><span class="going">${stack(known)}<span class="sm">${esc(goingText)}</span></span>${action}</div>
    </article>`;
  }

  /* ---------- Dialogs (shadcn Dialog on desktop, Sheet on phone) and toasts (Sonner) ---------- */
  function openDialog(html, cls = '') {
    const d = $('#dlg');
    d.className = `dlg ${cls}`;
    d.innerHTML = `<div class="dlg-body"><button class="icon-btn dlg-x" type="button" data-action="close-dialog" aria-label="Close">${ic('x')}</button>${html}</div>`;
    if (!d.open) d.showModal();
    const f = d.querySelector('[autofocus]');
    if (f) f.focus();
  }
  function closeDialog() { const d = $('#dlg'); if (d && d.open) d.close(); }
  function toast(msg, o = {}) {
    const box = $('#toasts');
    while (box.children.length > 1) box.firstChild.remove();
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span>${esc(msg)}</span>${o.undo ? '<button type="button">Undo</button>' : o.href ? `<a href="${o.href}">${esc(o.label || 'View')}</a>` : ''}`;
    if (o.undo) t.querySelector('button').addEventListener('click', () => { t.remove(); o.undo(); });
    box.append(t);
    setTimeout(() => t.remove(), o.undo ? 6500 : 4500);
  }

  /* ---------- Change -> re-render, keeping focus where it was ---------- */
  const listeners = [];
  function focusKey() {
    const a = document.activeElement;
    if (!a || a === document.body || a.closest('dialog')) return null;
    if (a.dataset.action) return `[data-action="${a.dataset.action}"]${a.dataset.id ? `[data-id="${a.dataset.id}"]` : ''}${a.dataset.n ? `[data-n="${a.dataset.n}"]` : ''}`;
    return a.id ? `#${CSS.escape(a.id)}` : null;
  }
  function commit() {
    save();
    const key = focusKey();
    renderShell();
    listeners.forEach(fn => fn());
    if (key) { const n = $(key); if (n && n !== document.activeElement) n.focus({ preventScroll: true }); }
  }
  // A page registers its render here; the shell repaints too, since the page may have set the workspace
  function onChange(fn) { listeners.push(fn); renderShell(); fn(); }

  /* ---------- Shell: workspace rail and switcher, bell, account menu, search ---------- */
  function railHTML() {
    const cur = curWs();
    return spaces().map(w => `<a class="rail-item k-${w.col}" href="${wsHref(w)}" data-tip="${esc(w.name)}" aria-label="${esc(w.name)}, ${w.kind}" ${w.id === cur ? 'aria-current="true"' : ''}>${mono(w)}</a>`).join('')
      + `<span class="rail-sep" aria-hidden="true"></span><a class="rail-item rail-add" href="clubs.html" data-tip="Find a club" aria-label="Find a club"><span class="mono-add">${ic('plus')}</span></a>`;
  }
  function wsSheetHTML() {
    const cur = curWs();
    return `<h2 id="dlg-title">Workspaces</h2>
      <p class="privacy">${ic('lock', 'i-sm')} Each workspace keeps its own papers and AI. Nothing crosses from one to another.</p>
      <ul class="ws-list">${spaces().map(w => `<li><a class="ws-row k-${w.col}" href="${wsHref(w)}" ${w.id === cur ? 'aria-current="true"' : ''}>${mono(w)}<span class="ws-row-t"><strong>${esc(w.name)}</strong><span class="sm muted">${w.kind} · ${esc(w.role)}</span></span>${w.id === cur ? ic('check') : ''}</a></li>`).join('')}</ul>
      <a class="btn btn-ghost btn-block" href="clubs.html">${ic('compass', 'i-sm')} Find a club</a>`;
  }
  const WHEN = { '2h': '2 hours ago', '1d': 'Yesterday', '3d': '3 days ago', now: 'Just now' };
  const unseen = () => S.notifs.filter(n => !S.seen.includes(n.id)).length;
  function notifHTML() {
    const unread = S.notifs.some(n => n.unread);
    return `<div class="pop-head"><h2>Notifications</h2>${unread ? '<button class="btn btn-ghost btn-sm" type="button" data-action="read-all" data-keep>Mark all as read</button>' : ''}</div>
      <ul class="notif-list">${S.notifs.map(n => `<li><a class="notif${n.unread ? ' unread' : ''}" href="${n.href}" data-notif="${n.id}"><span class="notif-ic">${ic(n.icon)}</span><span class="notif-t"><span>${esc(n.text)}</span><span class="sm muted">${WHEN[n.when] || n.when}</span></span>${n.unread ? '<span class="unread-dot"><span class="sr-only">Unread</span></span>' : ''}</a></li>`).join('')}</ul>
      <p class="pop-foot sm muted">That's everything from the last week.</p>`;
  }
  function notify(n) { S.notifs.unshift({ id: `n-${now()}`, when: 'now', unread: true, ...n }); }
  function renderShell() {
    const rail = $('#rail-list');
    if (rail) rail.innerHTML = railHTML();
    const w = space(curWs()), btn = $('.ws-btn');
    if (btn && w) { btn.innerHTML = `${mono(w)}<span class="ws-name">${esc(w.short)}</span>${ic('chevron-down', 'i-sm')}`; btn.setAttribute('aria-label', `Workspace: ${w.name}. Switch workspace`); }
    const n = unseen(), bell = $('.bell');
    if (bell) {
      bell.setAttribute('aria-label', n ? `Notifications, ${n} new` : 'Notifications');
      const b = bell.querySelector('.count-badge');
      b.textContent = n; b.hidden = !n;
    }
    const panel = $('#notif-panel');
    if (panel && panel.matches(':popover-open')) panel.innerHTML = notifHTML();
  }
  // Search: people and clubs everywhere; papers only from the workspace you're in
  function searchHTML(q) {
    q = q.trim().toLowerCase();
    if (!q) return '';
    const has = s => s.toLowerCase().includes(q);
    const people = D.PEOPLE.filter(p => !p.me && has([p.name, p.headline, p.field, p.inst, p.city].join(' '))).slice(0, 4);
    const clubs = D.CLUBS.filter(c => has([c.name, ...c.tags, c.place].join(' '))).slice(0, 4);
    const ws = curWs(), w = space(ws);
    const papers = lib(ws).filter(it => { const p = paperOf(it.id); return has(`${p.title} ${p.by}`); }).slice(0, 4);
    const group = (title, items) => items.length ? `<div class="sr-group"><h3>${title}</h3><ul>${items.join('')}</ul></div>` : '';
    const out = group('People', people.map(p => `<li><a class="sr-item" href="profile.html?id=${p.id}">${av(p, 'sm')}<span><strong>${esc(p.name)}</strong><span class="sm muted">${esc(p.headline)}</span></span></a></li>`))
      + group('Clubs', clubs.map(c => `<li><a class="sr-item" href="club.html?id=${c.id}">${mono(c, 'sm')}<span><strong>${esc(c.name)}</strong><span class="sm muted">${memberCount(c)} members · ${D.POLICY[c.policy].label}</span></span></a></li>`))
      + group(`Papers in ${esc(w.short)}`, papers.map(it => `<li><a class="sr-item" href="paper.html?id=${it.id}&ws=${ws}"><span class="sr-file">${ic('file', 'i-sm')}</span><span><strong>${esc(paperOf(it.id).title)}</strong><span class="sm muted">${esc(paperOf(it.id).by)}</span></span></a></li>`));
    return out || `<div class="sr-empty">${ic('search-x')}<p><strong>No matches for “${esc(q)}”</strong><span class="sm muted">Papers from your other workspaces never show up in ${esc(w.short)}'s results.</span></p></div>`;
  }
  function wireSearch() {
    const input = $('#top-q'), box = $('#top-results');
    if (!input) return;
    const show = () => { const h = searchHTML(input.value); box.innerHTML = h; box.hidden = !h; input.setAttribute('aria-expanded', String(!!h)); };
    input.addEventListener('input', show);
    input.addEventListener('focus', show);
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { const a = $('a', box); if (a) { e.preventDefault(); a.focus(); } }
      if (e.key === 'Escape') { box.hidden = true; input.setAttribute('aria-expanded', 'false'); }
    });
    box.addEventListener('keydown', e => {
      const links = $$('a', box), i = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? links[i - 1] : input).focus(); }
      if (e.key === 'Escape') { box.hidden = true; input.focus(); }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.top-search')) { box.hidden = true; input.setAttribute('aria-expanded', 'false'); } });
  }
  const settingsHTML = () => `<h2 id="dlg-title">Settings</h2>
    <h3 class="label">Appearance</h3>
    <div class="seg full" role="group" aria-label="Theme">${[['system', 'System', 'monitor'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']].map(([k, l, i]) => `<button type="button" data-action="theme" data-v="${k}" aria-pressed="${S.theme === k}">${ic(i, 'i-sm')} ${l}</button>`).join('')}</div>
    <h3 class="label">Data on this device</h3>
    <p class="sm muted">Your joins, ratings and saved answers are kept in this browser. Resetting brings back the starting state.</p>
    <button class="btn btn-outline" type="button" data-action="reset-data">Reset data on this device</button>`;
  function applyTheme() { const d = document.documentElement.dataset; if (S.theme === 'light' || S.theme === 'dark') d.theme = S.theme; else delete d.theme; }

  /* ---------- Joining, invites, leaving ---------- */
  const WAIT_MS = 8000; // how long the founder or member takes to answer, so the whole ladder can be walked
  function youreIn(id) {
    const c = club(id), by = S.inviter[id] ? `${person(S.inviter[id]).name} invited you, and you're a member now.` : c.policy === 'approval' ? `${person(c.founder).name} approved your request.` : 'You joined.';
    const fp = firstPaper(id), others = c.knownCount;
    openDialog(`<div class="yi k-${c.col}">${mono(c, 'lg')}<h2 id="dlg-title">You're in</h2>
      <p>${esc(by)} Welcome to ${esc(c.name)}.${others ? ` ${plural(others, 'person', 'people')} you know ${others > 1 ? 'are' : 'is'} already here.` : ''}</p></div>
      <div class="fs">${firstStepsHTML(id)}</div>
      <div class="btn-col"><a class="btn btn-primary btn-block" href="${fp.href}">${esc(fp.label)}</a><button class="btn btn-ghost btn-block" type="button" data-action="close-dialog">Later</button></div>`, 'dlg-yi');
  }
  function startJoin(id) {
    const c = club(id);
    if (c.policy === 'open') { S.rel[id] = 'member'; S.fresh[id] = true; commit(); youreIn(id); return; }
    if (c.policy === 'approval') {
      openDialog(`<form data-form="join" data-id="${id}"><div class="dlg-title-row">${mono(c)}<span><h2 id="dlg-title">Request to join</h2><span class="sm muted">${esc(c.name)}</span></span></div>
        <label class="label" for="join-msg">A line about you <span class="muted">(optional)</span></label>
        <textarea id="join-msg" class="input" rows="3" placeholder="What you research and why this club"></textarea>
        <p class="sm muted note-line">${ic('info', 'i-sm')} ${esc(person(c.founder).name)}, the founder, reads each request and usually answers within 2 days. You can cancel before then.</p>
        <button class="btn btn-primary btn-block" type="submit">Send request</button></form>`);
      return;
    }
    const known = c.known.filter(x => x !== D.ME);
    openDialog(`<form data-form="ask-invite" data-id="${id}"><div class="dlg-title-row">${mono(c)}<span><h2 id="dlg-title">Ask for an invite</h2><span class="sm muted">${esc(c.name)} is invite only</span></span></div>
      <fieldset class="radio-list"><legend class="label">Who should invite you?</legend>
        ${known.map((pid, i) => { const p = person(pid); return `<label class="radio-row">${av(p, 'sm')}<span><strong>${esc(p.name)}</strong><span class="sm muted">${pid === c.founder ? 'Founder' : 'Member'} · ${esc(p.headline)}</span></span><input type="radio" name="who" value="${pid}" ${i === 0 ? 'checked' : ''}></label>`; }).join('')}
      </fieldset>
      <label class="label" for="ask-msg">Message <span class="muted">(optional)</span></label>
      <textarea id="ask-msg" class="input" rows="2" placeholder="Why you'd like to join"></textarea>
      <button class="btn btn-primary btn-block" type="submit">Send</button></form>`);
  }
  function resolveWaits() {
    let changed = false;
    for (const [id, w] of Object.entries(S.waits)) {
      if (now() - w.at < WAIT_MS) continue;
      const c = club(id), who = person(w.by), href = `club.html?id=${id}`, here = PAGE === 'club' && param('id') === id;
      delete S.waits[id]; changed = true;
      if (relOf(id) === 'pending') {
        S.rel[id] = 'member'; S.fresh[id] = true;
        notify({ icon: 'check-circle', text: `${who.name} approved your request to join ${c.name}`, href });
        if (here) setTimeout(() => youreIn(id), 0); else toast(`${who.name} approved your request to join ${c.short}`, { href, label: 'Open' });
      } else if (relOf(id) === 'asked') {
        S.rel[id] = 'invited'; S.inviter[id] = w.by;
        notify({ icon: 'mail', text: `${who.name} invited you to ${c.name}`, href });
        toast(`${who.name} invited you to ${c.short}`, here ? {} : { href, label: 'View' });
      }
    }
    if (changed) commit();
  }

  /* ---------- Actions shared by every page (page scripts add their own to CS.actions) ---------- */
  const A = {
    'close-dialog': () => closeDialog(),
    'open-ws': () => openDialog(wsSheetHTML(), 'dlg-ws'),
    'open-search': () => {
      openDialog(`<h2 id="dlg-title" class="sr-only">Search</h2><form class="m-search" role="search" action="people.html"><label class="sr-only" for="m-q">Search people, clubs and papers</label><span class="field-icon">${ic('search', 'i-sm')}<input id="m-q" name="q" class="input" type="search" placeholder="Search people, clubs, papers" autocomplete="off" autofocus></span></form><div id="m-results" class="m-results"></div>`, 'dlg-search');
      $('#m-q').addEventListener('input', e => { $('#m-results').innerHTML = searchHTML(e.target.value); });
    },
    settings: () => { $('#account-menu')?.hidePopover?.(); openDialog(settingsHTML()); },
    theme: b => { S.theme = b.dataset.v; applyTheme(); save(); $$('[data-action="theme"]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); },
    'reset-data': () => { try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } location.reload(); },
    'read-all': () => { S.notifs.forEach(n => { n.unread = false; }); commit(); },
    'sign-out': () => { S.signedIn = false; save(); },
    why: b => { const c = club(b.dataset.id); openDialog(`<h2 id="dlg-title">Why ${esc(c.short)} ranks ${rankOf(c.id)} of ${D.CLUBS.length}</h2>${whyHTML(c.id)}`); },
    join: b => startJoin(b.dataset.id),
    'cancel-join': b => {
      const id = b.dataset.id, prev = relOf(id), w = S.waits[id];
      S.rel[id] = 'none'; delete S.waits[id]; commit();
      toast(prev === 'asked' ? 'Invite request canceled' : 'Request canceled', { undo: () => { S.rel[id] = prev; if (w) S.waits[id] = { ...w, at: now() }; commit(); } });
    },
    'accept-invite': b => { const id = b.dataset.id; S.rel[id] = 'member'; S.fresh[id] = true; commit(); youreIn(id); },
    'decline-invite': b => { const id = b.dataset.id; S.rel[id] = 'none'; delete S.inviter[id]; commit(); toast('Invite declined'); },
    leave: b => {
      const id = b.dataset.id, c = club(id), prev = relOf(id), prevWs = S.ws;
      S.rel[id] = 'none'; delete S.fresh[id]; delete S.rsvp[id];
      if (S.ws === id) S.ws = 'personal';
      commit();
      toast(`You left ${c.short}`, { undo: () => { S.rel[id] = prev; S.ws = prevWs; commit(); } });
    },
    rsvp: b => { const id = b.dataset.id; S.rsvp[id] = !S.rsvp[id]; commit(); toast(S.rsvp[id] ? `You're going: ${club(id).session.title}` : "Taken off the list. You can RSVP again any time."); },
    intro: b => {
      const c = club(b.dataset.id);
      openDialog(`<form data-form="intro" data-id="${c.id}"><h2 id="dlg-title">Introduce yourself</h2><p class="sm muted">Members of ${esc(c.name)} will see this.</p>
        <label class="label" for="intro-t">Your hello</label><textarea id="intro-t" class="input" rows="3" required placeholder="Your name, what you work on, what you hope to read"></textarea>
        <button class="btn btn-primary btn-block" type="submit">Post to the club</button></form>`);
    },
    connect: b => { const p = person(b.dataset.id); S.conn[p.id] = 'pending'; commit(); toast(`Request sent to ${p.name}`); },
    withdraw: b => { const p = person(b.dataset.id); delete S.conn[p.id]; commit(); toast('Request withdrawn'); },
    congrats: b => { S.congrats[b.dataset.id] = true; commit(); toast('Your congratulations were sent'); }
  };
  const F = {
    noop: () => {},
    join: f => {
      const id = f.dataset.id, msg = f.querySelector('textarea').value.trim();
      S.rel[id] = 'pending'; S.waits[id] = { at: now(), by: club(id).founder, msg };
      closeDialog(); commit(); toast(`Request sent to ${person(club(id).founder).name}`);
    },
    'ask-invite': f => {
      const id = f.dataset.id, who = f.querySelector('input[name="who"]:checked').value;
      S.rel[id] = 'asked'; S.waits[id] = { at: now(), by: who, msg: f.querySelector('textarea').value.trim() };
      closeDialog(); commit(); toast(`Asked ${person(who).name} for an invite`);
    },
    intro: f => {
      const id = f.dataset.id;
      S.steps[id] = { ...(S.steps[id] || {}), intro: true };
      closeDialog(); commit(); toast('Posted. Members will see your hello.');
    }
  };

  /* ---------- Start ---------- */
  function init() {
    injectSprite();
    applyTheme();
    renderShell();
    wireSearch();
    const dlg = $('#dlg');
    if (dlg) {
      dlg.setAttribute('aria-labelledby', 'dlg-title');
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', () => { dlg.innerHTML = ''; });
    }
    // Popovers open under the button that opened them
    $$('.pop[popover]').forEach(pop => pop.addEventListener('beforetoggle', e => {
      if (e.newState !== 'open') return;
      const b = $(`[popovertarget="${pop.id}"]`);
      if (!b) return;
      const r = b.getBoundingClientRect();
      pop.style.top = `${Math.round(r.bottom + 8)}px`;
      pop.style.right = `${Math.round(Math.max(8, innerWidth - r.right))}px`;
    }));
    const panel = $('#notif-panel');
    // filled before it shows (beforetoggle is synchronous), so it never opens empty for a frame
    if (panel) panel.addEventListener('beforetoggle', e => {
      if (e.newState !== 'open') return;
      panel.innerHTML = notifHTML();
      S.seen = S.notifs.map(n => n.id); save(); renderShell();
    });
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-action]');
      if (t && A[t.dataset.action]) {
        if (t.tagName === 'A' && t.dataset.follow === undefined) e.preventDefault();
        const pop = t.closest('[popover]');
        if (pop && t.dataset.keep === undefined && pop.matches(':popover-open')) pop.hidePopover();
        A[t.dataset.action](t, e);
        return;
      }
      const n = e.target.closest('[data-notif]');
      if (n) { const x = S.notifs.find(k => k.id === n.dataset.notif); if (x) { x.unread = false; save(); } }
    });
    document.addEventListener('submit', e => { const f = e.target, fn = F[f.dataset.form]; if (fn) { e.preventDefault(); fn(f); } });
    document.addEventListener('input', e => {
      const t = e.target;
      if (!t.classList.contains('tryv')) return;
      const box = t.closest('.try'), v = +t.value;
      box.querySelector('.try-v').textContent = v;
      box.querySelector('.try-out').textContent = tryText(v, +t.dataset.r);
    });
    resolveWaits();
    setInterval(resolveWaits, 1000);
  }

  window.CS = {
    D, S, PAGE, RM, $, $$, esc, ic, param, save, commit, onChange, toast, openDialog, closeDialog, actions: A, forms: F,
    person, me, club, paperOf, where, verifiedCount, relOf, isIn, stats, fair, f2, pct, ranked, rankOf, memberCount,
    spaces, space, curWs, lib, holders, quota, resetAt, useQuestion, notify,
    av, mono, stack, names, plural, verifiedBadge, progress, empty, policyBadge, relBadge, scoreButton, clubCard,
    whyHTML, ladderHTML, firstStepsHTML, firstPaper, sessionHTML, youreIn
  };
  init();
})();
