/* People: the directory with filters and the institution leaderboard (verified achievements, last 12 months). */
{
  const { D, $, $$, esc, icon, av, where, vCount, mutualLine, connectBtn, plural, qp, A, IN, CH } = CS;
  const f = { q: qp('q') || '', field: '', city: '', inst: '', ver: false };
  let tab = 'res';
  if (f.q) $('#pq').value = f.q;

  const list = () => {
    const q = f.q.trim().toLowerCase();
    return Object.keys(D.people).filter(id => id !== D.me).filter(id => {
      const p = D.people[id];
      return (!q || [p.name, p.head, p.field, p.inst, p.city, p.abroad ? 'abroad' : ''].join(' ').toLowerCase().includes(q))
        && (!f.field || p.field === f.field)
        && (!f.city || (f.city === 'Abroad' ? p.abroad : p.city === f.city))
        && (!f.inst || (f.inst === 'Independent' ? !p.inst && !p.abroad : p.inst === f.inst))
        && (!f.ver || CS.verified(id).length > 0);
    }).sort((a, b) => CS.verified(b).length - CS.verified(a).length);
  };

  const card = id => {
    const p = D.people[id];
    return `<li class="card person"><div class="card-body row top">${av(id)}<div class="grow min0 stack-sm">
      <div><h2 class="h3"><a data-inline="1" class="stretch link-plain" href="profile.html?id=${id}">${esc(p.name)}</a></h2><p class="small">${esc(p.head)}</p><p class="xs muted">${esc(where(p))} · ${esc(p.field)}</p></div>
      <p>${vCount(id)}</p>${p.mutual ? `<p class="xs">${mutualLine(id)}</p>` : ''}
      <div class="row wrap tight">${connectBtn(id)}</div></div></div></li>`;
  };

  const board = () => {
    const rows = Object.entries(D.institutions), top = rows[0][1].verified12m;
    return `<section class="card card-body" aria-labelledby="board-h"><h2 class="h3" id="board-h">Institutions</h2><p class="xs muted">Verified achievements, last 12 months</p>
      <ol class="board">${rows.map(([k, x], i) => `<li><button class="board-row" type="button" data-act="inst" data-id="${k}" aria-pressed="${f.inst === k}" aria-label="${esc(x.name)}: ${x.verified12m} verified achievements. Show its researchers"><span class="rk">${i + 1}</span><span class="grow min0"><span class="row between"><span class="small trunc"><b>${esc(k)}</b> <span class="muted">${esc(x.name)}</span></span><b class="small">${x.verified12m}</b></span><span class="bar"><i style="width:${(x.verified12m / top) * 100}%"></i></span></span></button></li>`).join('')}</ol>
      <p class="xs muted">Counts only achievements each institution verified itself. Pick one to see its researchers.</p></section>`;
  };

  const results = () => {
    const l = list(), active = ['field', 'city', 'inst'].filter(k => f[k]).length + (f.ver ? 1 : 0) + (f.q.trim() ? 1 : 0);
    if (!l.length) return `<div class="card"><div class="empty"><span class="empty-icon">${icon('users')}</span><div class="stack-sm"><h2 class="h3">No researchers match</h2><p class="small muted">Nobody here fits all of these filters yet. Remove one to see more people.</p><div><button class="btn btn-outline btn-sm" data-act="clearf">Clear filters</button></div></div></div></div>`;
    return `<div class="row between"><p class="small muted">${plural(l.length, 'researcher')}${active ? '' : ' in your network and beyond'}</p>${active ? '<button class="btn btn-ghost btn-sm" data-act="clearf">Clear filters</button>' : ''}</div>
      <ul class="stack mt-sm">${l.map(card).join('')}</ul>`;
  };

  const sync = () => {
    $('#f-ver').setAttribute('aria-pressed', f.ver);
    ['field', 'city', 'inst'].forEach(k => { $(`#f-${k}`).value = f[k]; });
  };

  IN.pq = el => { f.q = el.value; CS.render(); };
  CH.filter = el => { f[el.dataset.key] = el.value; CS.render(); };
  A.ver = () => { f.ver = !f.ver; CS.render(); };
  A.inst = el => { f.inst = f.inst === el.dataset.id ? '' : el.dataset.id; tab = 'res'; CS.render(); if (!CS.isDesk()) $('#people-results').scrollIntoView({ block: 'start' }); };
  A.clearf = () => { Object.assign(f, { q: '', field: '', city: '', inst: '', ver: false }); $('#pq').value = ''; CS.render(); };
  A.ptab = el => { tab = el.dataset.id; CS.render(); };

  CS.page(() => {
    sync();
    $$('[data-act="ptab"]').forEach(b => b.setAttribute('aria-selected', b.dataset.id === tab));
    $('#people-results').innerHTML = results();
    $('#board-phone').innerHTML = tab === 'inst' ? board() : '';
    $('#board-phone').hidden = tab !== 'inst';
    $('#people-results').classList.toggle('phone-hide', tab === 'inst');
    $('#board-side').innerHTML = board();
  });
}
