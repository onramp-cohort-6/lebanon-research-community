/* CedarScholar app: saved state (localStorage), the shell (menus, search, notifications, workspaces, account, settings),
   dialogs, toasts and the renderers every page shares. Classic script, no modules, so the site runs from file://.
   Sets window.CS; each page script in js/pages/ registers its render function with CS.page(fn). */
{
  const D = window.CS_DATA, IC = window.CS_ICONS;
  const KEY = 'cedarscholar.v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const params = new URLSearchParams(location.search);
  const qp = n => params.get(n);
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const isDesk = () => matchMedia('(min-width: 1024px)').matches;
  const icon = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
  const seal = () => `<svg class="seal" viewBox="0 0 24 24" aria-hidden="true"><path class="s-body" d="${IC._seal}"/><path class="s-check" d="m8.5 12 2.5 2.5 4.5-5"/></svg>`;
  const hhmm = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* ---------- Saved state ---------- */
  const fresh = () => ({
    v: 1, signedIn: true, email: 'karim.nassar@lau.edu.lb', ws: 'beirut-ai', theme: 'system', digest: false,
    conn: { ...D.connections }, clubs: { ...D.membership }, ratings: {}, joinMsg: {},
    congrats: false, strengthHidden: false, orcid: '', read: [],
    requests: Object.keys(D.joinRequests), members: D.cedarMembers.map(m => [...m]), newMember: '',
    myAch: [], added: {}, retry: {}, ai: {},
    quota: { left: 3, resetAt: Date.now() + 38 * 60e3 },
  });
  let S = null;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  S = Object.assign(fresh(), S && S.v === 1 ? S : {});
  if (Date.now() > S.quota.resetAt) S.quota = { left: 20, resetAt: Date.now() + 60 * 60e3 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: this visit still works */ } };
  const applyTheme = () => { const r = document.documentElement; if (S.theme === 'system') r.removeAttribute('data-theme'); else r.dataset.theme = S.theme; };
  if (S.theme !== 'system') applyTheme();

  /* ---------- People and trust ---------- */
  const P = id => D.people[id];
  const short = id => P(id).name.replace(/^Dr\. /, '').split(' ')[0];
  const initials = id => P(id).name.replace(/^Dr\. /, '').split(' ').map(w => w[0]).slice(0, 2).join('');
  const av = (id, size = '') => `<span class="av ${size} c${P(id).color}" aria-hidden="true">${initials(id)}</span>`;
  const stack = ids => `<span class="av-stack">${ids.map(id => av(id, 'xs')).join('')}</span>`;
  const where = p => (p.abroad ? `${p.city} · Abroad` : p.inst ? `${p.inst} · ${p.city}` : p.city);
  const plink = id => `<a href="profile.html?id=${id}" data-inline="1">${esc(P(id).name)}</a>`;
  const achOf = id => (id === D.me ? [...S.myAch, ...D.achievements[id]] : D.achievements[id] || []);
  const verified = id => achOf(id).filter(a => a.s === 'v');
  const trustV = (by, d) => `<span class="trust v">${seal()}<span>Verified by <b>${esc(by)}</b>${d ? ` · ${esc(d)}` : ''}</span></span>`;
  const trustP = by => `<span class="trust p">${icon('clock')}<span>Waiting for ${esc(by)} to verify</span></span>`;
  const trustS = () => `<span class="trust s">${icon('pencil')}<span>Self-reported</span></span>`;
  const vCount = id => {
    const v = verified(id);
    if (!v.length) return `<span class="trust s">${icon('award')}<span>No verified achievements yet</span></span>`;
    const by = [...new Set(v.map(a => a.by))];
    return `<span class="trust v">${seal()}<span><b>${v.length}</b> verified${by.length === 1 ? ` by ${esc(by[0])}` : ''}</span></span>`;
  };
  const achItem = a => `<li class="ach ach-${{ v: 'verified', p: 'pending', s: 'self' }[a.s]}"><p class="k">${esc(a.k)} · ${esc(a.y)}</p><p class="t">${esc(a.t)}</p>${a.s === 'v' ? trustV(a.by, a.d) : a.s === 'p' ? trustP(a.by) : trustS()}</li>`;
  const conn = id => S.conn[id] || 'none';
  const myConnections = () => P(D.me).connections + Object.keys(S.conn).filter(id => S.conn[id] === 'yes' && D.connections[id] !== 'yes').length;
  const mutualLine = id => {
    const m = P(id).mutual; if (!m) return '';
    const names = m.faces.map(f => esc(short(f))), rest = m.count - names.length;
    const text = rest > 0 ? `${names.join(', ')} and ${rest} other mutual connections`
      : names.length === 1 ? `${names[0]} is a mutual connection` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are mutual connections`;
    return `<span class="mutual">${stack(m.faces)}<span>${text}</span></span>`;
  };
  const connectBtn = (id, big) => {
    const s = conn(id), sz = big ? '' : 'btn-sm', name = esc(short(id));
    if (s === 'yes') return `<span class="btn btn-static ${sz}">${icon('check')} Connected</span>`;
    if (s === 'pending') return `<span class="btn btn-static ${sz}">${icon('clock')} Pending</span><button class="btn btn-outline ${sz}" data-act="withdraw" data-id="${id}" aria-label="Withdraw your request to ${name}">Withdraw</button>`;
    if (s === 'incoming') return `<button class="btn btn-primary ${sz}" data-act="accept" data-id="${id}" aria-label="Accept ${name}'s request">Accept</button><button class="btn btn-ghost ${sz}" data-act="ignore" data-id="${id}" aria-label="Ignore ${name}'s request">Ignore</button>`;
    return `<button class="btn ${big ? 'btn-primary' : 'btn-outline'} ${sz}" data-act="connect" data-id="${id}" aria-label="Connect with ${name}">${icon('userplus')} Connect</button>`;
  };

  /* ---------- Clubs and the fair score ---------- */
  const C = id => D.clubs[id];
  const role = id => S.clubs[id] || 'none';
  const isIn = id => role(id) === 'founder' || role(id) === 'member';
  const stats = id => { const c = C(id), r = S.ratings[id]; return r ? { v: c.v + 1, R: (c.R * c.v + r) / (c.v + 1) } : { v: c.v, R: c.R }; };
  const fair = id => { const { v, R } = stats(id), { m, C: avg } = D.fair; return v / (v + m) * R + m / (v + m) * avg; };
  const score = id => fair(id).toFixed(2);
  const memberCount = id => {
    const was = D.membership[id] === 'founder' || D.membership[id] === 'member';
    return C(id).members + (isIn(id) ? 1 : 0) - (was ? 1 : 0) + (id === 'cedar-nlp' ? S.members.length - D.cedarMembers.length : 0);
  };
  const POLICY = { open: ['userplus', 'Open to join'], approval: ['usercheck', 'Approval required'], invite: ['mail', 'Invite only'] };
  const tile = (ini, size = '') => `<span class="mono-tile ${size}" aria-hidden="true">${esc(ini)}</span>`;
  const calc = id => { const { v, R } = stats(id), { m, C: avg } = D.fair; return `(${v} × ${+R.toFixed(2)} + ${m} × ${avg}) ÷ (${v} + ${m}) = ${score(id)}`; };
  const whyRank = id => {
    const c = id && C(id), { m, C: avg } = D.fair;
    openDialog(c ? `Why ${score(id)}?` : 'How clubs are ranked', `<div class="stack">
      <p>Clubs are ranked by a fair score, not the raw average. Each club counts as if it also had ${m} ratings at the platform average of ${avg}, so the more real ratings a club has, the more its own average counts.</p>
      ${c ? `<div class="card flat card-body stack-sm"><p class="small"><b>${esc(c.name)}</b>: ${plural(stats(id).v, 'rating')}, average ${stats(id).R.toFixed(1)}</p><p class="mono small">${calc(id)}</p></div>` : ''}
      <p class="small">One five-star vote can't beat many strong reviews: ${esc(C('byblos-quantum').name)} has ${plural(stats('byblos-quantum').v, 'rating')} averaging ${stats('byblos-quantum').R.toFixed(1)} and scores ${score('byblos-quantum')}, while ${esc(C('beirut-ai').name)} has ${stats('beirut-ai').v} ratings averaging ${stats('beirut-ai').R.toFixed(1)} and scores ${score('beirut-ai')}.</p>
      <p class="small muted">Only members can rate. Founders and admins can't rate their own club.</p></div>`);
  };

  /* ---------- Workspaces and papers ---------- */
  const workspaces = () => [
    { id: 'personal', name: 'Personal', ini: initials(D.me), kind: 'Personal', role: 'Owner' },
    ...Object.keys(D.clubs).filter(isIn).map(id => ({ id, name: C(id).name, ini: C(id).ini, kind: 'Club', role: role(id) === 'founder' ? 'Admin' : 'Member', founded: role(id) === 'founder' })),
    ...Object.entries(D.labs).map(([id, l]) => ({ id, name: l.name, ini: l.ini, kind: 'Lab', role: 'Member' })),
  ];
  const wsById = id => workspaces().find(w => w.id === id);
  const ws = () => wsById(S.ws) || workspaces()[0];
  const papersIn = wsId => Object.keys(D.papers).filter(id => D.papers[id].ws.includes(wsId));
  const paperState = id => {
    const p = D.papers[id], r = S.retry[id];
    if (p.status === 'failed' && r) {
      const f = Math.min(1, (Date.now() - r) / 9000);
      return f >= 1 ? { st: 'indexed' } : { st: 'indexing', done: Math.max(1, Math.round(f * 15)), total: 15, ocr: true };
    }
    return { st: p.status, done: p.done, total: p.total };
  };
  const statusHTML = id => {
    const p = D.papers[id], s = paperState(id);
    if (s.st === 'indexed') return `<span class="status ok">${icon('checkc')} Indexed · AI help ready</span>`;
    if (s.st === 'indexing') return `<div class="status-idx"><div class="row between"><span class="status">${icon('loader', 'spin')} ${s.ocr ? 'Reading scanned pages' : 'Indexing'} ${s.done} / ${s.total}</span><span class="xs muted">AI help when done</span></div>
      <div class="progress" role="progressbar" aria-label="Indexing ${esc(p.title)}" aria-valuenow="${s.done}" aria-valuemin="0" aria-valuemax="${s.total}"><i style="width:${(s.done / s.total) * 100}%"></i></div></div>`;
    return `<div class="alert err">${icon('alert')}<div class="grow"><b class="small">Indexing failed</b><p class="small">${esc(p.why)}. Retry reads those pages with text recognition.</p>
      <button class="btn btn-outline btn-sm mt-sm" data-act="retry" data-id="${id}">${icon('refresh')} Retry</button></div></div>`;
  };
  const ticking = () => Object.keys(S.retry).some(id => paperState(id).st === 'indexing');
  const tick = () => { render(); if (ticking()) setTimeout(tick, 1000); };

  /* ---------- Toasts (Sonner) and dialogs ---------- */
  let toastTimer = 0;
  const toast = (msg, label, fn) => {
    const box = $('#toasts'); if (!box) return;
    clearTimeout(toastTimer);
    box.innerHTML = `<div class="toast" role="status"><span class="grow">${esc(msg)}</span>${label ? `<button class="btn btn-ghost btn-sm" type="button" data-toast="act">${esc(label)}</button>` : ''}<button class="btn btn-ghost btn-icon btn-sm" type="button" data-toast="close" aria-label="Dismiss">${icon('x')}</button></div>`;
    const t = box.firstChild;
    if (label) t.querySelector('[data-toast="act"]').onclick = () => { box.innerHTML = ''; fn(); };
    t.querySelector('[data-toast="close"]').onclick = () => { box.innerHTML = ''; };
    toastTimer = setTimeout(() => { box.innerHTML = ''; }, label ? 8000 : 4500);
  };
  let opener = null;
  const openDialog = (title, body, after) => {
    const d = $('#dlg'); if (!d) return null;
    closeMenus();
    if (!d.open) opener = document.activeElement;
    d.innerHTML = `<div class="dialog-inner"><div class="dialog-head"><h2 id="dlg-title">${esc(title)}</h2><button class="btn btn-ghost btn-icon btn-sm" type="button" data-close aria-label="Close">${icon('x')}</button></div>${body}</div>`;
    if (!d.open) d.showModal();
    if (after) after(d);
    const f = d.querySelector('[autofocus]'); if (f) f.focus();
    return d;
  };
  const closeDialog = () => { const d = $('#dlg'); if (d && d.open) d.close(); };

  /* ---------- Menus: dropdowns on desktop, bottom sheets on phone ---------- */
  let openPop = null, openBtn = null;
  const closeMenus = back => {
    if (!openPop) return;
    openPop.hidden = true;
    $$(`[aria-controls="${openPop.id}"]`).forEach(b => b.setAttribute('aria-expanded', 'false'));
    const s = $('#scrim'); if (s) s.hidden = true;
    if (back && openBtn) openBtn.focus();
    openPop = openBtn = null;
  };
  const toggleMenu = btn => {
    const pop = document.getElementById(btn.getAttribute('aria-controls'));
    const was = openPop === pop;
    closeMenus(); hideSearch();
    if (was || !pop) return;
    if (pop.id === 'notif-menu') renderNotifs();
    pop.hidden = false; openPop = pop; openBtn = btn;
    $$(`[aria-controls="${pop.id}"]`).forEach(b => b.setAttribute('aria-expanded', 'true'));
    $('#scrim').hidden = false;
    if (pop.id === 'notif-menu') { S.read = notifs().map(n => n.id); save(); renderBell(); }
    const f = pop.querySelector('[aria-current="true"], a[href], button:not([disabled])'); if (f) f.focus({ preventScroll: true });
  };

  /* ---------- Notifications: the same events as the feed, nothing invented ---------- */
  const notifs = () => D.feed.map(f => {
    if (f.type === 'verified') { const a = D.achievements[f.person][f.ach]; return { id: f.id, href: `profile.html?id=${f.person}`, lead: av(f.person, 'sm'), html: `<b>${esc(P(f.person).name)}</b>'s ${esc(a.k.toLowerCase())} was verified by ${esc(a.by)}`, when: f.when }; }
    if (f.type === 'requests') {
      const r = S.requests;
      return { id: f.id, href: `members.html?id=${f.club}`, lead: r.length ? av(r[0], 'sm') : tile(C(f.club).ini, 'sm'), when: f.when,
        html: r.length ? `<b>${r.map(id => esc(P(id).name)).join(' and ')}</b> asked to join <b>${esc(C(f.club).name)}</b>` : `You answered every join request for <b>${esc(C(f.club).name)}</b>` };
    }
    if (f.type === 'indexed') return { id: f.id, href: `library.html?ws=${f.club}`, lead: tile(C(f.club).ini, 'sm'), html: `<b>${plural(f.papers.length, 'paper')}</b> ready for AI help in <b>${esc(C(f.club).name)}</b>`, when: f.when };
    return { id: f.id, href: `profile.html?id=${f.person}`, lead: av(f.person, 'sm'), html: `<b>${esc(P(f.person).name)}</b> ${conn(f.person) === 'yes' ? 'and you are now connected' : 'wants to connect'}`, when: f.when };
  });
  const renderNotifs = () => {
    const l = $('#notif-list'); if (!l) return;
    l.innerHTML = notifs().map(n => `<li><a class="menu-item notif ${S.read.includes(n.id) ? '' : 'unread'}" href="${n.href}">${n.lead}<span class="grow"><span class="block small">${n.html}</span><span class="meta">${esc(n.when)}</span></span>${S.read.includes(n.id) ? '' : '<span class="dot" aria-label="New"></span>'}</a></li>`).join('');
  };
  const renderBell = () => {
    const n = notifs().filter(x => !S.read.includes(x.id)).length, c = $('#bell-count'), b = $('#bell');
    if (c) { c.textContent = n; c.hidden = !n; }
    if (b) b.setAttribute('aria-label', n ? `Notifications, ${n} new` : 'Notifications');
  };
  const renderShell = () => {
    const w = ws();
    if ($('#ws-label')) {
      $('#ws-label').textContent = w.name; $('#ws-tile').textContent = w.ini;
      $('#ws-trigger').setAttribute('aria-label', `Workspace: ${w.name}. Switch workspace`);
      $('#ws-list').innerHTML = workspaces().map(x => `<button class="menu-item" type="button" data-act="ws" data-id="${x.id}" aria-current="${x.id === w.id}">${tile(x.ini, 'sm')}<span class="grow"><span class="block strong">${esc(x.name)}</span><span class="meta">${x.kind} · ${x.role}${x.founded ? ' · you founded it' : ''}</span></span>${x.id === w.id ? icon('check') : ''}</button>`).join('');
    }
    renderBell();
  };

  /* ---------- Search across people, clubs and this workspace's papers ---------- */
  const searchHTML = raw => {
    const q = raw.trim().toLowerCase(); if (!q) return '';
    const hit = s => s.toLowerCase().includes(q), w = ws();
    const ppl = Object.keys(D.people).filter(id => { const p = P(id); return hit([p.name, p.head, p.field, p.inst, p.city, p.abroad ? 'abroad' : ''].join(' ')); }).slice(0, 4);
    const cls = Object.keys(D.clubs).filter(id => hit(C(id).name + ' ' + C(id).tags.join(' '))).slice(0, 3);
    const pps = papersIn(w.id).filter(id => hit(D.papers[id].title + ' ' + D.papers[id].authors)).slice(0, 3);
    const row = (href, lead, t, meta) => `<li><a class="menu-item" href="${href}">${lead}<span class="grow min0"><span class="block strong trunc">${t}</span><span class="meta trunc">${meta}</span></span></a></li>`;
    if (!ppl.length && !cls.length && !pps.length) return `<div class="empty"><span class="empty-icon">${icon('search')}</span><div><p class="strong">No results for “${esc(raw.trim())}”</p><p class="small muted">Check the spelling, or try a field such as NLP, a city, or an institution such as AUB. Papers are searched in ${esc(w.name)} only.</p></div></div>`;
    return `<div class="menu-list">${[
      ppl.length && `<p class="menu-label">People</p><ul>${ppl.map(id => row(`profile.html?id=${id}`, av(id, 'sm'), esc(P(id).name), `${esc(P(id).head)} · ${esc(where(P(id)))}`)).join('')}</ul>`,
      cls.length && `<p class="menu-label">Clubs</p><ul>${cls.map(id => row(`club.html?id=${id}`, tile(C(id).ini, 'sm'), esc(C(id).name), `${memberCount(id)} members · ${esc(C(id).tags.join(', '))}`)).join('')}</ul>`,
      pps.length && `<p class="menu-label">Papers in ${esc(w.name)}</p><ul>${pps.map(id => row(`paper.html?id=${id}`, `<span class="mono-tile sm">${icon('file')}</span>`, esc(D.papers[id].title), `${esc(D.papers[id].short)} · ${esc(D.papers[id].year)}`)).join('')}</ul>`,
    ].filter(Boolean).join('')}${ppl.length ? `<a class="menu-item small" href="people.html?q=${encodeURIComponent(raw.trim())}">${icon('users')} See all people results</a>` : ''}</div>`;
  };
  const hideSearch = () => { const p = $('#search-pop'); if (p) p.hidden = true; };

  /* ---------- Page lifecycle ---------- */
  let pageRender = null;
  const render = () => {
    if (!pageRender) return;
    const a = document.activeElement, act = a && a.dataset && a.dataset.act, id = a && a.dataset && a.dataset.id;
    pageRender();
    if (act && !document.body.contains(a)) {
      const el = $(`[data-act="${act}"]${id ? `[data-id="${id}"]` : ''}`) || (id && $(`main [data-id="${id}"]`));
      if (el) el.focus({ preventScroll: true });
    }
  };
  const refresh = () => { save(); renderShell(); render(); };

  /* ---------- Actions, forms and inputs (delegated) ---------- */
  const A = {}, F = {}, IN = {}, CH = {};
  A.connect = el => { const id = el.dataset.id; S.conn[id] = 'pending'; refresh(); toast(`Request sent to ${short(id)}`, 'Undo', () => { S.conn[id] = 'none'; refresh(); }); };
  A.withdraw = el => { const id = el.dataset.id; S.conn[id] = 'none'; refresh(); toast('Request withdrawn', 'Undo', () => { S.conn[id] = 'pending'; refresh(); }); };
  A.accept = el => { const id = el.dataset.id; S.conn[id] = 'yes'; refresh(); toast(`You and ${short(id)} are now connected`, 'Undo', () => { S.conn[id] = 'incoming'; refresh(); }); };
  A.ignore = el => { const id = el.dataset.id; S.conn[id] = 'ignored'; refresh(); toast('Request ignored', 'Undo', () => { S.conn[id] = 'incoming'; refresh(); }); };
  A.ws = el => { closeMenus(); switchWs(el.dataset.id); };
  A.why = el => whyRank(el.dataset.id);
  A.retry = el => { S.retry[el.dataset.id] = Date.now(); save(); toast('Reading pages 7–9 with text recognition'); tick(); };
  A.search = () => openDialog('Search', `<form data-form="search" role="search" class="search-field"><label class="sr-only" for="q2">Search CedarScholar</label>${icon('search')}<input id="q2" class="input" type="search" data-in="search" placeholder="Search people, clubs, papers" autocomplete="off" autofocus></form><div id="search-results" class="search-results" aria-live="polite"></div>`);
  A.settings = () => openDialog('Settings', `<div class="stack">
      <div><p class="label" id="theme-l">Appearance</p><div class="toggle-group" role="group" aria-labelledby="theme-l">${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button type="button" aria-pressed="${S.theme === v}" data-act="theme" data-id="${v}">${l}</button>`).join('')}</div></div>
      <label class="check top"><span class="grow"><span class="block strong">Weekly email digest</span><span class="block small muted">One email on Mondays with what happened in your clubs. It stays off unless you turn it on.</span></span><input type="checkbox" role="switch" class="switch" data-change="digest" ${S.digest ? 'checked' : ''}></label>
      <div><p class="label">Signed in as</p><p class="small">${esc(S.email)}</p></div>
      <div class="alert">${icon('lock')}<p class="small">Papers and AI answers stay in the workspace they belong to. Nothing moves between workspaces.</p></div></div>`);
  A.theme = el => { S.theme = el.dataset.id; save(); applyTheme(); $$('[data-act="theme"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === S.theme)); };
  CH.digest = el => { S.digest = el.checked; save(); toast(el.checked ? 'Weekly digest on. First one arrives Monday.' : 'Weekly digest off'); };
  A.signout = () => { S.signedIn = false; save(); location.href = 'login.html'; };
  A.orcid = () => openDialog('Add your ORCID iD', `<form data-form="orcid" class="stack">
      <p class="small muted">Your ORCID iD links your profile to your public record. It's the last step of your profile.</p>
      <div class="field"><label class="label" for="orcid">ORCID iD</label><input id="orcid" class="input mono" inputmode="numeric" placeholder="0000-0000-0000-0000" pattern="\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]" required autofocus aria-describedby="orcid-h"><p id="orcid-h" class="xs muted mt-sm">16 digits in four groups, as shown on orcid.org.</p></div>
      <button class="btn btn-primary btn-block">Add ORCID</button></form>`);
  F.orcid = f => { S.orcid = f.querySelector('#orcid').value; closeDialog(); refresh(); toast('ORCID added. Your profile is complete.'); };
  A.hideStrength = () => { S.strengthHidden = true; refresh(); toast('Hidden. You can finish your profile from your profile page.', 'Undo', () => { S.strengthHidden = false; refresh(); }); };
  IN.search = el => {
    const box = el.id === 'q2' ? $('#search-results') : $('#search-pop'); if (!box) return;
    const h = searchHTML(el.value); box.innerHTML = h;
    if (box.id === 'search-pop') box.hidden = !h;
  };
  F.search = f => { const first = $('.menu-item[href]', f.id === 'nav-search' ? $('#search-pop') : $('#search-results') || document); if (first) location.href = first.href; };

  const switchWs = (id, quiet) => {
    const w = wsById(id); if (!w || id === S.ws) return;
    S.ws = id; save(); renderShell(); render();
    if (!quiet) toast(`Switched to ${w.name}`);
  };
  const strengthCard = () => S.strengthHidden || S.orcid ? '' : `<section class="card card-body stack-sm" aria-label="Profile strength">
    <div class="row between"><h2 class="h3">Profile strength</h2><button class="btn btn-ghost btn-icon btn-sm" data-act="hideStrength" aria-label="Hide profile strength">${icon('x')}</button></div>
    <div class="row"><div class="progress grow" role="progressbar" aria-label="Profile complete" aria-valuenow="4" aria-valuemin="0" aria-valuemax="5"><i style="width:80%"></i></div><span class="xs muted">4 of 5 done</span></div>
    <p class="small">Add your ORCID iD to finish your profile.</p>
    <div><button class="btn btn-secondary btn-sm" data-act="orcid">Add ORCID</button></div></section>`;

  document.addEventListener('click', e => {
    const m = e.target.closest('[data-menu]'); if (m) { e.preventDefault(); toggleMenu(m); return; }
    if (e.target.closest('#scrim')) { closeMenus(); return; }
    if (e.target.closest('[data-close]')) { closeDialog(); return; }
    if (!e.target.closest('.nav-search')) hideSearch();
    const a = e.target.closest('[data-act]');
    if (a && A[a.dataset.act]) { e.preventDefault(); A[a.dataset.act](a, e); }
  });
  document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (f) { e.preventDefault(); if (F[f.dataset.form]) F[f.dataset.form](f, e); } });
  document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && IN[el.dataset.in]) IN[el.dataset.in](el, e); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CH[el.dataset.change]) CH[el.dataset.change](el, e); });
  document.addEventListener('focusin', e => { if (e.target.id === 'q' && e.target.value.trim()) IN.search(e.target); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (openPop) closeMenus(true); hideSearch(); } });
  const d = $('#dlg');
  if (d) {
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { d.innerHTML = ''; if (opener && document.body.contains(opener)) opener.focus(); });
  }

  /* Signed out: every page except sign-in sends you to sign in */
  if (document.body.dataset.auth !== 'none' && !S.signedIn) location.replace('login.html');
  renderShell();

  window.CS = {
    D, S, $, $$, esc, qp, RM, isDesk, icon, seal, hhmm, plural, save, refresh, render, toast, openDialog, closeDialog, closeMenus,
    P, short, initials, av, stack, where, plink, achOf, verified, trustV, trustP, trustS, vCount, achItem, conn, myConnections, mutualLine, connectBtn,
    C, role, isIn, stats, fair, score, memberCount, POLICY, tile, calc, whyRank,
    workspaces, ws, wsById, switchWs, papersIn, paperState, statusHTML, ticking, tick, strengthCard, notifs,
    A, F, IN, CH, applyTheme,
    page: fn => { pageRender = fn; render(); if (ticking()) setTimeout(tick, 1000); },
  };
}
