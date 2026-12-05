/* A researcher's profile, rendered by ?id= (Karim's own when there is none).
   Verified, pending and self-reported achievements look different in shape, icon and words.
   Connect is optimistic: Pending at once, with Withdraw. */
(() => {
  const { D, S, $, esc, ic, param, person, club, isIn, where, verifiedCount, av, stack, names, plural, clubCard, empty } = CS;
  const p = person(param('id') || D.ME);
  if (!p) {
    document.title = 'Profile not found · CedarScholar';
    $('#profile-page').innerHTML = `<div class="card">${empty('search-x', 'This profile doesn’t exist', 'The link may be mistyped, or the account was closed.', '<a class="btn btn-primary" href="people.html">Browse people</a>')}</div>`;
    return;
  }
  document.title = `${p.name} · CedarScholar`;
  $('#main').classList.add(`k-${p.col}`);
  let showAll = false;

  function actions() {
    if (p.me) return `<button class="btn btn-outline" type="button" data-action="copy-profile">${ic('link', 'i-sm')} Copy profile link</button>`;
    const st = S.conn[p.id];
    if (st === 'connected') return `<span class="btn btn-secondary is-static">${ic('user-check', 'i-sm')} Connected</span>`;
    if (st === 'pending') return `<span class="status-pill">${ic('clock', 'i-sm')} Pending</span><button class="btn btn-outline" type="button" data-action="withdraw" data-id="${p.id}">Withdraw</button>`;
    return `<button class="btn btn-primary" type="button" data-action="connect" data-id="${p.id}">${ic('user-plus', 'i-sm')} Connect</button>`;
  }
  function headHTML() {
    const v = verifiedCount(p);
    return `${av(p, 'xl')}
      <div class="prof-t">
        <h1>${esc(p.name)}</h1>
        <p class="prof-headline">${esc(p.headline)}</p>
        <p class="meta"><span class="meta-item">${ic(p.abroad ? 'pin' : 'building', 'i-sm')} ${esc(where(p))}</span>${v ? `<span class="meta-item">${ic('shield-check', 'i-sm')} ${v} verified</span>` : ''}${p.me ? `<span class="meta-item">${ic('users', 'i-sm')} ${p.connections + Object.values(S.conn).filter(x => x === 'connected').length - D.CONNECTED.length} connections</span>` : ''}</p>
        ${mutualHTML()}
        ${p.links ? `<p class="prof-links"><a href="https://orcid.org/" target="_blank" rel="noopener">ORCID ${ic('external', 'i-sm')}</a><a href="https://scholar.google.com/" target="_blank" rel="noopener">Google Scholar ${ic('external', 'i-sm')}</a></p>` : ''}
      </div>
      <div class="prof-actions">${actions()}</div>`;
  }
  // Mutual connections: true counts from the data, faces where we know them
  function mutualHTML() {
    if (p.me) return `<p class="know">${ic('info', 'i-sm')} This is how other researchers see your profile.</p>`;
    if (!p.mutual) return '';
    const ids = p.mutualIds || [];
    return `<p class="know">${ids.length ? stack(ids) : ic('users', 'i-sm')}<span><strong>${plural(p.mutual, 'mutual connection')}</strong>${ids.length ? `: ${esc(names(ids, p.mutual))}` : ''}</span></p>`;
  }
  const BADGE = {
    verified: a => `<span class="badge badge-verified">${ic('shield-check', 'i-sm')} Verified by ${esc(a.by)} · ${esc(a.when)}</span>`,
    pending: a => `<span class="badge badge-pending">${ic('clock', 'i-sm')} Pending at ${esc(a.by)}</span>`,
    self: () => `<span class="badge badge-self">${ic('user', 'i-sm')} Self-reported</span>`
  };
  function achHTML() {
    if (!p.ach.length) return `<p class="muted">${p.me ? 'Add your first achievement and ask your institution to verify it.' : 'No achievements listed yet.'}</p>`;
    const order = { verified: 0, pending: 1, self: 2 };
    const list = p.ach.map((a, i) => ({ ...a, i })).sort((a, b) => order[a.st] - order[b.st]);
    const shown = showAll ? list : list.slice(0, 4);
    const counts = ['verified', 'pending', 'self'].map(k => [k, list.filter(a => a.st === k).length]).filter(([, n]) => n);
    return `<p class="sm muted ach-sum">${counts.map(([k, n]) => `${n} ${{ verified: 'verified', pending: 'pending', self: 'self-reported' }[k]}`).join(' · ')}</p>
      <ul class="achs">${shown.map(a => `<li class="ach ach-${a.st}">
        <span class="ach-ic">${ic(a.st === 'verified' ? 'shield-check' : a.st === 'pending' ? 'clock' : 'user')}</span>
        <div class="ach-t"><span class="sm muted">${esc(a.type)}</span><strong>${esc(a.title)}</strong>${BADGE[a.st](a)}</div>
        ${a.fresh && !p.me ? `<button class="btn btn-ghost btn-sm" type="button" data-action="congrats" data-id="${p.id}:${a.i}" ${S.congrats[`${p.id}:${a.i}`] ? 'disabled' : ''}>${S.congrats[`${p.id}:${a.i}`] ? `${ic('check', 'i-sm')} Congratulated` : `${ic('message', 'i-sm')} Congratulate`}</button>` : ''}
      </li>`).join('')}</ul>
      ${list.length > 4 && !showAll ? `<button class="btn btn-ghost" type="button" data-action="more-ach">Show all ${list.length}</button>` : ''}`;
  }
  function clubsHTML() {
    const list = p.me ? D.CLUBS.filter(c => isIn(c.id)) : D.CLUBS.filter(c => c.founder === p.id || c.known.includes(p.id));
    return list.length ? `<ul class="club-list">${list.map(c => clubCard(c)).join('')}</ul>` : '<p class="muted">Not in any clubs yet.</p>';
  }
  function aboutHTML() {
    return `<dl class="dl"><dt>Field</dt><dd>${esc(p.field)}</dd><dt>Based in</dt><dd>${esc(p.abroad ? `${p.city} (abroad)` : p.city)}</dd><dt>Institution</dt><dd>${esc(p.inst || 'None listed')}</dd></dl>
      <div class="tags">${p.interests.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>`;
  }
  function render() {
    $('#prof-head').innerHTML = headHTML();
    $('#prof-ach').innerHTML = achHTML();
    $('#prof-clubs').innerHTML = clubsHTML();
    $('#prof-about').innerHTML = aboutHTML();
    $('#prof-clubs-h').textContent = p.me ? 'Your clubs' : 'Clubs';
  }
  CS.actions['more-ach'] = () => { showAll = true; render(); };
  CS.actions['copy-profile'] = () => { const done = () => CS.toast('Profile link copied'); try { navigator.clipboard.writeText(location.href).then(done, done); } catch (e) { done(); } };
  CS.onChange(render);
})();
