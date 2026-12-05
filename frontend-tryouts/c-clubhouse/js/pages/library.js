/* Papers: the library of the workspace in ?ws= (or the one you're in). Keyword and meaning search,
   reading lists, index status with retry, and adding a paper by arXiv ID, DOI or PDF. */
(() => {
  const { D, S, $, $$, esc, ic, param, space, curWs, lib, paperOf, mono, progress, empty, plural, quota, save } = CS;
  const asked = param('ws');
  if (asked && space(asked)) S.ws = asked;
  const ws = curWs(), w = space(ws);
  save();
  if (S.fresh[ws]) { S.steps[ws] = { ...(S.steps[ws] || {}), paper: true }; save(); }
  document.title = `Papers · ${w.short} · CedarScholar`;
  const view = { q: '', mode: 'keyword', list: 'all', addTab: 'arxiv', retrying: {} };
  const wordOf = () => w.kind === 'Lab' ? 'lab' : w.kind === 'Club' ? 'club' : '';

  function statusHTML(it) {
    if (view.retrying[it.id]) return `<div class="idx"><span class="sm"><strong>Retrying</strong> pages 7–9 with text recognition</span><div class="progress indet" role="progressbar" aria-label="Retrying"><span></span></div></div>`;
    if (it.st === 'indexed') return `<span class="badge badge-verified">${ic('check', 'i-sm')} Indexed${it.isNew ? ' this week' : ''}</span>`;
    if (it.st === 'indexing') return `<div class="idx"><span class="sm"><strong>Indexing ${it.done} / ${it.total}</strong> pages</span>${progress(it.done, it.total, 'Indexing progress')}<span class="sm muted">AI help and meaning search cover the pages indexed so far.</span></div>`;
    return `<div class="idx"><span class="badge badge-fail">${ic('alert', 'i-sm')} Indexing failed</span><span class="sm">${esc(it.reason)}</span><button class="btn btn-outline btn-sm" type="button" data-action="retry" data-id="${it.id}">${ic('refresh', 'i-sm')} Retry</button></div>`;
  }
  function rowHTML(it, snip) {
    const p = paperOf(it.id);
    return `<li class="prow">
      <span class="p-ic">${ic('file')}</span>
      <div class="p-main">
        ${it.focus ? `<span class="badge badge-k">${ic('calendar', 'i-sm')} Next session's paper</span>` : ''}
        ${it.added ? `<strong class="p-title">${esc(p.title)}</strong>` : `<a class="p-title" href="paper.html?id=${it.id}&ws=${ws}" data-inline="1">${esc(p.title)}</a>`}
        <span class="sm muted">${esc([p.by, p.year, p.ref].filter(Boolean).join(' · '))}</span>
        ${snip && p.abs ? `<p class="snip"><span class="muted">Abstract · </span>${view.mode === 'keyword' ? hi(p.abs, view.q) : esc(p.abs)}</p>` : ''}
        <div class="p-status">${statusHTML(it)}</div>
      </div>
    </li>`;
  }
  function hi(t, q) {
    const words = q.trim().split(/\s+/).filter(x => x.length > 1).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return esc(t);
    return t.split(new RegExp(`(${words.join('|')})`, 'ig')).map((x, i) => i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)).join('');
  }
  function search(items) {
    const q = view.q.trim();
    if (!q) return null;
    if (view.mode === 'keyword') {
      const words = q.toLowerCase().split(/\s+/);
      return items.filter(it => { const p = paperOf(it.id), h = `${p.title} ${p.by} ${p.abs}`.toLowerCase(); return words.every(x => h.includes(x)); });
    }
    const ids = new Set();
    D.MEANING.forEach(([re, arr]) => { if (re.test(q)) arr.forEach(i => ids.add(i)); });
    return items.filter(it => ids.has(it.id) && it.st !== 'failed');
  }
  function resultsHTML() {
    const items = lib(ws);
    if (!items.length) return `<div class="card">${empty('book', `No papers in ${w.name} yet`, ws === 'personal' ? 'Add a PDF, a DOI or an arXiv ID. Only you can see papers here, and your AI reads nothing else.' : 'Add the first paper for members to read together.', `<button class="btn btn-primary" type="button" data-action="add-paper">${ic('plus', 'i-sm')} Add your first paper</button>`)}</div>`;
    const res = search(items);
    if (res === null) {
      const list = view.list === 'all' ? items : items.filter(i => i.lists.includes(view.list));
      return `<ul class="plist card flush">${list.map(it => rowHTML(it)).join('')}</ul>`;
    }
    const q = view.q.trim();
    if (!res.length) return `<div class="card">${empty('search-x', `No close matches for “${q}”`,
      `Nothing in ${w.short} matches${view.mode === 'keyword' ? '. Meaning search also finds related wording.' : ' in meaning either.'} Papers from your other workspaces never show up here.`,
      view.mode === 'keyword' ? '<button class="btn btn-outline" type="button" data-action="lmode" data-v="meaning">Search by meaning</button>' : `<button class="btn btn-outline" type="button" data-action="add-paper">${ic('plus', 'i-sm')} Add the paper</button>`)}</div>`;
    const note = view.mode === 'meaning' && ws === 'beirut-ai' && !S.retried['beirut-ai:lora'] ? `<p class="sm muted lib-note">${ic('info', 'i-sm')} LoRA can't be searched by meaning until it is indexed. Few-Shot Learners is searched up to page 38 of 112.</p>` : '';
    return `<p class="sm muted res-count" role="status">${plural(res.length, view.mode === 'meaning' ? 'paper' : 'match', view.mode === 'meaning' ? 'papers' : 'matches')}${view.mode === 'meaning' ? ' close in meaning to' : ' for'} “${esc(q)}”</p><ul class="plist card flush">${res.map(it => rowHTML(it, true)).join('')}</ul>${note}`;
  }
  function asideHTML() {
    const items = lib(ws), ready = items.filter(i => i.st === 'indexed').length, q = quota();
    const saved = Object.entries(S.saved).filter(([k]) => k.startsWith(ws + ':')).reduce((n, [, v]) => n + v.length, 0);
    return `<h2>AI help in ${esc(w.short)}</h2>
      <p class="privacy">${ic('lock', 'i-sm')} ${ws === 'personal' ? 'Reads only your personal papers.' : `Reads only this ${wordOf()}'s papers. Nothing leaves the ${wordOf()}.`}</p>
      <dl class="kv"><div><dt>Papers it can read</dt><dd>${ready} of ${items.length}</dd></div><div><dt>Saved answers</dt><dd>${saved}</dd></div><div><dt>Your questions this hour</dt><dd>${q.left} of ${D.QUOTA.max} left</dd></div></dl>
      <p class="sm muted">Saved answers open free for every member. A new answer uses one of your questions.</p>`;
  }

  function render() {
    const items = lib(ws);
    $('#lib-ws').innerHTML = `${mono(w)}<span class="lib-ws-t"><strong>${esc(w.name)}</strong><span class="sm muted">${w.kind} · ${esc(w.role)}</span></span><button class="btn btn-ghost btn-sm" type="button" data-action="open-ws">Switch</button>`;
    $('#lib-privacy').innerHTML = `${ic('lock', 'i-sm')} ${ws === 'personal' ? 'Only you see papers here.' : `Only members see these papers. The ${wordOf()}'s AI reads them and nothing outside the ${wordOf()}.`}`;
    $('#lib-count').textContent = items.length ? plural(items.length, 'paper') : '';
    $('#lib-ws').className = `lib-ws k-${w.col}`;
    const tools = $('#lib-search');
    tools.hidden = !items.length;
    $$('[data-action="lmode"]', tools).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view.mode)));
    $('#lib-q').placeholder = `Search ${plural(items.length, 'paper')}`;
    const lists = $('#lib-lists');
    lists.hidden = ws !== 'beirut-ai' || !!view.q.trim() || !items.length;
    if (!lists.hidden) lists.innerHTML = D.LISTS.map(([k, l]) => `<button class="chip" type="button" data-action="list" data-v="${k}" aria-pressed="${view.list === k}">${esc(l)} <span class="chip-n">${k === 'all' ? items.length : items.filter(i => i.lists.includes(k)).length}</span></button>`).join('');
    $('#lib-results').innerHTML = resultsHTML();
    $('#lib-aside').innerHTML = asideHTML();
  }

  // Papers you add index in the background; the list follows their progress
  let watching = false;
  function watch() {
    if (watching) return;
    watching = true;
    const t = setInterval(() => {
      const busy = S.added.filter(a => a.ws === ws && !a.done);
      busy.forEach(a => { if (CS.lib(ws).find(i => i.id === a.id).st === 'indexed') { a.done = true; save(); CS.toast(`${a.title} is indexed`); } });
      $('#lib-results').innerHTML = resultsHTML();
      if (!S.added.some(a => a.ws === ws && !a.done)) { clearInterval(t); watching = false; render(); }
    }, 500);
  }
  const addHTML = () => {
    const t = view.addTab;
    return `<form data-form="add"><h2 id="dlg-title">Add a paper</h2>
      <p class="sm muted note-line">${ic('lock', 'i-sm')} It stays in ${esc(w.name)}. ${ws === 'personal' ? 'Only you' : 'Only its members'} and its AI can read it.</p>
      <div class="seg full" role="tablist" aria-label="How to add">${[['arxiv', 'arXiv ID'], ['doi', 'DOI'], ['upload', 'Upload PDF']].map(([k, l]) => `<button type="button" role="tab" data-action="add-tab" data-v="${k}" aria-selected="${t === k}">${l}</button>`).join('')}</div>
      ${t === 'upload' ? `<label class="drop" for="add-pdf">${ic('upload')}<strong>Choose a PDF</strong><span class="sm muted">Scanned pages go through text recognition, which takes longer.</span></label><input id="add-pdf" class="sr-only" type="file" accept="application/pdf">`
        : `<label class="label" for="add-v">${t === 'doi' ? 'DOI' : 'arXiv ID'}</label><input id="add-v" class="input" required autocomplete="off" placeholder="${t === 'doi' ? '10.18653/v1/N19-1423' : '2106.09685'}" autofocus>`}
      <button class="btn btn-primary btn-block" type="submit">Add to the library</button></form>`;
  };
  function addPaper(title) {
    S.added.push({ id: `added-${Date.now()}`, ws, title, at: Date.now(), done: false });
    CS.closeDialog(); view.q = ''; view.list = 'all'; $('#lib-q').value = '';
    CS.commit(); CS.toast('Added. Indexing has started.'); watch();
  }
  CS.actions['add-paper'] = () => CS.openDialog(addHTML());
  CS.actions['add-tab'] = b => { view.addTab = b.dataset.v; CS.openDialog(addHTML()); $(`[data-action="add-tab"][data-v="${view.addTab}"]`).focus(); };
  CS.forms.add = f => {
    if (view.addTab === 'upload') { const file = f.querySelector('#add-pdf').files[0]; if (file) addPaper(file.name); else f.querySelector('.drop').focus(); return; }
    const v = f.querySelector('#add-v').value.trim();
    if (v) addPaper(`${view.addTab === 'doi' ? 'DOI' : 'arXiv'} ${v}`);
  };
  document.addEventListener('change', e => { if (e.target.id === 'add-pdf' && e.target.files.length) addPaper(e.target.files[0].name); });
  CS.actions.lmode = b => { view.mode = b.dataset.v; render(); };
  CS.actions.list = b => { view.list = b.dataset.v; render(); };
  CS.actions.retry = b => {
    const pid = b.dataset.id, title = paperOf(pid).title.split(':')[0];
    view.retrying[pid] = true; render();
    setTimeout(() => { delete view.retrying[pid]; S.retried[`${ws}:${pid}`] = true; CS.commit(); CS.toast(`${title} is indexed`); }, 2600);
  };
  $('#lib-q').addEventListener('input', e => { view.q = e.target.value; render(); });
  $('#lib-search').addEventListener('submit', e => e.preventDefault());
  if (S.added.some(a => a.ws === ws && !a.done)) watch();
  CS.onChange(render);
})();
