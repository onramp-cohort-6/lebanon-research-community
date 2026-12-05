/* Library: the current workspace's papers, their index state, reading lists, and Keyword / Meaning search. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, curWs, papersIn, paperStatus, dialog, toast, changed, log } = CS;

  const ws = curWs();
  const L = { q: CS.param('q') || '', mode: 'kw', list: 'all' };
  const strip = h => h.replace(/<[^>]+>/g, '');
  const secName = id => (D.sections.find(s => s.id === id) || {}).h;
  const reEsc = s => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  const who = ws.kind === 'Personal' ? 'Only you see' : `Only members of ${esc(ws.name)} see`;

  /* searchable text per paper: the reader's sections for the featured paper, the abstract for the rest */
  const texts = p => p.reader
    ? D.sections.flatMap(s => s.ps.filter(x => !x.startsWith('F:')).map(x => ({ sec: s.id, t: strip(x) })))
    : (p.abstract || []).map(t => ({ sec: 'Abstract', t }));
  const where = sec => !sec ? 'Title' : sec === 'abs' || sec === 'Abstract' ? 'Abstract' : `§${sec} ${secName(sec) || ''}`;
  const anchor = sec => sec && sec !== 'Abstract' && sec !== 'abs' ? `&amp;hl=${encodeURIComponent(sec)}#s-${sec.replace(/\./g, '-')}` : '';

  function status(p) {
    const st = paperStatus(p);
    if (st === 'ok') return `<span class="status ok">${ic('check', 14)} Indexed${p.reader ? ' · AI help ready' : ''}</span>`;
    if (st === 'run') return `<div class="idx"><span class="status run">${ic('clock', 14)} Indexing ${p.done} / ${p.pages} pages</span><span class="progress" role="progressbar" aria-label="Indexing progress for ${esc(p.title)}" aria-valuemin="0" aria-valuemax="${p.pages}" aria-valuenow="${p.done}"><i style="width:${Math.round(p.done / p.pages * 100)}%"></i></span><span class="muted small">Keyword search works on the pages done so far. AI help opens when indexing finishes.</span></div>`;
    if (st === 'fail') return `<div class="idx"><span class="status bad">${ic('alert', 14)} Indexing failed</span><span class="small">${esc(p.why)}</span><div><button class="btn btn-outline btn-sm" type="button" data-retry="${p.id}">${ic('retry', 16)} Retry with text recognition</button></div></div>`;
    return `<span class="status run">${ic('clock', 14)} Queued for indexing${p.st === 'fail' ? ' again, with text recognition' : ''}</span>`;
  }

  const paperRow = p => `<li class="paper-row"><span class="paper-ic" aria-hidden="true">${ic('file', 20)}</span><span class="row-main" style="gap:4px">
      <a class="row-title" href="paper.html?id=${p.id}" data-inline="1">${esc(p.title)}</a><span class="row-meta">${esc(p.short)}${p.venue ? ` · ${esc(p.venue)}` : ''}</span>${status(p)}</span></li>`;

  function renderLists(ps) {
    const lists = ws.id === 'beirut-ai' ? D.lists : D.lists.slice(0, 1);
    const n = l => l.id === 'all' ? ps.length : ps.filter(p => (p.lists || []).includes(l.id)).length;
    $('#lists').innerHTML = `<h2 class="section-title" style="margin-left:12px">Reading lists</h2>` + lists.map(l => `<button type="button" data-list="${l.id}" aria-current="${L.list === l.id}">${esc(l.name)} <span class="small">${n(l)}</span></button>`).join('');
    $('#lists-chips').innerHTML = lists.length > 1 ? lists.map(l => `<button class="chip" type="button" data-list="${l.id}" aria-pressed="${L.list === l.id}">${esc(l.name)} <span class="n">${n(l)}</span></button>`).join('') : '';
    $$('[data-list]').forEach(b => b.addEventListener('click', () => { L.list = b.dataset.list; log('list', L.list); render(); }));
  }

  function results(ps) {
    const q = L.q.trim();
    if (!ps.length) {
      return `<div class="empty"><span class="empty-ic">${ic('book', 22)}</span><h3>${ws.kind === 'Personal' ? 'Your personal library is empty' : 'This library is empty'}</h3><p>Add a paper by upload, DOI or arXiv ID. ${who} it, and AI help reads it here only.</p><button class="btn btn-outline" type="button" data-add>${ic('plus', 18)} Add a paper</button></div>`;
    }
    if (!q) {
      const shown = ps.filter(p => L.list === 'all' || (p.lists || []).includes(L.list));
      const hint = L.mode === 'meaning' && ws.id === 'beirut-ai' ? `<button class="chip" type="button" data-try="How do models keep track of word order?" style="margin-bottom:12px">${ic('sparkles', 16)} Try: how do models keep track of word order?</button>` : '';
      return hint + `<ul class="rows boxed">${shown.map(paperRow).join('')}</ul>`;
    }
    const terms = q.toLowerCase().split(/\s+/).filter(t => t.length > 1);
    const mark = t => { if (!terms.length) return esc(t); const re = new RegExp('(' + terms.map(reEsc).join('|') + ')', 'gi'); return t.split(re).map((s, i) => i % 2 ? `<mark>${esc(s)}</mark>` : esc(s)).join(''); };
    const clip = t => { if (t.length <= 220) return t; const i = Math.max(0, terms.map(x => t.toLowerCase().indexOf(x)).filter(x => x >= 0)[0] || 0); const s = Math.max(0, i - 70); return (s ? '…' : '') + t.slice(s, s + 220) + (s + 220 < t.length ? '…' : ''); };
    const out = [];
    if (L.mode === 'kw') {
      ps.forEach(p => {
        const tx = texts(p);
        const hit = tx.find(x => terms.every(t => x.t.toLowerCase().includes(t))) || tx.find(x => terms.some(t => x.t.toLowerCase().includes(t)));
        const inTitle = terms.some(t => p.title.toLowerCase().includes(t));
        if (hit || inTitle) out.push({ p, sec: hit ? hit.sec : null, title: mark(p.title), html: hit ? mark(clip(hit.t)) : '' });
      });
    } else {
      const ids = new Set(ps.map(p => p.id));
      if (ws.id === 'aub-lab' && /speech|lebanese|limited|audio/i.test(q)) { const d = ps.find(p => p.id === 'lab-draft'); if (d) out.push({ p: d, sec: null, idea: 'Lebanese Arabic speech', title: esc(d.title), html: esc(d.abstract[0]) }); }
      D.ideas.filter(i => i.re.test(q)).forEach(i => i.hits.forEach(h => {
        const p = ps.find(x => x.id === h.p);
        if (ids.has(h.p) && paperStatus(p) !== 'fail' && !out.some(o => o.p.id === h.p && o.sec === h.s)) out.push({ p, sec: h.s, idea: i.idea, note: h.note, title: esc(p.title), html: esc(h.pre) + `<span class="idea">${esc(h.m)}</span>` + esc(h.post) });
      }));
    }
    log('library search', L.mode, JSON.stringify(q), '→', out.length);
    const scope = ws.kind === 'Personal' ? 'your personal papers' : `the papers in ${esc(ws.name)}`;
    if (!out.length) {
      const other = L.mode === 'kw' ? 'meaning' : 'kw';
      return `<div class="empty"><span class="empty-ic">${ic('search', 22)}</span><h3>No close matches for “${esc(q)}”</h3><p>${L.mode === 'kw' ? 'Try Meaning to match the idea rather than the words.' : 'Try other words, or Keyword for exact terms.'} Only ${scope} are searched; other workspaces never show up here.</p><button class="btn btn-outline" type="button" data-mode-switch="${other}">Search by ${other === 'kw' ? 'keyword' : 'meaning'}</button></div>`;
    }
    return `<p class="muted small" style="margin-bottom:4px">${out.length} ${out.length > 1 ? 'results' : 'result'} in ${esc(ws.name)}</p><ul class="rows boxed">${out.map(r => `<li class="paper-row"><span class="paper-ic" aria-hidden="true">${ic('file', 20)}</span><span class="row-main" style="gap:4px">
      <a class="row-title" href="paper.html?id=${r.p.id}${anchor(r.sec)}" data-inline="1">${r.title}</a><span class="row-meta">${esc(where(r.sec))}${r.note ? ` · ${esc(r.note)}` : ''}</span>
      ${r.html ? `<span class="snip">${r.html}</span>` : ''}${r.idea ? `<span class="matched">${ic('sparkles', 14)} Matched the idea: ${esc(r.idea)}</span>` : ''}</span></li>`).join('')}</ul>`;
  }

  function render() {
    const ps = papersIn(ws.id);
    renderLists(ps);
    $('#lib-results').innerHTML = results(ps);
    $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === L.mode));
    $('#lib-q').placeholder = L.mode === 'kw' ? 'Search words in titles and text' : 'Ask in your own words';
    $$('[data-retry]').forEach(b => b.addEventListener('click', () => { S.retry[b.dataset.retry] = true; changed(); render(); toast('Queued again with text recognition. You’ll get a notification when it’s ready.'); }));
    $$('[data-add]').forEach(b => b.addEventListener('click', addPaper));
    $$('[data-try]').forEach(b => b.addEventListener('click', () => { L.q = b.dataset.try; $('#lib-q').value = L.q; render(); }));
    $$('[data-mode-switch]').forEach(b => b.addEventListener('click', () => { L.mode = b.dataset.modeSwitch; render(); }));
  }

  function addPaper() {
    let kind = 'pdf';
    const body = () => `<div class="seg" role="radiogroup" aria-label="Add by">${[['pdf', 'Upload PDF'], ['doi', 'DOI'], ['arxiv', 'arXiv ID']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${kind === k}" data-kind="${k}">${l}</button>`).join('')}</div>
      <div class="field" id="add-field">${kind === 'pdf' ? '<label class="label" for="add-file">PDF file</label><input class="input" style="padding-top:8px" type="file" id="add-file" name="file" accept="application/pdf">'
        : kind === 'doi' ? '<label class="label" for="add-doi">DOI</label><input class="input" id="add-doi" name="doi" placeholder="10.18653/v1/N19-1423" autocomplete="off" autofocus>'
        : '<label class="label" for="add-arxiv">arXiv ID</label><input class="input" id="add-arxiv" name="arxiv" placeholder="1706.03762" inputmode="decimal" autocomplete="off" autofocus>'}
        <span class="err" id="add-err" hidden></span></div>
      <p class="privacy">${ic('lock', 16)}<span>${who} it. AI help reads it inside this workspace only.</span></p>`;
    const d = dialog({
      title: 'Add a paper', desc: `To ${esc(ws.name)}`, body: body(),
      foot: '<button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">Add paper</button>',
      onSubmit: (fd, dlg) => {
        const err = m => { const e = $('#add-err', dlg); e.textContent = m; e.hidden = false; return false; };
        let title;
        if (kind === 'pdf') { const f = fd.get('file'); if (!f || !f.name) return err('Choose a PDF to upload.'); title = f.name.replace(/\.pdf$/i, ''); }
        if (kind === 'doi') { const v = String(fd.get('doi') || '').trim(); if (!/^10\.\d{4,9}\/\S+$/.test(v)) return err('A DOI starts with 10. and has a slash, like 10.18653/v1/N19-1423.'); title = `DOI ${v}`; }
        if (kind === 'arxiv') { const v = String(fd.get('arxiv') || '').trim(); if (!/^\d{4}\.\d{4,5}(v\d+)?$/.test(v)) return err('An arXiv ID looks like 1706.03762.'); title = `arXiv ${v}`; }
        S.added.push({ id: 'added-' + Date.now(), title, short: 'Added by you just now', ws: ws.id, st: 'queued', lists: [] }); changed(); render();
        toast(`Added to <b>${esc(ws.name)}</b>. Indexing starts in a moment.`); log('added paper', title, 'to', ws.id);
      },
    });
    const wire = () => $$('[data-kind]', d).forEach(b => b.addEventListener('click', () => { kind = b.dataset.kind; $('.dlg-body', d).innerHTML = body(); wire(); const f = $('#add-field input', d); if (f) f.focus(); }));
    wire();
  }

  /* static parts */
  $('#ws-line').innerHTML = `${ic('lock', 14)} ${esc(ws.name)} · ${ws.kind === 'Personal' ? 'only you' : `${ws.kind.toLowerCase()} library`}`;
  $('#privacy').innerHTML = `${ic('lock', 16)}<span>${who} these papers. AI help reads this library and nothing else.</span>`;
  $('#lib-q').value = L.q;
  $('#lib-q').addEventListener('input', e => { L.q = e.target.value; render(); });
  $('#lib-form').addEventListener('submit', e => e.preventDefault());
  $$('[data-mode]').forEach(b => b.addEventListener('click', () => { L.mode = b.dataset.mode; log('search mode', L.mode); render(); }));
  $('#add-paper').addEventListener('click', addPaper);
  render();
})();
