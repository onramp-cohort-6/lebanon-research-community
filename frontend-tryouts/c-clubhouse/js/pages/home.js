/* Home: continue reading, your clubs, what's coming up, recent activity (finite), clubs people you know joined. */
(() => {
  const { D, S, $, esc, ic, person, club, isIn, relOf, memberCount, mono, av, stack, names, plural, progress, sessionHTML, relBadge, f2, fair, me, lib, paperOf } = CS;

  function continueHTML() {
    const r = D.READING, c = club(r.ws), p = paperOf(r.paper);
    if (!isIn(r.ws)) return '';
    return `<div class="continue-in">
      <span class="continue-ic k-${c.col}">${ic('book')}</span>
      <div class="continue-t">
        <h2 id="continue-h"><span class="sm muted">Continue reading · ${esc(c.short)}</span>${esc(p.title)}</h2>
        <div class="progress-line">${progress(r.pct, 100, 'Reading progress')}<span class="sm muted">${r.pct}% · you stopped at ${esc(r.at)}</span></div>
      </div>
      <a class="btn btn-primary" href="paper.html?id=${r.paper}&ws=${r.ws}#sec-${r.sec}">Continue reading</a>
    </div>`;
  }

  function tileHTML(c) {
    const r = relOf(c.id), items = lib(c.id), news = [];
    if (c.session) news.push(`${ic('calendar', 'i-sm')}<span>${c.session.day} ${c.session.time} · ${esc(c.session.title)}</span>`);
    if (c.id === 'cedar-nlp' && S.requests.length) news.push(`${ic('user-plus', 'i-sm')}<a class="above" href="members.html?id=cedar-nlp" data-inline="1">${plural(S.requests.length, 'join request')} to review</a>`);
    const fresh = items.filter(it => it.isNew && it.st === 'indexed').length;
    if (fresh) news.push(`${ic('file', 'i-sm')}<span>${plural(fresh, 'new paper')} ready to read</span>`);
    if (S.fresh[c.id]) news.push(`${ic('check-circle', 'i-sm')}<span>New here: your first steps are waiting</span>`);
    if (!news.length) news.push(`${ic('calendar', 'i-sm')}<span>${esc(c.cadence)} · ${esc(c.place)}</span>`);
    return `<li class="tile card flush k-${c.col}">
      <div class="tile-cover">${mono(c, 'lg')}</div>
      <div class="tile-body">
        <h3><a class="stretched" href="club.html?id=${c.id}" data-inline="1">${esc(c.name)}</a></h3>
        <p class="sm muted">${r === 'founder' ? 'Founder' : 'Member'} · ${memberCount(c)} members</p>
        <ul class="tile-news">${news.map(n => `<li>${n}</li>`).join('')}</ul>
      </div>
    </li>`;
  }

  function activity() {
    const rows = [];
    const row = (lead, html, clubId, when) => rows.push(`<li class="act-row"><span class="act-lead">${lead}</span><div><p>${html}</p><p class="sm muted act-meta">${mono(club(clubId), 'xs')} ${esc(club(clubId).short)} · ${when}</p></div></li>`);
    const iconLead = (i, cls = '') => `<span class="act-ic ${cls}">${ic(i)}</span>`;
    if (isIn('cedar-nlp') && S.requests.length) row(iconLead('user-plus'), `${plural(S.requests.length, 'person', 'people')} asked to join Cedar NLP Circle. <a href="members.html?id=cedar-nlp" data-inline="1">Review requests</a>`, 'cedar-nlp', '2 hours ago');
    if (isIn('beirut-ai')) {
      row(iconLead('check-circle', 'ok'), `<a href="paper.html?id=arabert&ws=beirut-ai" data-inline="1">AraBERT</a> and <a href="paper.html?id=bert&ws=beirut-ai" data-inline="1">BERT</a> are indexed and ready to read.`, 'beirut-ai', 'Yesterday');
      row(av(person('rima-haddad')), `<a href="profile.html?id=rima-haddad" data-inline="1">Dr. Rima Haddad</a> set Thursday's focus paper: <a href="paper.html?id=attention&ws=beirut-ai" data-inline="1">Attention Is All You Need</a>.`, 'beirut-ai', '2 days ago');
      row(av(person('nadine-abi-rached')), `<a href="profile.html?id=nadine-abi-rached" data-inline="1">Nadine Abi Rached</a> and <a href="profile.html?id=omar-itani" data-inline="1">Omar Itani</a> are going to Why attention works.`, 'beirut-ai', '2 days ago');
      if (!S.retried['beirut-ai:lora']) row(iconLead('alert', 'warn'), `LoRA couldn't be indexed: pages 7–9 are scanned images. <a href="library.html?ws=beirut-ai" data-inline="1">Retry from the library</a>`, 'beirut-ai', '3 days ago');
    }
    D.CLUBS.filter(c => S.fresh[c.id]).forEach(c => row(av(me()), `You joined ${esc(c.name)}.`, c.id, 'Today'));
    return rows.join('');
  }

  function discoverHTML() {
    const list = D.CLUBS.filter(c => !isIn(c.id) && c.known.length);
    if (!list.length) return `<li class="sm muted">You're in every club your connections joined.</li>`;
    return list.map(c => {
      const k = c.known.filter(id => id !== D.ME);
      return `<li class="disc-row">${mono(c)}<div class="disc-t">
        <a class="stretched" href="club.html?id=${c.id}" data-inline="1">${esc(c.name)}</a>
        <span class="know">${stack(k.slice(0, 2))}<span>${esc(names(k.slice(0, 2), c.knownCount))} ${c.knownCount > 1 ? 'are members' : 'is a member'}</span></span>
        <span class="sm disc-meta">${ic('star', 'i-sm star-i')} ${f2(fair(c))} · ${D.POLICY[c.policy].label}${relBadge(c.id) ? ' · ' + relBadge(c.id) : ''}</span>
      </div></li>`;
    }).join('');
  }

  function meCard() {
    const p = me(), clubs = D.CLUBS.filter(c => isIn(c.id)).length;
    return `<div class="me-top">${av(p, 'lg')}<div><h2><a href="profile.html?id=${p.id}" data-inline="1">${esc(p.name)}</a></h2><p class="sm muted">${esc(p.headline)} · ${esc(p.inst)}</p></div></div>
      <dl class="me-stats"><div><dt>Connections</dt><dd>${p.connections + Object.values(S.conn).filter(v => v === 'connected').length - D.CONNECTED.length}</dd></div><div><dt>Verified</dt><dd>${CS.verifiedCount(p)}</dd></div><div><dt>Clubs</dt><dd>${clubs}</dd></div></dl>
      <a class="btn btn-outline btn-block" href="profile.html?id=${p.id}">View your profile</a>`;
  }

  function render() {
    $('#continue').innerHTML = continueHTML();
    $('#continue').hidden = !isIn(D.READING.ws);
    const mine = D.CLUBS.filter(c => isIn(c.id));
    $('#home-clubs').innerHTML = mine.length ? mine.map(tileHTML).join('') : `<li class="card">${CS.empty('compass', 'No clubs yet', 'Clubs are where reading happens. Find one your connections already joined.', '<a class="btn btn-primary" href="clubs.html">Find a club</a>')}</li>`;
    const sessions = mine.filter(c => c.session);
    $('#home-sessions').innerHTML = sessions.length ? sessions.map(c => sessionHTML(c.id, { showClub: true })).join('') : `<p class="muted">No sessions in your clubs this week.</p>`;
    $('#home-activity').innerHTML = activity();
    $('#home-discover').innerHTML = discoverHTML();
    $('#me-card').innerHTML = meCard();
  }
  CS.onChange(render);
})();
