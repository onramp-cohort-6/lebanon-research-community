/* People: the directory of researchers with search and filters (kept in the URL, so a filtered list can be shared),
   and the institution leaderboard (verified achievements, last 12 months). */
(() => {
  const { D, S, $, $$, esc, ic, person, club, where, verifiedCount, av, verifiedBadge, empty, plural } = CS;
  const url = new URLSearchParams(location.search);
  const f = { q: url.get('q') || '', field: url.get('field') || '', city: url.get('city') || '', inst: url.get('inst') || '', verified: url.get('verified') === '1' };
  let tab = 'researchers';
  const INSTS = ['AUB', 'LAU', 'USJ', 'LU', 'CNRS-L', 'UOB', 'Independent'];
  const LABEL = { field: 'Field', city: 'City', inst: 'Institution' };

  const match = (p, x) => {
    const q = x.q.trim().toLowerCase();
    return !p.extra && !p.me
      && (!q || [p.name, p.headline, p.field, p.inst, p.city].join(' ').toLowerCase().includes(q))
      && (!x.field || p.field === x.field) && (!x.city || (x.city === 'Abroad' ? p.abroad : p.city === x.city && !p.abroad))
      && (!x.inst || p.inst === x.inst) && (!x.verified || verifiedCount(p) > 0);
  };
  const results = x => D.PEOPLE.filter(p => match(p, x));
  function syncUrl() {
    const u = new URLSearchParams();
    if (f.q.trim()) u.set('q', f.q.trim());
    ['field', 'city', 'inst'].forEach(k => { if (f[k]) u.set(k, f[k]); });
    if (f.verified) u.set('verified', '1');
    history.replaceState(null, '', `${location.pathname}${u.toString() ? '?' + u : ''}`);
  }
  const opts = (list, v) => ['', ...list].map(o => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${o || 'Any'}</option>`).join('');
  const fieldsHTML = (x, pre) => `
    <label class="label" for="${pre}-field">Field</label><select id="${pre}-field" class="input" name="field">${opts(D.FIELDS, x.field)}</select>
    <label class="label" for="${pre}-city">City</label><select id="${pre}-city" class="input" name="city">${opts(D.CITIES, x.city)}</select>
    <label class="label" for="${pre}-inst">Institution</label><select id="${pre}-inst" class="input" name="inst">${opts(INSTS, x.inst)}</select>
    <label class="check-row" for="${pre}-ver"><input id="${pre}-ver" type="checkbox" name="verified" ${x.verified ? 'checked' : ''}><span>Has verified achievements</span></label>`;

  function connectBtn(p) {
    const st = S.conn[p.id];
    if (st === 'connected') return `<span class="badge badge-k">${ic('user-check', 'i-sm')} Connected</span>`;
    if (st === 'pending') return `<button class="btn btn-outline btn-sm" type="button" data-action="withdraw" data-id="${p.id}" aria-label="Pending. Withdraw the request to ${esc(p.name)}">${ic('clock', 'i-sm')} Pending</button>`;
    return `<button class="btn btn-outline btn-sm" type="button" data-action="connect" data-id="${p.id}" aria-label="Connect with ${esc(p.name)}">${ic('user-plus', 'i-sm')} Connect</button>`;
  }
  function cardHTML(p) {
    const clubs = D.CLUBS.filter(c => c.founder === p.id || c.known.includes(p.id));
    const line = clubs.length ? (clubs[0].founder === p.id ? `Founder, ${clubs[0].short}` : clubs.map(c => c.short).join(', ')) : '';
    return `<li class="card pcard">
      ${av(p, 'lg')}
      <div class="pcard-t">
        <h3><a class="stretched" href="profile.html?id=${p.id}" data-inline="1">${esc(p.name)}</a></h3>
        <p class="sm">${esc(p.headline)}</p>
        <p class="sm muted">${esc(where(p))}</p>
        <div class="tags">${verifiedBadge(verifiedCount(p))}${line ? `<span class="badge">${ic('clubs', 'i-sm')} ${esc(line)}</span>` : ''}</div>
        ${p.mutual && S.conn[p.id] !== 'connected' ? `<p class="sm muted">${plural(p.mutual, 'mutual connection')}</p>` : ''}
      </div>
      <div class="pcard-act">${connectBtn(p)}</div>
    </li>`;
  }
  function boardHTML() {
    const max = D.INST[0].n;
    return `<ol class="board">${D.INST.map((x, i) => `<li><span class="board-rank">${i + 1}</span><span class="board-t"><strong>${esc(x.id)}</strong><span class="sm muted">${esc(x.name)}</span><span class="board-bar" aria-hidden="true"><span style="width:${(x.n / max * 100).toFixed(1)}%"></span></span></span><span class="board-n">${x.n}</span></li>`).join('')}</ol>`;
  }

  function renderList() {
    const list = results(f), active = ['field', 'city', 'inst'].filter(k => f[k]).length + (f.verified ? 1 : 0);
    $('#people-count').textContent = `${plural(list.length, 'researcher')}${f.q.trim() ? ` for “${f.q.trim()}”` : ''}`;
    $('#filter-count').textContent = active || '';
    $('#filter-count').hidden = !active;
    const chips = [...['field', 'city', 'inst'].filter(k => f[k]).map(k => `<button class="chip" type="button" data-action="frm" data-k="${k}" aria-label="Remove filter ${LABEL[k]}: ${esc(f[k])}">${esc(f[k])} ${ic('x', 'i-sm')}</button>`),
      ...(f.verified ? [`<button class="chip" type="button" data-action="frm" data-k="verified" aria-label="Remove filter: has verified achievements">Has verified ${ic('x', 'i-sm')}</button>`] : [])];
    $('#filter-chips').innerHTML = chips.join('');
    $('#filter-chips').hidden = !chips.length;
    $('#people-list').innerHTML = list.length ? list.map(cardHTML).join('')
      : `<li class="card">${empty('filter', 'No researchers match', f.q.trim() ? `Nobody matches “${f.q.trim()}” with these filters. Try a broader word or clear the filters.` : 'Remove a filter to see more people.', '<button class="btn btn-outline" type="button" data-action="fclear">Clear search and filters</button>')}</li>`;
    syncUrl();
  }
  function render() {
    $('#filters-form').innerHTML = `<h2>Filters</h2>${fieldsHTML(f, 'side')}<button class="btn btn-ghost btn-block" type="button" data-action="fclear">Clear all</button>`;
    $('#board').innerHTML = boardHTML();
    $$('[data-action="ptab"]').forEach(b => { const on = b.dataset.v === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    document.querySelector('.people-grid').dataset.tab = tab;
    renderList();
  }

  // Filters: a side column on desktop (applies at once), a sheet on phone (applies on "Show N")
  $('#filters-form').addEventListener('change', e => { const t = e.target; f[t.name] = t.type === 'checkbox' ? t.checked : t.value; renderList(); });
  let draft = null;
  const applyText = n => n ? `Show ${plural(n, 'researcher')}` : 'No researchers match';
  function openFilters() {
    CS.openDialog(`<form data-form="filters"><h2 id="dlg-title">Filters</h2>${fieldsHTML(draft, 'sheet')}<div class="dlg-actions"><button class="btn btn-ghost" type="button" data-action="fclear-draft">Clear</button><button class="btn btn-primary" type="submit" id="f-apply">${applyText(results(draft).length)}</button></div></form>`);
    $('#dlg form').addEventListener('change', e => { const t = e.target; draft[t.name] = t.type === 'checkbox' ? t.checked : t.value; $('#f-apply').textContent = applyText(results(draft).length); });
  };
  CS.actions.filters = () => { draft = { ...f }; openFilters(); };
  CS.actions['fclear-draft'] = () => { draft = { ...draft, field: '', city: '', inst: '', verified: false }; openFilters(); };
  CS.forms.filters = () => { Object.assign(f, draft); CS.closeDialog(); render(); };
  CS.actions.frm = b => { const k = b.dataset.k; f[k] = k === 'verified' ? false : ''; render(); };
  CS.actions.fclear = () => { Object.assign(f, { q: '', field: '', city: '', inst: '', verified: false }); $('#people-q').value = ''; render(); };
  CS.actions.ptab = b => { tab = b.dataset.v; render(); };
  $('#people-q').value = f.q;
  $('#people-q').addEventListener('input', e => { f.q = e.target.value; renderList(); });
  $('#people-search').addEventListener('submit', e => e.preventDefault());
  CS.onChange(render);
})();
