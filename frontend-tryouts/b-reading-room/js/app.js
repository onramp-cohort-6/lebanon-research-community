/* CedarScholar app shell: saved state, helpers, and the chrome every page shares
   (workspace switcher, notifications, avatar menu, global search, settings, toasts, dialogs).
   Classic script: loaded after icons.js and data.js, before the page's own script. */
(function () {
  'use strict';
  const D = window.CS_DATA, IC = window.CS_ICONS;
  const KEY = 'cedarscholar:v1';
  const screen = document.documentElement.dataset.screen;
  const log = (...a) => { try { console.info('[cedarscholar]', ...a); } catch (e) { /* no console */ } };

  /* ---------- saved state (localStorage, wrapped so private mode never breaks a page) ---------- */
  const hourKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}-${d.getHours()}`;
  const fresh = () => ({
    v: 1, signedIn: true, ws: 'beirut-ai', theme: 'system', text: 0,
    member: Object.assign({}, D.membership), req: {}, conn: {}, rated: {}, congrats: {},
    requests: D.requests.map(r => r.id), approved: [], roles: {},
    quota: { left: D.quotaStart, hour: hourKey() }, ai: {}, read: [], retry: {}, added: [], ach: [],
    orcid: '', digest: false, mcp: 'expired', pos: { attention: { pct: 38, sec: '3.2' } }, flash: '',
  });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = fresh(); log('saved state unreadable, starting fresh'); }
  if (!S.quota || S.quota.hour !== hourKey()) { S.quota = { left: D.quotaMax, hour: hourKey() }; log('new hour: AI questions reset to', D.quotaMax); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { log('could not save state', e.message); } };
  const subs = [];
  const on = fn => subs.push(fn);
  const changed = () => { save(); subs.forEach(f => f()); };

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, s = 18, c = '') => `<svg class="i i-${n} ${c}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
  const seal = (s = 16) => `<svg class="i i-seal" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${window.CS_SEAL}"/><path d="m8.5 12 2.5 2.5 4.5-5" fill="none" stroke="var(--card)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const mark = (s = 32) => `<svg class="mark" width="${s}" height="${s}" viewBox="0 0 32 32" aria-hidden="true">${window.CS_MARK}</svg>`;
  const param = k => new URLSearchParams(location.search).get(k);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = () => matchMedia('(min-width: 900px)').matches;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;

  /* ---------- data access ---------- */
  const person = id => D.people.find(p => p.id === id);
  const club = id => D.clubs.find(c => c.id === id);
  const paper = id => D.papers.find(p => p.id === id) || S.added.find(p => p.id === id);
  const av = (p, s = 40) => `<span class="av" style="width:${s}px;height:${s}px;background:${p.col};font-size:${Math.round(s * 0.36)}px" aria-hidden="true">${esc(p.ini)}</span>`;
  const avstack = ids => `<span class="avstack">${ids.map(id => av(person(id), 30)).join('')}</span>`;
  const mono = (w, s = 44) => `<span class="mono" style="--club:${w.col};width:${s}px;height:${s}px;font-size:${Math.max(10, Math.round(s * 0.28))}px" aria-hidden="true">${esc(w.mono)}</span>`;
  const href = { person: id => `profile.html?id=${id}`, club: id => `club.html?id=${id}`, paper: id => `paper.html?id=${id}`, members: id => `members.html?id=${id}` };

  /* role: founder | member | non */
  const roleIn = cid => S.member[cid] || 'non';
  function stats(c) {
    let v = c.v, R = c.R;
    const r = S.rated[c.id];
    if (r) { R = (v * R + r.stars) / (v + 1); v += 1; }
    let members = c.members;
    if (D.membership[c.id] && !S.member[c.id]) members -= 1;
    if (!D.membership[c.id] && S.member[c.id]) members += 1;
    if (c.id === 'cedar-nlp') members += S.approved.length;
    const fair = v / (v + D.M) * R + D.M / (v + D.M) * D.C;
    return { v, R, members, fair };
  }
  const ranked = () => [...D.clubs].sort((a, b) => stats(b).fair - stats(a).fair);
  const rankOf = c => ranked().findIndex(x => x.id === c.id) + 1;

  function workspaces() {
    const me = person(D.me);
    const out = [{ id: 'personal', name: 'Personal', kind: 'Personal', role: 'Owner', mono: me.ini, col: me.col }];
    D.clubs.forEach(c => { const r = S.member[c.id]; if (r) out.push({ id: c.id, name: c.name, kind: 'Club', role: r === 'founder' ? 'Admin · you founded it' : 'Member', mono: c.mono, col: c.col }); });
    D.labs.forEach(l => { if (S.member[l.id]) out.push({ id: l.id, name: l.name, kind: 'Lab', role: 'Member', mono: l.mono, col: l.col }); });
    return out;
  }
  const wsById = id => workspaces().find(w => w.id === id);
  const curWs = () => wsById(S.ws) || workspaces()[0];
  const papersIn = wsId => D.papers.filter(p => p.ws === wsId || (p.also || []).includes(wsId)).concat(S.added.filter(a => a.ws === wsId));
  const paperStatus = p => (p.st === 'fail' && S.retry[p.id]) ? 'queued' : p.st;
  /* which of Karim's workspaces holds a paper (for "Not found in this workspace") */
  const homeOf = p => workspaces().find(w => papersIn(w.id).some(x => x.id === p.id));

  /* ---------- AI quota: honest, shown wherever AI is offered ---------- */
  const resetAt = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return d.toTimeString().slice(0, 5); };
  const quota = {
    left: () => S.quota.left,
    use() { S.quota.left = Math.max(0, S.quota.left - 1); save(); log('AI question used,', S.quota.left, 'left'); },
    short: () => S.quota.left > 0 ? `${S.quota.left} of ${D.quotaMax} left` : 'None left this hour',
    long: () => S.quota.left > 0 ? `${S.quota.left} of ${D.quotaMax} questions left this hour` : `No questions left until ${resetAt()}`,
    resetAt,
  };

  /* ---------- toasts (Sonner) ---------- */
  function toast(msg, opt = {}) {
    const host = $('#toaster'); if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast'; el.setAttribute('role', 'status');
    el.innerHTML = `<span class="t-msg">${msg}</span>${opt.undo ? '<button class="t-act" type="button">Undo</button>' : ''}`;
    while (host.children.length > 1) host.firstChild.remove();
    host.append(el);
    const kill = () => el.remove();
    const t = setTimeout(kill, opt.undo ? 7000 : 4000);
    if (opt.undo) $('.t-act', el).addEventListener('click', () => { clearTimeout(t); kill(); opt.undo(); log('undo:', msg); });
    log('toast:', msg.replace(/<[^>]+>/g, ''));
  }

  /* ---------- dialog / sheet ---------- */
  function dialog({ title, desc = '', body = '', foot = '', onSubmit, onOpen }) {
    const d = $('#dialog');
    d.innerHTML = `<form class="dlg-form" novalidate>
      <div class="dlg-head"><div><h2 id="dlg-title">${title}</h2>${desc ? `<p id="dlg-desc">${desc}</p>` : ''}</div><button type="button" class="iconbtn" data-close aria-label="Close">${ic('x', 20)}</button></div>
      <div class="dlg-body">${body}</div>${foot ? `<div class="dlg-foot">${foot}</div>` : ''}</form>`;
    const form = $('form', d);
    $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
    form.addEventListener('submit', e => { e.preventDefault(); if (!onSubmit || onSubmit(new FormData(form), d, e.submitter) !== false) d.close(); });
    if (!d.open) d.showModal();
    if (onOpen) onOpen(d);
    const first = $('[autofocus]', d); if (first) first.focus();
    return d;
  }

  /* ---------- dropdowns (DropdownMenu / Popover) ---------- */
  let openDd = null;
  function closeDd(focusBtn) {
    if (!openDd) return;
    openDd.pop.hidden = true; openDd.btn.setAttribute('aria-expanded', 'false');
    const scrim = $('#scrim'); if (scrim) scrim.hidden = true;
    if (focusBtn) openDd.btn.focus();
    openDd = null;
  }
  function toggleDd(btn) {
    const pop = document.getElementById(btn.getAttribute('aria-controls'));
    if (openDd && openDd.btn === btn) { closeDd(); return; }
    closeDd();
    if (btn.dataset.dd === 'ws') renderWsMenu();
    if (btn.dataset.dd === 'notif') renderNotifs();
    pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); openDd = { btn, pop };
    if (!wide() && pop.classList.contains('sheet-sm')) $('#scrim').hidden = false;
    const first = $('[role^="menuitem"], a, button', pop); if (first) first.focus({ preventScroll: true });
    log('opened', btn.dataset.dd);
  }
  function initDropdowns() {
    $$('[data-dd]').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); toggleDd(btn); }));
    document.addEventListener('click', e => { if (openDd && !openDd.pop.contains(e.target)) closeDd(); });
    document.addEventListener('keydown', e => {
      if (!openDd) return;
      if (e.key === 'Escape') { closeDd(true); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = $$('[role^="menuitem"], a.notif', openDd.pop);
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
      }
    });
  }

  /* ---------- workspace switcher ---------- */
  function renderWsButton() {
    const w = curWs(), b = $('#ws-btn'); if (!b) return;
    $('.ws-slot', b).innerHTML = mono(w, 30);
    $('.ws-name', b).textContent = w.name;
    b.setAttribute('aria-label', `Workspace: ${w.name}. Switch workspace`);
  }
  function renderWsMenu() {
    const cur = curWs(), m = $('#ws-menu'); if (!m) return;
    m.innerHTML = `<div class="pop-head"><h2 id="ws-menu-h">Your workspaces</h2></div>
      ${workspaces().map(w => `<button class="mi" type="button" role="menuitemradio" aria-checked="${w.id === cur.id}" data-ws="${w.id}">${mono(w, 36)}<span class="mi-text"><span>${esc(w.name)}</span><span class="mi-sub">${w.kind} · ${esc(w.role)}</span></span>${ic('check', 18, 'i-check')}</button>`).join('')}
      <p class="pop-note">${ic('lock', 16)}<span>Each workspace keeps its own papers and AI help. Nothing crosses from one workspace to another.</span></p>`;
    $$('[data-ws]', m).forEach(b => b.addEventListener('click', () => switchWs(b.dataset.ws)));
  }
  function switchWs(id) {
    closeDd();
    if (id === S.ws) return;
    S.ws = id; S.flash = `Now reading in <b>${esc(wsById(id).name)}</b>`; save();
    log('switched workspace to', id);
    const u = new URL(location.href); u.searchParams.delete('ws'); u.hash = '';
    if (u.href === location.href) location.reload(); else location.href = u.href;
  }

  /* ---------- notifications ---------- */
  const notifs = () => D.notifications.map(n => Object.assign({}, n, { unread: !!n.unread && !S.read.includes(n.id) }));
  function renderBell() {
    const b = $('#bell-btn'); if (!b) return;
    const n = notifs().filter(x => x.unread).length;
    $('.bell-count', b).hidden = !n; $('.bell-count', b).textContent = n;
    b.setAttribute('aria-label', n ? `Notifications, ${n} unread` : 'Notifications');
  }
  function renderNotifs() {
    const p = $('#notif-panel'); if (!p) return;
    const list = notifs(), unread = list.filter(x => x.unread).length;
    p.innerHTML = `<div class="pop-head"><h2>Notifications</h2>${unread ? '<button class="btn btn-ghost btn-sm" type="button" id="mark-read">Mark all as read</button>' : ''}</div>
      ${list.map(n => `<a class="notif ${n.unread ? 'unread' : ''}" href="${n.href}" data-n="${n.id}">${n.who ? (n.who.length > 1 ? avstack(n.who) : av(person(n.who[0]), 36)) : `<span class="n-ic">${n.icon === 'seal' ? seal(18) : ic(n.icon || 'bell', 18)}</span>`}<span><span class="n-text">${n.html}</span><span class="n-when">${esc(n.when)}${n.unread ? ' · New' : ''}</span></span>${n.unread ? '<span class="n-dot" aria-hidden="true"></span>' : ''}</a>`).join('')}
      <p class="pop-foot">That’s everything from the last 30 days.</p>`;
    $$('[data-n]', p).forEach(a => a.addEventListener('click', () => { if (!S.read.includes(a.dataset.n)) { S.read.push(a.dataset.n); save(); } }));
    const mr = $('#mark-read', p);
    if (mr) mr.addEventListener('click', e => { e.stopPropagation(); S.read = D.notifications.map(n => n.id); save(); renderNotifs(); renderBell(); $('#bell-btn').focus(); toast('All caught up'); });
  }

  /* ---------- avatar menu and settings ---------- */
  function initAvatar() {
    const s = $('#settings-open'); if (s) s.addEventListener('click', () => { closeDd(); openSettings(); });
    const o = $('#sign-out'); if (o) o.addEventListener('click', () => { S.signedIn = false; save(); log('signed out'); location.href = 'login.html'; });
  }
  function applyLook() {
    const r = document.documentElement;
    if (S.theme === 'light' || S.theme === 'dark') r.dataset.theme = S.theme; else delete r.dataset.theme;
    if (S.text) r.dataset.text = S.text; else delete r.dataset.text;
  }
  function openSettings() {
    const seg = (name, cur, opts) => `<div class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(cur) === String(v)}" data-set="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const mcp = () => S.mcp === 'on'
      ? `<div class="alert">${ic('check', 20)}<div><p class="alert-t">Your assistant is connected</p><p class="alert-d">It reads only the workspace you’re in, the same way you do.</p><div class="actions"><button type="button" class="btn btn-outline btn-sm" id="mcp-off">Disconnect</button></div></div></div>`
      : `<div class="alert">${ic('login', 20)}<div><p class="alert-t">Your assistant’s connection has signed out</p><p class="alert-d">Apps connected through MCP can’t read your workspaces until you sign in again. Nothing was shared while it was signed out.</p><div class="actions"><button type="button" class="btn btn-outline btn-sm" id="mcp-on">Sign in again</button></div></div></div>`;
    const body = () => `
      <div class="field"><span class="label" id="set-theme">Appearance</span>${seg('theme', S.theme, [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']])}</div>
      <div class="field"><span class="label">Reading text size</span>${seg('text', S.text, [[0, 'Default'], [1, 'Large'], [2, 'Larger']])}</div>
      <div class="field"><span class="label">Email</span><label class="check"><input type="checkbox" data-inline="1" id="set-digest" ${S.digest ? 'checked' : ''}><span>Send me a weekly digest of my clubs’ sessions<br><span class="muted small">Off unless you turn it on. One email a week, on Sundays.</span></span></label></div>
      <div class="field"><span class="label">AI questions</span><p class="muted">${esc(quota.long())}. The count resets at ${resetAt()}. Saved answers never use a question.</p></div>
      <div class="field"><span class="label">Connected assistant</span><div id="mcp-slot">${mcp()}</div></div>
      <div class="field"><span class="label">Data on this device</span><p class="muted small">Your reading position, saved answers and choices are kept in this browser.</p><div><button type="button" class="btn btn-outline btn-sm btn-danger" id="clear-data">Clear data on this device</button></div></div>`;
    const d = dialog({ title: 'Settings', desc: 'Changes apply right away.', body: body(), foot: '<button class="btn btn-primary" type="submit">Done</button>' });
    const wire = () => {
      $$('[data-set]', d).forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.set; S[k] = k === 'text' ? Number(b.dataset.v) : b.dataset.v; save(); applyLook();
        $$(`[data-set="${k}"]`, d).forEach(x => x.setAttribute('aria-checked', x === b));
        log('setting', k, '=', S[k]);
      }));
      $('#set-digest', d).addEventListener('change', e => { S.digest = e.target.checked; save(); toast(S.digest ? 'Weekly digest on' : 'Weekly digest off'); });
      const mcpWire = () => {
        const onB = $('#mcp-on', d), offB = $('#mcp-off', d);
        if (onB) onB.addEventListener('click', () => { S.mcp = 'on'; save(); $('#mcp-slot', d).innerHTML = mcp(); mcpWire(); toast('Assistant connected'); });
        if (offB) offB.addEventListener('click', () => { S.mcp = 'expired'; save(); $('#mcp-slot', d).innerHTML = mcp(); mcpWire(); toast('Assistant disconnected'); });
      };
      mcpWire();
      $('#clear-data', d).addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } log('cleared local data'); location.href = 'index.html'; });
    };
    wire();
  }

  /* ---------- global search (people, clubs, and papers in this workspace only) ---------- */
  function initSearch() {
    const box = $('#gsearch'), input = $('#gq'), res = $('#gq-results');
    if (!box || !input) return;
    let sel = -1;
    const close = () => { res.hidden = true; input.setAttribute('aria-expanded', 'false'); sel = -1; };
    const render = () => {
      const q = input.value.trim().toLowerCase(), w = curWs();
      if (!q) {
        if (box.classList.contains('open')) { res.hidden = false; res.innerHTML = `<p class="gs-hint">Search people, clubs, and the papers in ${esc(w.name)}.</p>`; } else close();
        return;
      }
      const hit = s => s.toLowerCase().includes(q);
      const ppl = D.people.filter(p => p.id !== D.me && hit([p.name, p.head, p.field, p.inst, p.city].join(' '))).slice(0, 4);
      const cls = D.clubs.filter(c => hit([c.name, c.tags.join(' '), c.place].join(' '))).slice(0, 4);
      const pps = papersIn(w.id).filter(p => hit([p.title, p.short || ''].join(' '))).slice(0, 4);
      let i = 0;
      const item = (h, lead, t, d) => `<a class="gs-item" role="option" id="gs-${i++}" href="${h}" aria-selected="false">${lead}<span><span class="t">${t}</span><br><span class="d">${d}</span></span></a>`;
      const group = (label, items) => items.length ? `<div role="group" aria-label="${label}"><p class="gs-group" aria-hidden="true">${label}</p>${items.join('')}</div>` : '';
      const html = group('People', ppl.map(p => item(href.person(p.id), av(p, 36), esc(p.name), esc(`${p.head} · ${p.inst}`))))
        + group('Clubs', cls.map(c => item(href.club(c.id), mono(c, 36), esc(c.name), esc(`${stats(c).members} members · ${c.policy}`))))
        + group(`Papers in ${w.name}`, pps.map(p => item(href.paper(p.id), `<span class="n-ic">${ic('file', 18)}</span>`, esc(p.title), esc(p.short || ''))));
      res.innerHTML = html || `<div class="gs-empty"><b>No results for “${esc(input.value.trim())}”</b>People, clubs and the papers in ${esc(w.name)} were searched. Papers in your other workspaces never show up here.</div>`;
      res.hidden = false; input.setAttribute('aria-expanded', 'true'); sel = -1;
      log('search', JSON.stringify(q), '→', ppl.length + cls.length + pps.length, 'results');
    };
    const move = d => {
      const items = $$('.gs-item', res); if (!items.length) return;
      sel = (sel + d + items.length) % items.length;
      items.forEach((x, k) => x.setAttribute('aria-selected', k === sel));
      input.setAttribute('aria-activedescendant', items[sel].id);
      items[sel].scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('input', render);
    input.addEventListener('focus', () => { if (input.value.trim()) render(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { const items = $$('.gs-item', res); const t = items[sel] || items[0]; if (t) { e.preventDefault(); location.href = t.getAttribute('href'); } }
      else if (e.key === 'Escape') { if (box.classList.contains('open')) closeOverlay(); else { input.value = ''; close(); input.blur(); } }
    });
    document.addEventListener('click', e => { if (!box.contains(e.target) && !box.classList.contains('open')) close(); });
    const openBtn = $('#search-open');
    const closeOverlay = () => { box.classList.remove('open'); close(); if (openBtn) openBtn.focus(); };
    if (openBtn) openBtn.addEventListener('click', () => { box.classList.add('open'); input.focus(); render(); });
    const cancel = $('.gs-cancel', box); if (cancel) cancel.addEventListener('click', closeOverlay);
    document.addEventListener('keydown', e => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('#dialog').open) { e.preventDefault(); if (wide()) input.focus(); else if (openBtn) openBtn.click(); }
    });
  }

  /* ---------- the ranking's "why", shown wherever a fair score is ---------- */
  function whyRank(c) {
    const s = stats(c), v = s.v, R = s.R, M = D.M, C = D.C;
    dialog({
      title: `Why ${esc(c.name)} ranks ${rankOf(c)} of ${D.clubs.length}`,
      desc: 'Every club’s score blends its own average with the platform average, weighted by how many members rated it.',
      body: `<div class="score"><span class="score-n">${s.fair.toFixed(2)}</span><span class="score-s"><b>Fair score</b><br>${R.toFixed(2).replace(/0$/, '')} average from ${plural(v, 'rating')}</span></div>
        <p class="formula-box">${v}/(${v}+${M}) × ${R.toFixed(2).replace(/0$/, '')} + ${M}/(${v}+${M}) × ${C} = ${s.fair.toFixed(2)}</p>
        <p class="muted">With few ratings a club stays near the platform average of ${C}. As more members rate it, its own average takes over. That’s why one five-star vote can’t beat many strong reviews.</p>`,
      foot: '<button class="btn btn-primary" type="submit">Got it</button>',
    });
    log('why rank', c.id, s.fair.toFixed(2));
  }

  /* ---------- club actions shared by pages ---------- */
  function join(cid) {
    const c = club(cid); S.member[cid] = 'member'; delete S.req[cid]; changed();
    toast(`You joined <b>${esc(c.name)}</b>`, { undo: () => { delete S.member[cid]; changed(); } });
    log('joined', cid);
  }
  function leave(cid) {
    const c = club(cid), was = S.member[cid], wsWas = S.ws;
    delete S.member[cid]; if (S.ws === cid) S.ws = 'personal'; changed();
    toast(`You left <b>${esc(c.name)}</b>`, { undo: () => { S.member[cid] = was; S.ws = wsWas; changed(); } });
    log('left', cid);
  }

  /* ---------- boot ---------- */
  applyLook();
  if (!S.signedIn && screen !== 'login') { location.replace('login.html'); return; }
  const wsParam = param('ws');
  if (wsParam && wsParam !== S.ws && wsById(wsParam)) { S.ws = wsParam; S.flash = `Now reading in <b>${esc(wsById(wsParam).name)}</b>`; save(); log('workspace from link:', wsParam); }
  if (!wsById(S.ws)) { S.ws = 'personal'; save(); }

  window.CS = {
    D, S, save, on, changed, log, $, $$, esc, ic, seal, mark, param, reduced, wide, plural,
    person, club, paper, av, avstack, mono, href, roleIn, stats, ranked, rankOf,
    workspaces, wsById, curWs, papersIn, paperStatus, homeOf, quota, toast, dialog, switchWs, join, leave, whyRank,
    closeDd, renderBell,
  };

  initDropdowns(); renderWsButton(); renderBell(); initAvatar(); initSearch();
  on(() => { renderWsButton(); renderBell(); });
  if (S.flash) { const f = S.flash; S.flash = ''; save(); setTimeout(() => toast(f), 60); }
  log('page ready:', screen, '· workspace', S.ws);
})();
