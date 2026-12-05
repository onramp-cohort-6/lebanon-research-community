/* Clubs: the directory, ranked by the fair score computed from the data, with "why this rank" one tap away. */
{
  const { D, $, esc, icon, stack, tile, C, role, stats, score, memberCount, POLICY, plural } = CS;

  const social = id => {
    const r = role(id), c = C(id);
    if (r === 'founder') return `<p class="xs row tight ok-text">${icon('award')}<span>You founded this club · <a data-inline="1" href="members.html?id=${id}">Manage members</a></span></p>`;
    if (r === 'member') return `<p class="xs row tight ok-text">${icon('check')}<span>You're a member</span></p>`;
    if (r === 'requested') return `<p class="xs row tight muted">${icon('clock')}<span>Request sent</span></p>`;
    if (c.know) return `<p class="xs row tight">${stack(c.know.faces)}<span><b>${c.know.count} people you know</b> are members</span></p>`;
    return '';
  };

  const card = id => {
    const c = C(id), [pi, pl] = POLICY[c.policy], s = stats(id);
    return `<li class="card club-card"><div class="card-body stack-sm">
      <div class="row top">${tile(c.ini)}<div class="grow min0"><h2 class="h3"><a data-inline="1" class="stretch link-plain" href="club.html?id=${id}">${esc(c.name)}</a></h2><p class="xs muted">${memberCount(id)} members · ${esc(c.cadence)} · ${esc(c.place)}</p></div>
        <div class="score"><span class="score-num">${icon('star', 'fill')}${score(id)}</span><span class="xs muted">${plural(s.v, 'rating')}</span></div></div>
      <div class="row wrap tight">${c.tags.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>
      ${social(id)}
      <div class="row between wrap"><span class="small muted row tight">${icon(pi)} ${pl}</span><button class="btn btn-ghost btn-sm" data-act="why" data-id="${id}">${icon('info')} Why this rank</button></div>
    </div></li>`;
  };

  const how = () => {
    const { m, C: avg } = D.fair;
    return `<section class="card card-body stack" aria-labelledby="how-h"><h2 class="h3" id="how-h">How ranking works</h2>
      <p class="small">Each club counts as if it also had ${m} ratings at the platform average of ${avg}. The more real ratings a club has, the more its own average counts.</p>
      <div class="card flat card-body stack-sm"><p class="xs muted">${esc(C('beirut-ai').name)}</p><p class="mono">${CS.calc('beirut-ai')}</p><p class="xs muted mt-sm">${esc(C('byblos-quantum').name)}</p><p class="mono">${CS.calc('byblos-quantum')}</p></div>
      <p class="small">So one five-star vote can't beat many strong reviews.</p>
      <p class="xs muted">Only members can rate. Founders and admins can't rate their own club.</p></section>`;
  };

  CS.page(() => {
    const ids = Object.keys(D.clubs).sort((a, b) => CS.fair(b) - CS.fair(a));
    $('#club-list').innerHTML = ids.map(card).join('');
    $('#clubs-side').innerHTML = how();
  });
}
