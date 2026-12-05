/* Library: the current workspace's papers, their AI index status, keyword or meaning search, reading lists, add paper. */
{
  const { D, S, $, $$, esc, icon, av, tile, C, plural, papersIn, paperState, statusHTML, qp, A, F, IN, refresh, toast, openDialog, closeDialog } = CS;
  const L = { q: '', mode: 'kw', list: 'all', addTab: 'arxiv' };
  let blocked = '';
  const wsParam = qp('ws');
  if (wsParam && wsParam !== S.ws) { if (CS.wsById(wsParam)) { S.ws = wsParam; CS.save(); CS.refresh(); } else blocked = wsParam; }

  const hl = (t, q) => { const i = t.toLowerCase().indexOf(q); return i < 0 ? esc(t) : `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + q.length))}</mark>${esc(t.slice(i + q.length))}`; };
  const row = (id, snip, why) => {
    const p = D.papers[id], w = CS.ws(), next = w.kind === 'Club' && D.clubs[w.id].next && D.clubs[w.id].next.paper === id;
    return `<li class="card paper-card"><div class="card-body row top"><span class="mono-tile sm" aria-hidden="true">${icon('file')}</span><div class="grow min0 stack-sm">
      <h2 class="h3 serif"><a data-inline="1" class="stretch link-plain" href="paper.html?id=${id}">${esc(p.title)}</a></h2>
      <p class="xs muted">${esc(p.short)} · ${esc(p.year)}${p.ref ? ` · <span class="mono">${esc(p.ref)}</span>` : ''}</p>
      ${next ? `<p class="xs row tight">${av(D.clubs[w.id].next.host, 'xs')}<span>${esc(D.clubs[w.id].next.when.split(' ')[0])}'s focus paper, picked by ${esc(D.people[D.clubs[w.id].next.host].name)}</span></p>` : ''}
      ${snip ? `<p class="small snip">${snip}</p>` : ''}${why ? `<p class="xs muted">${why}</p>` : ''}
      <div>${statusHTML(id)}</div></div></div></li>`;
  };
  const addedRows = () => (S.added[S.ws] || []).map(a => `<li class="card"><div class="card-body row top"><span class="mono-tile sm" aria-hidden="true">${icon('file')}</span><div class="grow min0 stack-sm"><h2 class="h3 serif">${esc(a.title)}</h2><p class="xs muted">Added by you · ${esc(a.how)}</p><span class="status">${icon('clock')} Queued for indexing. Title and authors appear once it's read.</span></div></div></li>`).join('');

  const results = () => {
    const w = CS.ws();
    if (blocked) {
      const c = D.clubs[blocked];
      return `<div class="card"><div class="empty"><span class="empty-icon">${icon('lock')}</span><div class="stack-sm"><h2 class="h3">This library is for members</h2><p class="small muted">You're not a member of ${esc(c ? c.name : 'that workspace')}, so its papers stay closed to you. ${c ? 'Join the club to read them.' : ''}</p>${c ? `<div><a class="btn btn-outline btn-sm" href="club.html?id=${blocked}">See the club</a></div>` : ''}</div></div></div>`;
    }
    const all = papersIn(w.id), q = L.q.trim().toLowerCase();
    if (!all.length && !(S.added[w.id] || []).length) return `<div class="card"><div class="empty"><span class="empty-icon">${icon('book')}</span><div class="stack-sm"><h2 class="h3">No papers yet</h2>
      <p class="small muted">Add a paper by upload, DOI or arXiv ID. ${w.kind === 'Personal' ? 'Only you can see papers in Personal.' : `Once it's indexed, everyone in ${esc(w.name)} can read it with AI help.`}</p>
      <div><button class="btn btn-primary btn-sm" data-act="addPaper">${icon('plus')} Add paper</button></div></div></div></div>`;
    const list = all.filter(id => L.list === 'all' || D.papers[id].lists.includes(L.list));
    if (!q) return `<ul class="stack">${addedRows()}${list.map(id => row(id)).join('')}</ul>`;
    let out, note = '';
    if (L.mode === 'kw') out = list.filter(id => { const p = D.papers[id]; return (p.title + ' ' + p.authors + ' ' + p.snippet).toLowerCase().includes(q); }).map(id => row(id, hl(D.papers[id].snippet, q)));
    else {
      const words = q.split(/[^\p{L}\d-]+/u).filter(x => x.length > 2);
      out = list.filter(id => paperState(id).st === 'indexed').map(id => [id, D.papers[id].concepts.filter(k => q.includes(k) || words.some(x => k.startsWith(x.slice(0, 5)))).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1])
        .map(([id]) => row(id, esc(D.papers[id].snippet), 'Close in meaning to your search'));
      const waiting = list.filter(id => paperState(id).st !== 'indexed').length;
      if (waiting) note = `<p class="xs muted mt-sm">${plural(waiting, 'paper')} can't be searched by meaning until indexing finishes.</p>`;
    }
    if (out.length) return `<p class="small muted">${plural(out.length, 'result')} in ${esc(w.name)}</p><ul class="stack mt-sm">${out.join('')}</ul>${note}`;
    return `<div class="card"><div class="empty"><span class="empty-icon">${icon('search')}</span><div class="stack-sm"><h2 class="h3">No close matches for “${esc(L.q.trim())}”</h2>
      <p class="small muted">Nothing in ${esc(w.name)} fits. Try ${L.mode === 'kw' ? 'Meaning search, which looks for the idea rather than the words' : 'Keyword search'}, or fewer words. Search only covers this workspace's papers.</p>
      <div><button class="btn btn-outline btn-sm" data-act="lclear">Clear search</button></div></div></div></div>${note}`;
  };

  const side = () => {
    const w = CS.ws(), ps = papersIn(w.id), ready = ps.filter(id => paperState(id).st === 'indexed').length;
    return `<section class="card card-body stack-sm" aria-labelledby="wsc-h">
      <div class="row">${tile(w.ini)}<div class="grow min0"><h2 class="h3" id="wsc-h">${esc(w.name)}</h2><p class="xs muted">${w.kind} · ${w.role}</p></div></div>
      <p class="small">${plural(ps.length, 'paper')} · ${ready} ready for AI help</p>
      ${w.kind === 'Club' ? `<a data-inline="1" class="small" href="club.html?id=${w.id}">Club page</a>` : ''}
      <button class="btn btn-outline btn-sm btn-block" type="button" data-menu aria-controls="ws-menu" aria-expanded="false">${icon('layers')} Switch workspace</button></section>
      <section class="card card-body stack-sm"><h2 class="h3 row tight">${icon('lock')} Private to this workspace</h2><p class="small muted">AI help reads only the papers here. An answer made once is saved for everyone in ${esc(w.name)}.</p></section>`;
  };

  IN.lq = el => { L.q = el.value; CS.render(); };
  A.lmode = el => { L.mode = el.dataset.id; CS.render(); };
  A.llist = el => { L.list = el.dataset.id; CS.render(); };
  A.lclear = () => { L.q = ''; $('#lq').value = ''; CS.render(); $('#lq').focus(); };
  const addForm = () => {
    const t = L.addTab, field = t === 'upload' ? `<label class="label" for="pf">PDF file</label><input id="pf" class="input" type="file" accept=".pdf,application/pdf" required>`
      : t === 'doi' ? `<label class="label" for="pf">DOI</label><input id="pf" class="input mono" required placeholder="10.18653/v1/N19-1423" autocomplete="off" autofocus>`
      : `<label class="label" for="pf">arXiv ID</label><input id="pf" class="input mono" required placeholder="1706.03762" autocomplete="off" autofocus>`;
    return `<div class="tabs" role="tablist" aria-label="Add by">${[['arxiv', 'arXiv ID'], ['doi', 'DOI'], ['upload', 'Upload PDF']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${t === k}" data-act="addTab" data-id="${k}">${l}</button>`).join('')}</div>
      <form data-form="addPaper" class="stack mt"><div class="field">${field}</div>
      <p class="xs muted">It's added to ${esc(CS.ws().name)} only. Indexing usually takes a few minutes; AI help opens when it's done.</p>
      <button class="btn btn-primary btn-block">Add to library</button></form>`;
  };
  A.addPaper = () => openDialog('Add a paper', `<div id="add-body">${addForm()}</div>`);
  A.addTab = el => { L.addTab = el.dataset.id; $('#add-body').innerHTML = addForm(); const f = $('#pf'); if (f) f.focus(); };
  F.addPaper = f => {
    const inp = f.querySelector('#pf'), v = L.addTab === 'upload' ? (inp.files[0] && inp.files[0].name) : inp.value.trim();
    if (!v) return;
    const ref = L.addTab === 'arxiv' ? `arXiv ${v.replace(/^arxiv:?\s*/i, '')}` : L.addTab === 'doi' ? `DOI ${v}` : v;
    const dup = papersIn(S.ws).find(id => D.papers[id].ref && D.papers[id].ref.toLowerCase() === ref.toLowerCase());
    if (dup) { closeDialog(); toast(`Already in this library: ${D.papers[dup].title.split(':')[0]}`); return; }
    (S.added[S.ws] = S.added[S.ws] || []).unshift({ title: ref, how: L.addTab === 'upload' ? 'uploaded PDF' : ref.split(' ')[0] });
    closeDialog(); refresh(); toast('Paper added. Indexing starts now.', 'Undo', () => { S.added[S.ws].shift(); refresh(); });
  };

  CS.page(() => {
    const w = CS.ws(), lists = w.kind === 'Club' && D.clubs[w.id].lists;
    $('#lib-scope').innerHTML = `${icon('lock')}<span>${esc(w.name)} · ${w.kind === 'Personal' ? 'only you see these papers' : 'only its members see these papers'}</span>`;
    $$('[data-act="lmode"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === L.mode));
    $('#lq').placeholder = L.mode === 'kw' ? 'Search titles and text' : 'Describe what you are looking for';
    $('#lmode-hint').textContent = L.mode === 'kw' ? 'Matches the words you type' : 'Finds papers about the same idea';
    $('#lib-lists').innerHTML = lists && !blocked ? lists.map(([k, l]) => `<button class="chip" type="button" aria-pressed="${L.list === k}" data-act="llist" data-id="${k}">${l}</button>`).join('') : '';
    $('#lib-lists').hidden = !lists || !!blocked;
    $('#lib-results').innerHTML = results();
    $('#lib-side').innerHTML = side();
  });
}
