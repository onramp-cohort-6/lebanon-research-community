/* Paper reader with AI help: modes stream with citations, saved answers open instantly, Ask cites the passage,
   the quota is shown honestly, and a paper from another workspace is "Not found in this workspace". */
{
  const { D, S, $, $$, esc, icon, av, RM, hhmm, qp, A, F, toast, save } = CS;
  const pid = qp('id'), p = D.papers[pid], wsParam = qp('ws');
  if (wsParam && wsParam !== S.ws && CS.wsById(wsParam)) { S.ws = wsParam; save(); CS.refresh(); }
  let mode = 'summary', live = null, timer = 0;
  const fresh = {};
  const st = () => (S.ai[pid] = S.ai[pid] || { saved: [...(p.saved || [])], thread: [] });
  const savedFor = () => ({ Club: 'the club', Lab: 'the lab', Personal: 'you' }[CS.ws().kind]);
  const secName = id => { const s = p.sections.find(x => x[0] === id); return s ? s[1] : ''; };
  const secLabel = id => (id === 'abs' ? 'Abstract' : `§${id} ${secName(id)}`);
  const chip = id => (id === 'abs' ? 'Abstract' : `§${id}`);
  const fmt = t => esc(t).replace(/\[([\w.]+)\]/g, (_, s) => `<button class="cite" type="button" data-act="cite" data-id="${s}" data-inline="1" aria-label="Show the passage: ${esc(secLabel(s))}">${chip(s)}</button>`);
  const quota = () => (S.quota.left > 0 ? `${S.quota.left} of 20 questions left this hour` : `0 of 20 left · resets ${hhmm(S.quota.resetAt)}`);
  const rateLimit = () => `<div class="alert warn">${icon('clock')}<div><b class="small">You've asked 20 questions this hour.</b><p class="small">You can ask again at ${hhmm(S.quota.resetAt)}. Saved summaries still open.</p></div></div>`;

  /* Streaming, with the work shown first (labour illusion built from the sections the answer cites) */
  const liveHTML = () => {
    if (live.step < live.steps.length) return `<ol class="working" aria-label="What the AI is doing">${live.steps.slice(0, live.step + 1).map((s, i) => `<li>${i < live.step ? icon('check') : '<span class="dot" aria-hidden="true"></span>'}<span>${esc(s)}</span></li>`).join('')}</ol>`;
    return `<p class="xs muted row tight">${icon('check')}<span>Read ${live.secs.map(chip).join(', ')}</span></p><div class="answer">${fmt(live.toks.slice(0, live.i).join(''))}<span class="caret" aria-hidden="true"></span></div>`;
  };
  const finish = () => {
    if (!live) return;
    clearInterval(timer); const L = live; live = null;
    if (L.kind === 'ask') st().thread[L.qi].done = true;
    else { if (!st().saved.includes(L.kind)) st().saved.push(L.kind); fresh[L.kind] = true; }
    save();
  };
  const start = (kind, text, qi) => {
    const secs = [...new Set([...text.matchAll(/\[([\w.]+)\]/g)].map(m => m[1]))];
    live = { kind, qi, secs, toks: text.split(/(\s+)/), i: 0, step: 0, steps: [...secs.slice(0, 3).map(s => `Reading ${secLabel(s)}…`), 'Writing the answer with citations…'] };
    clearInterval(timer);
    let t = 0;
    timer = setInterval(() => {
      if (!live) { clearInterval(timer); return; }
      if (live.step < live.steps.length) { t += 40; if (t >= (RM.matches ? 80 : 420)) { t = 0; live.step++; } }
      else { live.i += RM.matches ? 12 : 2; if (live.i >= live.toks.length) { finish(); renderAI(); return; } }
      const el = $('#live'); if (el) el.innerHTML = liveHTML();
    }, 40);
  };

  const out = () => {
    const s = st();
    if (mode === 'ask') {
      const sugg = (p.qa || []).filter(x => !s.thread.some(t => t.q === x.q)).slice(0, 3);
      const th = s.thread.map((t, i) => `<li class="qa"><p class="q">${esc(t.q)}</p>${live && live.kind === 'ask' && live.qi === i ? `<div id="live">${liveHTML()}</div>`
        : `<div class="answer">${fmt(t.a)}</div><p class="aifoot">${t.free ? `${icon('info')}<span>Not in this paper, so it didn't count toward your limit.</span>` : `${icon('check')}<span>1 AI question used</span>`}</p>`}</li>`).join('');
      return `${th ? `<ol class="thread">${th}</ol>` : `<p class="small muted">Ask anything about this paper. Every answer points to the passage it came from.</p>`}
        ${S.quota.left <= 0 ? `<div class="mt">${rateLimit()}</div>` : `${sugg.length ? `<div class="row wrap tight mt">${sugg.map(x => `<button class="chip chip-sm" type="button" data-act="suggest" data-id="${esc(x.q)}">${esc(x.q)}</button>`).join('')}</div>` : ''}
        <form data-form="ask" class="askf"><label class="sr-only" for="askq">Ask this paper</label><input id="askq" class="input" placeholder="Ask about this paper" autocomplete="off" maxlength="200"><button class="btn btn-primary btn-icon" aria-label="Send question">${icon('send')}</button></form>
        <p class="xs muted mt-sm">Each answered question uses 1 of your 20 for this hour. Questions this paper can't answer are free.</p>`}`;
    }
    if (live && live.kind === mode) return `<div id="live">${liveHTML()}</div>`;
    if (s.saved.includes(mode)) return `<div class="answer">${fmt(p.ai[mode])}</div><p class="aifoot">${icon('bookmark')}<span>Saved for ${savedFor()} · ${fresh[mode] ? '1 AI question used' : 'no AI question used'}</span></p>`;
    if (S.quota.left <= 0) return rateLimit();
    const label = D.modes.find(m => m[0] === mode)[1];
    return `<div class="stack-sm"><p class="small">Nobody in ${esc(CS.ws().name)} has opened ${esc(label)} for this paper yet. Making it uses 1 of your ${S.quota.left} questions; after that it's saved for ${savedFor()}.</p><div><button class="btn btn-secondary btn-sm" data-act="make">${icon('sparkles')} Make ${esc(label)}</button></div></div>`;
  };

  const aiCard = () => {
    const s = CS.paperState(pid);
    const head = `<div class="card-body stack-sm"><div class="row between wrap"><h2 class="h3 row tight">${icon('sparkles')} AI help</h2><span class="quota ${S.quota.left <= 0 ? 'out' : ''}">${quota()}</span></div>
      <p class="xs muted row tight">${icon('lock')}<span>Reads only papers in ${esc(CS.ws().name)}.</span></p>`;
    if (s.st !== 'indexed') return `${head}<div class="mt">${CS.statusHTML(pid)}</div>${s.st === 'indexing' ? '<p class="small muted">You can read the paper now. AI help opens here when indexing finishes.</p>' : ''}</div>`;
    const modes = D.modes.filter(([k]) => k === 'ask' || (p.ai && p.ai[k]));
    return `${head}<div class="modes" role="tablist" aria-label="AI help modes">${modes.map(([k, l]) => `<button class="chip" type="button" role="tab" aria-selected="${mode === k}" aria-controls="ai-out" data-act="mode" data-id="${k}">${l}${k !== 'ask' && st().saved.includes(k) ? '<span class="sr-only"> (saved)</span>' : ''}</button>`).join('')}</div>
      <div id="ai-out" role="tabpanel" aria-live="polite" aria-busy="${!!live}">${out()}</div>
      ${mode !== 'ask' ? `<p class="xs muted">Saved answers open free. A new one uses 1 question, then it's saved for ${savedFor()}.</p>` : ''}</div>`;
  };
  const renderAI = () => { const el = $('#ai'); if (el) el.innerHTML = aiCard(); };

  const spendAndStream = () => { S.quota.left--; save(); start(mode, p.ai[mode]); };
  A.mode = el => { finish(); mode = el.dataset.id; if (st().saved.includes(mode)) delete fresh[mode]; if (mode !== 'ask' && !st().saved.includes(mode) && S.quota.left > 0) spendAndStream(); renderAI(); };
  A.make = () => { if (S.quota.left > 0) spendAndStream(); renderAI(); };
  const ask = q => {
    finish(); mode = 'ask';
    if (S.quota.left > 0) {
      const l = q.toLowerCase(), hit = (p.qa || []).find(x => x.k.some(k => l.includes(k)));
      if (hit) { S.quota.left--; st().thread.push({ q, a: hit.a }); start('ask', hit.a, st().thread.length - 1); }
      else st().thread.push({ q, a: p.fallback || D.aiFallback, free: true, done: true });
      save();
    }
    renderAI();
    const i = $('#askq'); if (i) i.focus({ preventScroll: true });
  };
  F.ask = f => { const v = f.querySelector('#askq').value.trim(); if (v) ask(v); };
  A.suggest = el => ask(el.dataset.id);
  A.cite = el => {
    const s = el.dataset.id, sec = document.getElementById(`sec-${s.replace(/\./g, '-')}`); if (!sec) return;
    $$('.passage.hl').forEach(x => x.classList.remove('hl'));
    const ps = sec.querySelector('.passage'); ps.classList.add('hl');
    ps.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'center' });
    ps.focus({ preventScroll: true });
    if (!CS.isDesk()) toast(`Showing ${secLabel(s)}`, 'Back to answer', () => $('#ai').scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' }));
  };

  const badge = () => {
    const s = CS.paperState(pid);
    if (s.st === 'indexed') return `<span class="status ok">${icon('checkc')} Indexed</span>`;
    if (s.st === 'indexing') return `<span class="status">${icon('loader', 'spin')} Indexing ${s.done} / ${s.total}</span>`;
    return `<span class="status err">${icon('alert')} Indexing failed</span>`;
  };
  const head = () => {
    const w = CS.ws(), c = w.kind === 'Club' ? D.clubs[w.id] : null, focus = c && c.next && c.next.paper === pid;
    return `<a class="crumb" href="library.html">${icon('chevl')} ${esc(w.name)} library</a>
      ${focus ? `<p class="small row tight">${av(c.next.host, 'xs')}<span>${esc(c.next.when.split(' ')[0])}'s focus paper, picked by <a data-inline="1" href="profile.html?id=${c.next.host}">${esc(D.people[c.next.host].name)}</a></span></p>` : ''}
      <h1 class="serif paper-title">${esc(p.title)}</h1>
      <p class="small">${esc(p.authors)}${p.draft ? '' : ` · ${esc(p.year)}`}</p>
      <p class="row wrap tight small">${p.ref ? `<span class="mono">${esc(p.ref)}</span>` : `<span class="badge">${icon('lock')} Private draft</span>`}${badge()}</p>
      ${p.progress ? `<div class="row small"><div class="progress grow" role="progressbar" aria-label="Your reading progress" aria-valuenow="${p.progress}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.progress}%"></i></div><span class="xs muted">${p.progress}% read</span></div>` : ''}`;
  };
  const body = () => `${p.sections.map(([id, t, x]) => `<section id="sec-${id.replace(/\./g, '-')}" class="psec"><h2 class="h3">${id === 'abs' ? '' : `<span class="secnum">§${id}</span> `}${esc(t)}</h2><p class="passage" tabindex="-1">${esc(x)}</p></section>`).join('')}
    <p class="xs muted">${p.sections.length > 1 ? 'Excerpts shown.' : 'The abstract is shown here.'} The full text is in ${CS.ws().kind === 'Club' ? "the club's" : "this workspace's"} copy of the PDF.</p>`;
  const toc = () => (p.sections.length > 1 ? `<p class="xs muted strong">On this page</p><ol class="toc-list">${p.sections.map(([id, t]) => `<li><a href="#sec-${id.replace(/\./g, '-')}">${id === 'abs' ? '' : `<span class="secnum">§${id}</span> `}${esc(t)}</a></li>`).join('')}</ol>` : '');
  const blocked = () => `<section class="card"><div class="empty"><span class="empty-icon">${icon('lock')}</span><div class="stack-sm">
    <h1 class="h2">Not found in this workspace</h1>
    <p>This link points to a paper that isn't in ${esc(CS.ws().name)}. Papers and AI help never cross between workspaces, so this one can't be shown here.</p>
    <p class="small muted">If you have it in another workspace, switch to that workspace to open it. If someone sent you the link, ask them to add the paper here.</p>
    <div class="row wrap tight"><button class="btn btn-primary btn-sm" type="button" data-menu aria-controls="ws-menu" aria-expanded="false">${icon('layers')} Switch workspace</button><a class="btn btn-outline btn-sm" href="library.html">Back to the library</a></div></div></div></section>`;
  const missing = () => `<section class="card"><div class="empty"><span class="empty-icon">${icon('file')}</span><div class="stack-sm"><h1 class="h2">Paper not found</h1><p class="small muted">This link doesn't match a paper. It may have been removed, or the link may be incomplete.</p><div><a class="btn btn-outline btn-sm" href="library.html">Back to the library</a></div></div></div></section>`;

  CS.page(() => {
    const ok = p && p.ws.includes(CS.ws().id);
    $('#reader').hidden = !ok; $('#paper-blocked').hidden = ok;
    if (!ok) { finish(); $('#paper-blocked').innerHTML = p ? blocked() : missing(); document.title = `${p ? 'Not found in this workspace' : 'Paper not found'} · CedarScholar`; return; }
    document.title = `${p.title.split(':')[0]} · CedarScholar`;
    $('#paper-head').innerHTML = head();
    $('#paper-body').innerHTML = body();
    $('#toc').innerHTML = toc();
    $('#toc').closest('.reader-toc').hidden = p.sections.length < 2;
    $('#reader').classList.toggle('no-toc', p.sections.length < 2);
    renderAI();
  });
}
