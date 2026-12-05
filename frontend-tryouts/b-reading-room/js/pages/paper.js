/* Paper: the reading room. A quiet reader (contents, text size, progress, "you stopped here")
   with the AI dock: labor-illusion steps, a streamed answer with citation chips, a highlight on the
   cited passage, a saved second open, and the honest quota. Rendered by ?id=; the workspace decides
   whether the paper exists here at all. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, curWs, papersIn, paperStatus, homeOf, quota, toast, changed, save, reduced, wide, log } = CS;

  const id = CS.param('id') || 'attention';
  const p = CS.paper(id), ws = curWs();
  const main = $('#main');
  const setTitle = t => { document.title = `${t} · CedarScholar`; $('#rb-title').textContent = t; };
  const bareBar = () => { ['#toc-btn', '#ai-open'].forEach(s => { const b = $(s); if (b) b.hidden = true; }); $('#readerbar').classList.add('titled'); };

  /* ---------- the paper isn't here: not found, or in another workspace ---------- */
  if (!p) {
    setTitle('Paper not found');
    main.innerHTML = `<div class="blocked">${'<span class="empty-ic">' + ic('file', 26) + '</span>'}<h1>We couldn’t find that paper</h1><p>The link may be old, or the paper was removed from its workspace.</p><div class="actions"><a class="btn btn-primary" href="library.html">Back to the library</a></div></div>`;
    bareBar();
    log('paper not found:', id); return;
  }
  if (!papersIn(ws.id).some(x => x.id === p.id)) {
    const home = homeOf(p);
    setTitle('Not found in this workspace');
    main.innerHTML = `<div class="blocked"><span class="empty-ic">${ic('lock', 26)}</span><h1>Not found in this workspace</h1>
      <p>There’s no paper at this link in <b>${esc(ws.name)}</b>. Papers stay inside the workspace they were added to, so a link can’t carry them across.</p>
      ${home ? `<p>You’re a member of <b>${esc(home.name)}</b>, where it lives.</p>` : '<p>If someone shared this link with you, ask them which workspace it’s in.</p>'}
      <div class="actions">${home ? `<button class="btn btn-primary" type="button" id="go-home">Switch to ${esc(home.name)}</button>` : ''}<a class="btn btn-outline" href="library.html">Back to the library</a></div></div>`;
    if (home) $('#go-home').addEventListener('click', () => CS.switchWs(home.id));
    bareBar();
    log('paper', id, 'not in workspace', ws.id, home ? '(lives in ' + home.id + ')' : '');
    return;
  }

  /* ---------- the article ---------- */
  setTitle(p.title);
  const secs = D.sections;
  const secName = sid => (secs.find(s => s.id === sid) || {}).h || '';
  const stepName = s => s === 'abs' ? 'Reading the abstract' : s === 'search' ? 'Searching this paper' : `Reading §${s} ${secName(s)}`;
  const where = ws.kind === 'Club' ? 'the club' : ws.kind === 'Lab' ? 'the lab' : 'you';
  const st = paperStatus(p);
  const club = CS.club(ws.id);
  const pos = S.pos[p.id] || { pct: 0, sec: 'abs' };

  const header = `<header>
      <p class="p-ws">${ic('lock', 14)} ${p.draft ? `Private draft · only members of ${esc(ws.name)} can see it` : `In ${esc(ws.name)}`}</p>
      <h1 id="p-title">${esc(p.title)}</h1>
      <p class="p-authors">${esc(p.authors)}</p>
      <div class="meta-line p-meta"><span>${esc(p.venue)}</span>${p.arxiv ? `<span><a class="link" data-inline="1" href="https://arxiv.org/abs/${p.arxiv}" target="_blank" rel="noopener">arXiv ${p.arxiv}</a></span>` : ''}${p.minutes ? `<span>${ic('clock', 15)} ${p.minutes} min read</span>` : ''}</div>
      ${p.reader ? `<div class="p-actions"><button class="btn btn-ai" type="button" data-open-ai>${ic('sparkles', 18)} Read with AI</button>${club && club.session && club.session.paper === p.id ? `<span class="muted small">Focus paper for ${esc(club.session.when)}</span>` : ''}</div>` : ''}
    </header>`;

  const secHTML = s => `<h2 id="s-${s.id.replace(/\./g, '-')}">${s.id === 'abs' ? 'Abstract' : `<span class="secn">${s.id}</span>${s.h}`}</h2>`
    + s.ps.map(x => x.startsWith('F:') ? `<p class="formula">${x.slice(2)}</p>` : `<p><span class="pass" data-sec="${s.id}">${x}</span></p>`).join('');

  let body;
  if (p.reader) {
    body = secs.map(s => (s.id === pos.sec && s.id !== 'abs' ? `<p class="stop" id="resume">${ic('bookmark', 14)} You stopped here</p>` : '') + secHTML(s)).join('')
      + `<p class="p-end">${ic('check', 16)} End of the sections the club reads. Figures, tables and references are in the PDF on arXiv.</p>`;
  } else {
    const note = st === 'ok' ? `<div class="alert">${ic('check', 20)}<div><p class="alert-t">Indexed</p><p class="alert-d">${p.draft ? 'Search in this lab covers its text.' : 'Keyword and meaning search cover its full text.'} The reader shows the abstract for this paper${p.arxiv ? '; the full paper is on arXiv' : ''}.</p></div></div>`
      : st === 'run' ? `<div class="alert">${ic('clock', 20)}<div><p class="alert-t">Indexing ${p.done} / ${p.pages} pages</p><span class="progress" style="margin:8px 0" role="progressbar" aria-label="Indexing progress" aria-valuemin="0" aria-valuemax="${p.pages}" aria-valuenow="${p.done}"><i style="width:${Math.round(p.done / p.pages * 100)}%"></i></span><p class="alert-d">Keyword search works on the pages done so far. AI help opens when indexing finishes.</p></div></div>`
      : st === 'fail' ? `<div class="alert alert-bad">${ic('alert', 20)}<div><p class="alert-t">Indexing failed</p><p class="alert-d">${esc(p.why)}</p><div class="actions"><button class="btn btn-outline btn-sm" type="button" id="retry">${ic('retry', 16)} Retry with text recognition</button></div></div></div>`
      : `<div class="alert">${ic('clock', 20)}<div><p class="alert-t">Queued for indexing</p><p class="alert-d">It’s read page by page. You’ll get a notification when search and AI help are ready.</p></div></div>`;
    body = (p.abstract ? `<h2 id="s-abs">Abstract</h2>${p.abstract.map(t => `<p>${esc(t)}</p>`).join('')}` : '') + `<div class="p-note">${note}</div>`;
  }
  $('#article').innerHTML = header + `<div class="prose">${body}</div>`;
  const r = $('#retry'); if (r) r.addEventListener('click', () => { S.retry[p.id] = true; changed(); toast('Queued again with text recognition'); location.reload(); });

  /* ---------- contents ---------- */
  const tocItems = p.reader ? secs : (p.abstract ? [{ id: 'abs', h: 'Abstract' }] : []);
  const tocList = `<div class="toc-list">${tocItems.map(s => `<a href="#s-${s.id.replace(/\./g, '-')}" data-toc="${s.id}" role="menuitem"><span class="n">${s.id === 'abs' ? '' : s.id}</span><span>${s.h}</span></a>`).join('')}</div>`;
  $('#toc').innerHTML = `<h2>Contents</h2>${tocList}`;
  $('#toc-menu').innerHTML = `<div class="pop-head"><h2>Contents</h2></div>${tocList}`;
  $$('#toc-menu a').forEach(a => a.addEventListener('click', () => CS.closeDd()));
  $$('#toc a').forEach(a => a.removeAttribute('role'));
  if (!tocItems.length) $('#toc-btn').hidden = true;

  /* ---------- text size and theme ---------- */
  function renderAa() {
    const item = (k, v, l) => `<button class="mi" type="button" role="menuitemradio" aria-checked="${String(S[k]) === String(v)}" data-aa="${k}" data-v="${v}"><span class="mi-text">${l}</span>${ic('check', 18, 'i-check')}</button>`;
    $('#aa-menu').innerHTML = `<div class="pop-head"><h2>Text size</h2></div>${item('text', 0, 'Default')}${item('text', 1, 'Large')}${item('text', 2, 'Larger')}<div class="pop-sep"></div><div class="pop-head"><h2>Theme</h2></div>${item('theme', 'system', 'Match the system')}${item('theme', 'light', 'Light')}${item('theme', 'dark', 'Dark')}`;
    $$('[data-aa]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.aa; S[k] = k === 'text' ? Number(b.dataset.v) : b.dataset.v; save();
      const root = document.documentElement;
      if (S.theme === 'light' || S.theme === 'dark') root.dataset.theme = S.theme; else delete root.dataset.theme;
      if (S.text) root.dataset.text = S.text; else delete root.dataset.text;
      renderAa(); $(`[data-aa="${k}"][data-v="${b.dataset.v}"]`).focus(); log('reader', k, '=', S[k]);
    }));
  }
  renderAa();

  /* ---------- scroll: progress, quiet bar, current section, saved position ---------- */
  const bar = $('#readerbar'), prog = $('#read-progress i');
  let lastY = scrollY, saveT = 0;
  function onScroll() {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    const pct = max > 0 ? Math.min(100, Math.round(y / max * 100)) : 0;
    prog.style.width = pct + '%';
    if (y > 140 && y > lastY + 6) bar.classList.add('away'); else if (y < lastY - 6 || y < 140) bar.classList.remove('away');
    bar.classList.toggle('titled', y > 220);
    lastY = y;
    const hs = $$('.prose h2'); let cur = hs[0];
    hs.forEach(h => { if (h.getBoundingClientRect().top < innerHeight * 0.35) cur = h; });
    const sid = cur ? cur.id.slice(2).replace(/-/g, '.') : 'abs';
    $$('[data-toc]').forEach(a => a.setAttribute('aria-current', a.dataset.toc === sid));
    if (p.reader && pct > 2) { clearTimeout(saveT); saveT = setTimeout(() => { S.pos[p.id] = { pct, sec: sid }; save(); }, 500); }
  }
  addEventListener('scroll', onScroll, { passive: true });

  /* ---------- the AI dock ---------- */
  const dock = $('#dock');
  const A = { mode: null, run: 0, busy: false, lastQ: '' };
  const setOpen = open => { const o = open || wide(); dock.dataset.open = o ? 1 : 0; $('#dock-head').setAttribute('aria-expanded', o); };
  const updateQuota = () => { $('#quota-s').textContent = quota.short(); $('#quota-s').classList.toggle('out', quota.left() <= 0); $('#quota-l').textContent = quota.long(); };
  $('#dock-head').addEventListener('click', () => { if (!wide()) setOpen(dock.dataset.open !== '1'); });
  $$('[data-open-ai], #ai-open').forEach(b => b.addEventListener('click', () => { setOpen(true); const t = $('#dock [role="tab"]'); if (t && wide()) t.focus(); }));
  addEventListener('resize', () => setOpen(dock.dataset.open === '1'));
  setOpen(false);
  updateQuota();

  if (!p.reader) {
    const why = st === 'run' ? 'AI help opens when indexing finishes.' : st === 'fail' ? 'AI help needs the text, so retry indexing first.' : 'Read with AI works on papers open in the reader. This one shows its abstract only for now.';
    $('#dock-panel').innerHTML = `<div class="dock-off"><p>${why}</p><p class="muted small">${esc(quota.long())}. Nothing is used until you ask.</p></div>`;
  } else {
    const tabs = D.modes.map(m => `<button type="button" role="tab" id="tab-${m.id}" aria-selected="false" aria-controls="dock-body" data-mode="${m.id}">${m.label}</button>`).join('');
    $('#dock-modes').innerHTML = tabs;
    $$('#dock-modes [role="tab"]').forEach(b => b.addEventListener('click', () => runMode(b.dataset.mode)));
    $('#ask').addEventListener('submit', e => { e.preventDefault(); const q = $('#ask-q').value.trim(); if (!q) { $('#ask-q').focus(); return; } $('#ask-q').value = ''; ask(q); });
    $('#dock-foot').textContent = `Reads only the papers in ${ws.name}. `;
    showMenu();
  }

  function setBody(h) { $('#dock-body').innerHTML = h; wireBody(); }
  function wireBody() {
    $$('#dock-body [data-cite]').forEach(b => b.addEventListener('click', () => cite(b.dataset.cite)));
    $$('#dock-body [data-mode-go]').forEach(b => b.addEventListener('click', () => runMode(b.dataset.modeGo)));
    $$('#dock-body [data-suggest]').forEach(b => b.addEventListener('click', () => ask(b.textContent)));
  }
  function saved(k) { return !!S.ai[`${p.id}:${k}`]; }
  function showMenu() {
    setBody(`<p class="dock-intro">Pick a way into this paper. Every answer points to the passage it came from.</p>
      <div class="mode-list">${D.modes.map(m => `<button type="button" data-mode-go="${m.id}"><b>${m.label}</b><span>${m.d}</span>${m.id !== 'ask' && saved(m.id) ? `<span class="saved">${ic('bookmark', 13)} Saved for ${where} · opens without using a question</span>` : ''}</button>`).join('')}</div>`);
  }
  function selectMode(m) {
    A.mode = m;
    $$('#dock-modes [role="tab"]').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m));
    $('#ask').hidden = m !== 'ask';
  }
  const tokens = segs => { const t = []; segs.forEach(([txt, c]) => { if (txt === '\n') { t.push({ br: 1 }); return; } txt.split(' ').forEach(w => w && t.push({ w })); if (c) t.push({ c }); }); return t; };
  const answerHTML = (toks, typing) => {
    let h = '<div class="ans"><p>';
    toks.forEach((t, i) => {
      if (t.br) h += '</p><p>';
      else if (t.c) h += ` <button class="cite" type="button" data-cite="${t.c}" data-inline="1" aria-label="Show the passage in section ${t.c}">§${t.c}</button>`;
      else h += (i && !toks[i - 1].br ? ' ' : '') + esc(t.w);
    });
    return h + (typing ? '<span class="caret" aria-hidden="true"></span>' : '') + '</p></div>';
  };
  const rateLimit = head => {
    const ready = D.modes.filter(m => m.id !== 'ask' && saved(m.id));
    return head + `<div class="alert alert-ai">${ic('clock', 20)}<div><p class="alert-t">You’ve asked 20 questions this hour.</p><p class="alert-d">You can ask again at ${quota.resetAt()}. Saved summaries still open.</p>${ready.length ? `<div class="actions">${ready.map(m => `<button class="btn btn-outline btn-sm" type="button" data-mode-go="${m.id}">${ic('bookmark', 16)} ${m.label}</button>`).join('')}</div>` : ''}</div></div>`;
  };

  function generate(segs, steps, key, q) {
    const run = ++A.run;
    const head = q ? `<p class="q">“${esc(q)}”</p>` : '';
    A.busy = false;
    const k = `${p.id}:${key}`;
    if (S.ai[k]) { setBody(head + `<p class="ai-status saved">${ic('bookmark', 14)} Saved for ${where} · no AI question used</p>` + answerHTML(tokens(segs))); log('AI', key, 'opened from saved'); return; }
    if (quota.left() <= 0) { setBody(rateLimit(head)); log('AI', key, 'blocked: rate limit'); return; }
    quota.use(); updateQuota(); A.busy = true;
    log('AI', key, 'started');
    const toks = tokens(segs);
    let i = 0, n = 0;
    const stepsHTML = () => `<p class="ai-status">${ic('sparkles', 14)} Working through the paper…</p><ul class="steps">${steps.map((s, j) => j < i ? `<li>${ic('check', 16)} ${esc(stepName(s))}</li>` : j === i ? `<li class="now"><span class="dot" aria-hidden="true"></span> ${esc(stepName(s))}…</li>` : '').join('')}</ul>`;
    const stream = () => {
      if (run !== A.run) return;
      n = reduced() ? toks.length : Math.min(toks.length, n + 2);
      const done = n >= toks.length;
      setBody(head + (done ? `<p class="ai-status saved">${ic('bookmark', 14)} Saved for ${where}. Opening it again won’t use a question.</p>` : `<p class="ai-status">${ic('sparkles', 14)} Writing…</p>`) + answerHTML(toks.slice(0, n), !done));
      if (done) { S.ai[k] = true; save(); A.busy = false; log('AI', key, 'done and saved'); } else setTimeout(stream, 55);
    };
    const tick = () => {
      if (run !== A.run) return;
      if (i < steps.length) { setBody(head + stepsHTML()); i++; setTimeout(tick, reduced() ? 160 : 620); return; }
      stream();
    };
    tick();
  }
  function runMode(m) {
    if (m === A.mode && A.busy) { setOpen(true); return; }
    selectMode(m); setOpen(true);
    if (m === 'ask') {
      if (A.lastQ) ask(A.lastQ);
      else { A.run++; setBody(`<p class="dock-intro">Ask anything about this paper. Answers cite the sections they come from. Each new question uses 1 of your ${D.quotaMax} this hour.</p><div class="sugg">${D.suggestions.map(s => `<button type="button" data-suggest>${esc(s)}</button>`).join('')}</div>`); }
      if (wide()) $('#ask-q').focus();
      return;
    }
    generate(D.answers[m], D.steps[m], m);
  }
  function ask(q) {
    q = q.trim(); if (!q) return;
    A.lastQ = q; selectMode('ask'); setOpen(true);
    const rule = D.askRules.find(([re]) => re.test(q));
    const segs = rule ? rule[1] : D.askFallback;
    generate(segs, ['search', ...new Set(segs.map(s => s[1]).filter(Boolean))], 'ask:' + q.toLowerCase(), q);
  }
  function cite(sec) {
    if (!wide()) setOpen(false);
    $$('.pass.on').forEach(e => e.classList.remove('on'));
    const ps = $$(`.pass[data-sec="${CSS.escape(sec)}"]`); if (!ps.length) return;
    ps[0].scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    setTimeout(() => ps.forEach(x => x.classList.add('on')), reduced() ? 0 : 380);
    log('cite §' + sec);
  }

  /* ---------- arriving: resume, a cited section, or a mode from Today ---------- */
  requestAnimationFrame(() => {
    const hl = CS.param('hl'), mode = CS.param('mode');
    if (location.hash === '#resume' && $('#resume')) $('#resume').scrollIntoView({ block: 'start' });
    else if (hl && p.reader) cite(hl);
    else if (location.hash.startsWith('#s-')) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView({ block: 'start' }); }
    if (mode && p.reader && D.answers[mode]) runMode(mode);
    onScroll();
  });
  log('reader', p.id, 'in', ws.id, '· status', st);
})();
