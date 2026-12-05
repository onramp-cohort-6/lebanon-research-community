/* Clubs: your clubs, then every club ranked by its fair score, with the "why" one tap away. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, mono, avstack, href, stats, ranked, club, whyRank, plural, log } = CS;
  let filter = 'all';

  const knownIn = c => c.known || (() => { const ids = c.roster.map(([id]) => id).filter(id => CS.person(id).connected); return ids.length ? { count: ids.length, ids } : null; })();

  function renderYours() {
    const mine = D.clubs.filter(c => S.member[c.id] || S.req[c.id]);
    $('#your-clubs').innerHTML = mine.length ? mine.map(c => {
      const r = S.member[c.id];
      let sub = r === 'founder' ? 'You founded it' : r ? 'Member' : 'Request sent, waiting for an admin';
      if (c.session && r) sub += ` · next session ${c.session.when}`;
      if (c.id === 'cedar-nlp' && r === 'founder') sub += S.requests.length ? ` · ${plural(S.requests.length, 'request')} to review` : ' · no requests waiting';
      return `<a class="card club-card" href="${href.club(c.id)}">${mono(c, 48)}<span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-meta">${esc(sub)}</span></span>${ic('chevR', 18, 'i-chev')}</a>`;
    }).join('') : `<div class="empty"><span class="empty-ic">${ic('users', 22)}</span><h3>You’re not in a club yet</h3><p>Open clubs let you in at once. Others ask for a short note first.</p></div>`;
  }

  function renderList() {
    const list = ranked().map((c, i) => [c, i + 1]).filter(([c]) => filter === 'all' || c.policy === filter);
    $('#club-count').textContent = `${list.length} of ${D.clubs.length} clubs · sorted by fair score`;
    $('#club-list').innerHTML = list.map(([c, rank]) => {
      const s = stats(c), k = knownIn(c), role = S.member[c.id];
      return `<li class="club-row">${mono(c, 52)}
        <div class="row-main" style="gap:4px"><a class="row-title" href="${href.club(c.id)}" data-inline="1" style="font-size:17px">${esc(c.name)}</a>
          <span class="row-meta">${esc(c.tags.join(', '))} · ${esc(c.cad)}, ${esc(c.place)}</span>
          <span class="row-meta">${s.members} members · ${esc(c.policy)}${role ? ` · <b style="color:var(--foreground)">${role === 'founder' ? 'You founded it' : 'You’re a member'}</b>` : ''}</span>
          ${k ? `<span class="known" style="margin-top:4px">${avstack(k.ids)}<span class="muted small">${k.count === 1 ? `${esc(CS.person(k.ids[0]).name)} is a member` : `${k.count} people you know are members`}</span></span>` : ''}</div>
        <div class="score-col"><span class="rank">Ranked ${rank}</span><span class="fair" aria-label="Fair score ${s.fair.toFixed(2)}">${s.fair.toFixed(2)}</span>
          <span class="muted small"><svg class="i star-inline" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">${window.CS_ICONS.star}</svg> ${s.R.toFixed(1)} from ${plural(s.v, 'rating')}</span>
          <button class="btn btn-ghost btn-sm" type="button" data-why="${c.id}">${ic('info', 16)} Why this rank?</button></div></li>`;
    }).join('');
    $$('[data-why]').forEach(b => b.addEventListener('click', () => whyRank(club(b.dataset.why))));
  }

  function renderHow() {
    const b = club('beirut-ai'), q = club('byblos-quantum');
    const f = c => (c.v / (c.v + D.M) * c.R + D.M / (c.v + D.M) * D.C).toFixed(2);
    $('#how').innerHTML = `<div class="card-head"><h2>How ranking works</h2></div>
      <p class="muted">Each score blends a club’s own average with the platform average of ${D.C}. With few ratings a club stays near ${D.C}; as members rate it, its own average takes over.</p>
      <p style="margin-top:12px">${esc(b.name)} has ${b.v} ratings averaging ${b.R.toFixed(1)} and scores <b>${f(b)}</b>. ${esc(q.name)} has ${q.v} rating of ${q.R.toFixed(1)} and scores <b>${f(q)}</b>.</p>
      <p class="muted" style="margin-top:12px">Only members can rate, and founders can’t rate their own club.</p>`;
  }

  $$('[data-filter]').forEach(btn => btn.addEventListener('click', () => {
    filter = btn.dataset.filter;
    $$('[data-filter]').forEach(x => x.setAttribute('aria-pressed', x === btn));
    log('clubs filter', filter); renderList();
  }));
  const render = () => { renderYours(); renderList(); renderHow(); };
  render(); CS.on(render);
})();
