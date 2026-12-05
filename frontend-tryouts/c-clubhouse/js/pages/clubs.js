/* Clubs: the directory ranked by fair score, with "Why this rank" beside it on desktop. */
(() => {
  const { $, $$, esc, ranked, rankOf, clubCard, whyHTML, isIn, relOf, empty, plural } = CS;
  const view = { show: 'all', q: '' };
  const FILTERS = { all: () => true, yours: c => isIn(c.id) || ['pending', 'asked', 'invited'].includes(relOf(c.id)), open: c => c.policy === 'open' };

  function renderList() {
    const q = view.q.trim().toLowerCase();
    const list = ranked().filter(FILTERS[view.show]).filter(c => !q || [c.name, ...c.tags, c.place].join(' ').toLowerCase().includes(q));
    $$('[data-action="show"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view.show)));
    $('#club-count').textContent = `${plural(list.length, 'club')}, ranked by fair score`;
    $('#club-list').innerHTML = list.length ? list.map(c => clubCard(c, { rank: rankOf(c.id) })).join('')
      : `<li class="card">${empty('search-x', q ? `No clubs match “${view.q.trim()}”` : 'No clubs here yet', 'Try another word, or show all clubs.', '<button class="btn btn-outline" type="button" data-action="show-all">Show all clubs</button>')}</li>`;
  }
  function render() { renderList(); $('#why-inline').innerHTML = whyHTML('beirut-ai', 'inline'); }
  CS.actions.show = b => { view.show = b.dataset.v; renderList(); };
  CS.actions['show-all'] = () => { view.show = 'all'; view.q = ''; $('#club-q').value = ''; renderList(); };
  $('#club-q').addEventListener('input', e => { view.q = e.target.value; renderList(); });
  CS.onChange(render);
})();
