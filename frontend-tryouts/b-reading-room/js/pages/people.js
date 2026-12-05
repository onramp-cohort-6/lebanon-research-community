/* People: the directory with search, filters, and the institutions leaderboard. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, seal, av, href, dialog, toast, changed, log } = CS;

  const F = { q: CS.param('q') || '', field: '', city: '', inst: '', ver: false };
  let loaded = false;
  const others = D.people.filter(p => p.id !== D.me);
  const uniq = k => [...new Set(others.map(p => p[k]))].sort();
  const cities = () => [...new Set(others.map(p => p.inst === 'Abroad' ? 'Abroad' : p.city))].sort();

  const relation = p => p.connected ? 'connected' : S.conn[p.id] ? 'pending' : 'none';
  function connectBtn(p) {
    const r = relation(p);
    if (r === 'connected') return `<span class="badge badge-accent">${ic('userCheck', 14)} Connected</span>`;
    if (r === 'pending') return `<button class="btn btn-ghost btn-sm" type="button" data-withdraw="${p.id}" aria-label="Withdraw your request to ${esc(p.name)}">${ic('clock', 16)} Pending</button>`;
    return `<button class="btn btn-outline btn-sm" type="button" data-connect="${p.id}" aria-label="Connect with ${esc(p.name)}">${ic('userPlus', 16)} Connect</button>`;
  }

  function matches(p) {
    const q = F.q.trim().toLowerCase();
    return (!q || [p.name, p.head, p.field, p.inst, p.city].join(' ').toLowerCase().includes(q))
      && (!F.field || p.field === F.field)
      && (!F.city || (F.city === 'Abroad' ? p.inst === 'Abroad' : p.city === F.city && p.inst !== 'Abroad'))
      && (!F.inst || p.inst === F.inst)
      && (!F.ver || p.ver > 0);
  }

  function filterFields(prefix) {
    const sel = (k, label, opts) => `<div class="field"><label class="label" for="${prefix}-${k}">${label}</label><select class="select" id="${prefix}-${k}" data-f="${k}"><option value="">Any</option>${opts.map(o => `<option ${F[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    return sel('field', 'Field', uniq('field')) + sel('city', 'City', cities()) + sel('inst', 'Institution', uniq('inst'))
      + `<label class="check"><input type="checkbox" data-inline="1" data-f="ver" ${F.ver ? 'checked' : ''}><span>Has verified achievements</span></label>`;
  }
  function wireFilters(root, fromSheet) {
    $$('[data-f]', root).forEach(el => el.addEventListener('change', () => {
      const k = el.dataset.f; F[k] = k === 'ver' ? el.checked : el.value;
      log('filter', k, '=', F[k]);
      if (fromSheet) syncSidebar();
      renderList(); renderChips();
    }));
  }

  function renderChips() {
    const keys = ['field', 'city', 'inst'].filter(k => F[k]);
    const chips = keys.map(k => `<button class="chip" type="button" data-clear="${k}" aria-label="Remove filter ${esc(F[k])}">${esc(F[k])} ${ic('x', 14)}</button>`)
      .concat(F.ver ? [`<button class="chip" type="button" data-clear="ver" aria-label="Remove filter: has verified achievements">Has verified ${ic('x', 14)}</button>`] : []);
    const n = chips.length;
    $('#filter-count').textContent = n ? ` (${n})` : '';
    $('#active-filters').innerHTML = chips.join('');
    $('#active-filters').hidden = !n;
    $$('[data-clear]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.clear; F[k] = k === 'ver' ? false : ''; syncSidebar(); renderList(); renderChips(); }));
  }
  function syncSidebar() { $('#filters-body').innerHTML = filterFields('f'); wireFilters($('#filters-body'), false); }

  function renderList() {
    const el = $('#ppl-list'), count = $('#ppl-count');
    if (!loaded) {
      el.innerHTML = Array.from({ length: 4 }, () => `<li aria-hidden="true"><div class="row"><span class="sk" style="width:48px;height:48px;border-radius:50%"></span><span class="row-main" style="gap:8px"><span class="sk" style="width:45%;height:16px"></span><span class="sk" style="width:75%;height:12px"></span><span class="sk" style="width:35%;height:12px"></span></span></div></li>`).join('');
      count.textContent = 'Loading researchers…';
      return;
    }
    const res = others.filter(matches);
    count.textContent = `${res.length} ${res.length === 1 ? 'researcher' : 'researchers'}`;
    if (!res.length) {
      const what = F.q.trim() ? `“${esc(F.q.trim())}”` : 'these filters';
      el.innerHTML = `<li><div class="empty"><span class="empty-ic">${ic('search', 22)}</span><h3>No one matches ${what}</h3><p>Nobody in the directory fits this search and these filters. Clear them to see everyone again.</p><button class="btn btn-outline" type="button" id="clear-all">Clear search and filters</button></div></li>`;
      $('#clear-all').addEventListener('click', () => { Object.assign(F, { q: '', field: '', city: '', inst: '', ver: false }); $('#ppl-q').value = ''; syncSidebar(); renderChips(); renderList(); });
      return;
    }
    el.innerHTML = res.map(p => `<li class="person-row"><div class="row">
      <a href="${href.person(p.id)}" tabindex="-1" aria-hidden="true">${av(p, 48)}</a>
      <span class="row-main"><a class="row-title" href="${href.person(p.id)}" data-inline="1">${esc(p.name)}</a>
        <span>${esc(p.head)}</span>
        <span class="row-meta">${esc(p.inst)} · ${esc(p.city)}${p.mutual ? ` · ${p.mutual} mutual` : ''}</span>
        ${p.ver ? `<span class="ver">${seal(15)} ${p.ver} verified</span>` : '<span class="selfr">No verified achievements yet</span>'}</span>
      <span class="row-end">${connectBtn(p)}</span></div></li>`).join('');
    $$('[data-connect]', el).forEach(b => b.addEventListener('click', () => {
      const p = CS.person(b.dataset.connect); S.conn[p.id] = true; changed(); renderList();
      toast(`Request sent to <b>${esc(p.name)}</b>`, { undo: () => { delete S.conn[p.id]; changed(); renderList(); } });
    }));
    $$('[data-withdraw]', el).forEach(b => b.addEventListener('click', () => {
      const p = CS.person(b.dataset.withdraw); delete S.conn[p.id]; changed(); renderList(); toast(`Request to <b>${esc(p.name)}</b> withdrawn`);
    }));
  }

  function renderBoard() {
    const max = D.institutions[0].n;
    $('#inst-list').innerHTML = D.institutions.map(x => `<li class="lb-row"><span class="inst-tag">${esc(x.id)}</span><span><span class="lb-name" style="display:block">${esc(x.name)}</span><span class="lb-bar" style="width:${Math.round(x.n / max * 100)}%" aria-hidden="true"></span></span><span class="n">${x.n}</span></li>`).join('');
  }

  $('#ppl-q').value = F.q;
  $('#ppl-q').addEventListener('input', e => { F.q = e.target.value; renderList(); });
  $('#ppl-form').addEventListener('submit', e => e.preventDefault());
  $('#filters-open').addEventListener('click', () => {
    dialog({ title: 'Filters', desc: 'Results update as you choose.', body: filterFields('m'), foot: '<button class="btn btn-primary" type="submit">Show results</button>', onOpen: d => wireFilters(d, true) });
  });
  syncSidebar(); renderChips(); renderBoard(); renderList();
  setTimeout(() => { loaded = true; renderList(); log('directory loaded'); }, 350);
})();
