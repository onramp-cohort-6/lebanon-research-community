/* The paper reader, rendered by ?id= inside the workspace in ?ws= (or the one you're in).
   AI help: Summary, Plain English, Technical, Gaps & limits, Ask this paper. A new answer shows what the AI
   reads, then streams token by token with citations; it is saved for the workspace, so the next open is free.
   The cost is shown before every new answer, and the hourly limit says when questions come back. */
(() => {
  const { D, S, $, $$, esc, ic, param, RM, space, curWs, lib, holders, mono, empty, quota, resetAt, useQuestion, save, plural, progress } = CS;
  const pid = param('id') || 'attention', p = D.PAPERS[pid];
  const askedWs = param('ws');
  let ws = askedWs && space(askedWs) ? askedWs : curWs();
  const moved = !askedWs && p && p.url && !lib(ws).some(it => it.id === pid) && holders(pid)[0];
  if (moved) ws = moved.id;
  const w = space(ws);
  const item = p && lib(ws).find(it => it.id === pid);
  const unit = w.kind === 'Lab' ? 'lab' : w.kind === 'Club' ? 'club' : 'workspace';
  $('#main').classList.add(`k-${w.col}`);
  $('#crumbs').innerHTML = `<a href="library.html?ws=${ws}">${ic('arrow-left', 'i-sm')} ${esc(w.short)} papers</a>`;

  // A paper that isn't in this workspace: say so, and point to the workspace of yours that holds it
  if (!item) {
    document.title = 'Not found in this workspace · CedarScholar';
    const other = p && holders(pid).find(x => x.id !== ws);
    $('#reader').hidden = true;
    const nf = $('#paper-nf');
    nf.hidden = false;
    nf.innerHTML = `<div class="card">${empty('search-x', 'Not found in this workspace',
      `This paper isn't in ${w.name}. Papers and their AI answers never cross between workspaces.${other ? ` You're a member of ${other.name}, which holds it: open it there.` : ''}`,
      `${other ? `<a class="btn btn-primary" href="paper.html?id=${pid}&ws=${other.id}">Open it in ${esc(other.short)}</a>` : ''}<a class="btn btn-outline" href="library.html?ws=${ws}">Back to ${esc(w.short)} papers</a>`)}</div>`;
    return;
  }

  S.ws = ws;
  if (S.fresh[ws]) S.steps[ws] = { ...(S.steps[ws] || {}), paper: true };
  save();
  document.title = `${p.title.split(':')[0]} · CedarScholar`;
  const SEC = Object.fromEntries(D.SECS.map(s => [s.id, s]));
  const full = !!p.full, key = `${ws}:${pid}`;
  const failed = item.st === 'failed';
  const MODES = full ? D.MODES : failed || !p.sum ? [] : [['summary', 'Summary']];
  const LABEL = Object.fromEntries(D.MODES);
  const isSaved = m => full ? (S.saved[key] || []).includes(m) : m === 'summary';
  let mode = 'summary', job = null, timer = 0;
  const asks = [], fresh = {};

  /* ---------- The paper ---------- */
  function paintPaper() {
    const status = item.st === 'indexed' ? `<span class="badge badge-verified">${ic('check', 'i-sm')} Indexed</span>`
      : item.st === 'indexing' ? `<span class="badge">${ic('clock', 'i-sm')} Indexing ${item.done} / ${item.total}</span>`
      : `<span class="badge badge-fail">${ic('alert', 'i-sm')} Indexing failed</span>`;
    const reading = pid === D.READING.paper && ws === D.READING.ws;
    $('#paper-head').innerHTML = `
      <div class="tags">${item.focus ? `<span class="badge badge-k">${ic('calendar', 'i-sm')} Next session's paper</span>` : ''}${status}<span class="badge">${mono(w, 'xxs')} ${esc(w.short)}</span></div>
      <h1>${esc(p.title)}</h1>
      <p class="muted">${esc([p.by, p.year, p.ref].filter(Boolean).join(' · '))}</p>
      ${reading ? `<div class="progress-line">${progress(D.READING.pct, 100, 'Your reading progress')}<span class="sm muted">${D.READING.pct}% read</span></div>` : ''}
      ${p.url ? `<a class="btn btn-outline btn-sm" href="${p.url}" target="_blank" rel="noopener">Open on arXiv ${ic('external', 'i-sm')}</a>` : ''}`;
    const secs = full ? D.SECS : [D.SECS[0]];
    $('#paper-body').innerHTML = `${full ? '<p class="sm muted body-note">Reading view: the key passage of each section. Citations in AI answers point here.</p>' : `<p class="sm muted body-note">The reader shows the abstract${p.url ? '; the full text is on arXiv' : ''}.</p>`}
      ${secs.map(s => `<section class="sec" id="sec-${s.id}" tabindex="-1" aria-labelledby="h-${s.id}">
        ${reading && s.id === D.READING.sec ? '<p class="resume-tag">Where you stopped</p>' : ''}
        <h2 id="h-${s.id}">${esc(s.n)}</h2><p>${esc(s.id === 'abs' ? p.abs : s.t)}</p>
        <button class="btn btn-ghost btn-sm back-ai" type="button" data-action="back-ai" hidden>${ic('arrow-up', 'i-sm')} Back to the answer</button>
      </section>`).join('')}`;
  }

  /* ---------- AI help ---------- */
  function tok(str) {
    const out = [];
    str.split(/(\{\w+\})/).forEach(x => {
      if (!x) return;
      const m = x.match(/^\{(\w+)\}$/);
      if (m) out.push({ c: m[1] }); else (x.match(/\S+\s*|\s+/g) || []).forEach(t => out.push({ t }));
    });
    return out;
  }
  const textFor = (m, q) => !full ? p.sum : m === 'ask' ? (D.ASK.find(([re]) => re.test(q)) || [0, D.ASK_DEFAULT])[1] : D.ANS[m];
  const citeBtn = (id, inline) => `<button class="cite${inline ? ' inline' : ''}" type="button" data-action="cite" data-sec="${id}"${inline ? ' data-inline="1"' : ''} aria-label="Show the passage: ${esc(SEC[id].n)}">${esc(SEC[id].s)}</button>`;
  const tokHTML = (t, n) => t.slice(0, n).map(x => x.c ? citeBtn(x.c, true) : esc(x.t)).join('');
  function answerHTML(t, kind) {
    const cs = [...new Set(t.filter(x => x.c).map(x => x.c))];
    const meta = {
      saved: `${ic('check', 'i-sm')} Saved for the ${unit} · no AI question used`,
      fresh: `${ic('sparkles', 'i-sm')} Used 1 question · saved for the ${unit}, so it opens free next time`,
      ask: `${ic('sparkles', 'i-sm')} Used 1 question`,
      abstract: `${ic('check', 'i-sm')} Saved for the ${unit} · drawn from the abstract · no AI question used`
    }[kind];
    return `<div class="answer">${tokHTML(t, t.length)}</div><div class="sources"><span class="sm muted">Sources</span>${cs.map(c => citeBtn(c, false)).join('')}</div><p class="ai-meta">${meta}</p>`;
  }
  function workingHTML(j) {
    if (j.phase === 'reading') return `<p class="working">${ic('sparkles', 'i-sm pulse')} ${esc(D.STEPS[j.mode][j.step])}</p><div class="skels"><span class="skel" style="width:94%"></span><span class="skel" style="width:86%"></span><span class="skel" style="width:58%"></span></div>`;
    return `<p class="working">${ic('sparkles', 'i-sm pulse')} Writing from the passages it read…</p><div class="answer">${tokHTML(j.toks, j.n)}<span class="caret" aria-hidden="true"></span></div>`;
  }
  const limitHTML = () => `<div class="alert" role="status">${ic('clock')}<div><strong>You've asked ${D.QUOTA.max} questions this hour.</strong><p class="sm">You can ask again at ${resetAt()}. Saved answers still open.</p>${mode !== 'summary' ? '<button class="btn btn-outline btn-sm" type="button" data-action="mode" data-m="summary">Open the saved summary</button>' : ''}</div></div>`;
  function offerHTML(m) {
    const left = quota().left;
    return `<div class="offer"><p><strong>${esc(LABEL[m])} isn't saved for this ${unit} yet.</strong><span class="sm muted">Writing it uses 1 of your ${plural(left, 'question')} left this hour. Then it's saved, and opens free for every member.</span></p>
      <button class="btn btn-primary" type="button" data-action="generate">${ic('sparkles', 'i-sm')} Write it · 1 question</button></div>`;
  }
  function askHTML() {
    let h = '';
    if (!asks.length) h += `<p class="sm muted">Ask anything about this paper. Each answer cites the passage it comes from.</p><div class="suggest">${D.SUGG.map(q => `<button class="chip" type="button" data-action="ask-s" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
    h += asks.map(j => `<div class="qa"><p class="q">${esc(j.q)}</p>${j.phase === 'done' ? answerHTML(j.toks, 'ask') : workingHTML(j)}</div>`).join('');
    if (quota().left <= 0) h += limitHTML();
    return h;
  }
  function bodyHTML() {
    if (!MODES.length) return `<div class="alert">${ic('alert')}<div><strong>AI help needs the paper's text</strong><p class="sm">${esc(item.reason || 'This paper is not indexed yet.')} Retry indexing from the library and AI help opens here.</p><a class="btn btn-outline btn-sm" href="library.html?ws=${ws}">Go to the library</a></div></div>`;
    if (mode === 'ask') return askHTML();
    if (job && job.mode === mode && job.phase !== 'done') return workingHTML(job);
    if (!full) return answerHTML(tok(p.sum), 'abstract') + (item.st === 'indexing' ? `<p class="sm muted">${ic('info', 'i-sm')} Indexing ${item.done} / ${item.total} pages: AI help covers the pages read so far.</p>` : '');
    if (isSaved(mode)) return answerHTML(tok(textFor(mode)), fresh[mode] ? 'fresh' : 'saved');
    return quota().left > 0 ? offerHTML(mode) : limitHTML();
  }
  function paintAI() {
    const left = quota().left;
    $('#ai-head').innerHTML = `${mono(w, 'sm')}<div><h2 id="ai-h">AI help</h2><p class="sm muted">in ${esc(w.name)}</p></div>`;
    $('#ai-privacy').innerHTML = `${ic('lock', 'i-sm')} Reads only this ${unit}'s papers. Nothing leaves the ${unit}.`;
    $('#ai-modes').innerHTML = MODES.map(([k, l]) => `<button role="tab" type="button" class="mode" id="tab-${k}" data-action="mode" data-m="${k}" aria-selected="${mode === k}" aria-controls="ai-body" tabindex="${mode === k ? 0 : -1}">${esc(l)}${isSaved(k) && k !== 'ask' ? `${ic('check', 'i-sm')}<span class="sr-only"> (saved)</span>` : ''}</button>`).join('');
    $('#ai-modes').hidden = MODES.length < 2;
    const body = $('#ai-body');
    body.innerHTML = bodyHTML();
    body.setAttribute('aria-busy', String(!!(job && job.phase !== 'done')));
    body.setAttribute('aria-labelledby', `tab-${mode}`);
    const askOn = full && mode === 'ask';
    $('#ask-form').hidden = !askOn;
    $('#askq').disabled = $('#askbtn').disabled = left <= 0;
    $('#quota').innerHTML = !full ? `${ic('info', 'i-sm')} Summaries from the abstract are free.` : left > 0 ? `${ic('sparkles', 'i-sm')} ${left} of ${D.QUOTA.max} questions left this hour · saved answers are free` : `${ic('clock', 'i-sm')} No questions left this hour. You can ask again at ${resetAt()}.`;
    if (askOn && innerWidth >= 1024) body.scrollTop = body.scrollHeight;
  }

  function finishJob(j) {
    clearTimeout(timer);
    j.n = j.toks.length; j.phase = 'done';
    useQuestion();
    if (j.mode !== 'ask') { S.saved[key] = [...new Set([...(S.saved[key] || []), j.mode])]; fresh[j.mode] = true; }
    save();
  }
  function startJob(m, q) {
    clearTimeout(timer);
    const j = { mode: m, q, toks: tok(textFor(m, q)), n: 0, phase: 'reading', step: 0 };
    if (m === 'ask') asks.push(j);
    job = j; paintAI();
    const steps = D.STEPS[m];
    const tickMs = RM ? 8 : 32;
    const next = () => {
      if (job !== j) return;
      if (j.phase === 'reading') {
        if (j.step < steps.length - 1) { j.step++; timer = setTimeout(next, 480); } else { j.phase = 'stream'; timer = setTimeout(next, 40); }
        paintAI(); return;
      }
      j.n += 1;
      if (j.n >= j.toks.length) { finishJob(j); paintAI(); return; }
      paintAI(); timer = setTimeout(next, tickMs);
    };
    timer = setTimeout(next, 480);
  }
  // Leaving a mode mid-answer: an asked question still finishes; an unfinished mode answer is dropped and costs nothing
  function settle() { if (job && job.phase !== 'done') { if (job.mode === 'ask') finishJob(job); else { clearTimeout(timer); job = null; } } }
  function selectMode(m) {
    if (m === mode && !(job && job.phase !== 'done')) { paintAI(); return; }
    settle(); mode = m;
    fresh[m] = false; // a mode is "just written" only until you leave it; coming back shows it as saved
    paintAI();
    $(`#tab-${m}`)?.focus();
  }
  function ask(q) {
    q = q.trim();
    if (!q) return;
    settle(); mode = 'ask';
    if (quota().left <= 0) { paintAI(); return; }
    startJob('ask', q);
  }
  function cite(id) {
    const el = $(`#sec-${id}`);
    if (!el) return;
    $$('.sec.hl').forEach(s => { s.classList.remove('hl'); s.querySelector('.back-ai').hidden = true; });
    el.classList.add('hl'); el.querySelector('.back-ai').hidden = false;
    el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  }

  CS.actions.mode = b => selectMode(b.dataset.m);
  CS.actions.generate = () => { if (quota().left > 0) startJob(mode); else paintAI(); };
  CS.actions.cite = b => cite(b.dataset.sec);
  CS.actions['back-ai'] = () => { $('#ai').scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' }); $(`#tab-${mode}`)?.focus({ preventScroll: true }); };
  CS.actions['ask-s'] = b => ask(b.dataset.q);
  CS.forms.ask = f => { const i = f.querySelector('input'), v = i.value; i.value = ''; ask(v); };
  $('#ai-modes').addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const ids = MODES.map(m => m[0]), i = ids.indexOf(mode);
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
    selectMode(ids[n]);
  });

  paintPaper();
  CS.onChange(paintAI);
  if (moved) CS.toast(`Opened in ${w.short}, where this paper is`);
  // Continue where you left off: the link from home jumps to the section you stopped at
  if (location.hash.startsWith('#sec-')) { const t = $(location.hash); if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 60); }
})();
