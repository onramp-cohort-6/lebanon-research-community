/* Home: the finite "since you were last here" feed. It ends, on purpose, with "You're all caught up". */
{
  const { D, S, $, esc, icon, av, stack, where, vCount, trustP, achItem, connectBtn, mutualLine, tile, C, isIn, role, memberCount, myConnections, strengthCard, plural, A, refresh, toast, short } = CS;
  const me = D.me;

  const meCard = () => {
    const pend = CS.achOf(me).filter(a => a.s === 'p');
    const clubs = Object.keys(D.clubs).filter(isIn);
    return `<section class="card id-card">
      <div class="cover" aria-hidden="true"></div>
      <div class="card-body">
        <a class="id-av" href="profile.html?id=${me}" aria-label="Your profile">${av(me, 'md')}</a>
        <h2 class="h3 mt-sm"><a data-inline="1" class="link-plain" href="profile.html?id=${me}">${esc(CS.P(me).name)}</a></h2>
        <p class="small">${esc(CS.P(me).head)}</p>
        <p class="xs muted">${esc(where(CS.P(me)))}</p>
      </div>
      <div class="card-foot stack-sm">
        <p>${vCount(me)}</p>
        ${pend.length ? `<p>${trustP(pend[0].by)}</p>` : ''}
        <p class="small"><a data-inline="1" class="link-plain row tight" href="people.html">${icon('users')} <span><b>${myConnections()}</b> connections</span></a></p>
      </div>
    </section>
    ${strengthCard()}
    <section class="card card-body stack-sm" aria-labelledby="yc-h">
      <h2 class="h3" id="yc-h">Your clubs</h2>
      <ul class="link-list">${clubs.map(id => `<li><a class="row" href="club.html?id=${id}">${tile(C(id).ini, 'sm')}<span class="grow min0"><span class="block small strong trunc">${esc(C(id).name)}</span><span class="xs muted">${role(id) === 'founder' ? `Admin${S.requests.length && id === 'cedar-nlp' ? ` · ${plural(S.requests.length, 'request')}` : ''}` : 'Member'}</span></span></a></li>`).join('') || '<li class="small muted">No clubs yet.</li>'}</ul>
      <a data-inline="1" class="small" href="clubs.html">Find clubs</a>
    </section>`;
  };

  const upNext = () => {
    const club = 'beirut-ai', c = C(club), n = c.next;
    if (!isIn(club)) return '';
    const p = D.papers[n.paper], sec = p.sections.find(s => s[0] === p.stoppedAt);
    return `<section class="card up-next" aria-labelledby="up-next-h"><div class="card-body stack">
      <p class="small muted row tight">${icon('cal')} <span>Next session · ${esc(n.when)} · <a data-inline="1" href="club.html?id=${club}">${esc(c.name)}</a></span></p>
      <h2 id="up-next-h" class="serif h-xl">${esc(n.title)}</h2>
      <p class="small row tight">${av(n.host, 'xs')}<span>Hosted by <a data-inline="1" href="profile.html?id=${n.host}">${esc(CS.P(n.host).name)}</a> · ${esc(n.place)}</span></p>
      <div class="focus-paper"><span class="mono-tile sm" aria-hidden="true">${icon('file')}</span><div class="grow min0">
        <p class="xs muted">Focus paper</p><p class="serif strong">${esc(p.title)}</p>
        <div class="progress mt-sm" role="progressbar" aria-label="Your reading progress" aria-valuenow="${p.progress}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.progress}%"></i></div>
        <p class="xs muted mt-sm">${p.progress}% read · you stopped at §${esc(sec[0])} ${esc(sec[1])}</p></div></div>
      <div><a class="btn btn-primary" href="paper.html?id=${n.paper}&amp;ws=${club}">Continue reading ${icon('arrowr')}</a></div>
    </div></section>`;
  };

  const item = f => {
    if (f.type === 'verified') {
      const p = CS.P(f.person), a = D.achievements[f.person][f.ach];
      return `<li class="card"><div class="card-body stack">
        <div class="row top">${av(f.person)}<div class="grow"><p><a href="profile.html?id=${f.person}" data-inline="1"><b>${esc(p.name)}</b></a>'s ${esc(a.k.toLowerCase())} was verified by ${esc(a.by)}</p><p class="xs muted">${esc(f.when)} · ${esc(p.head)}, ${esc(p.inst)}</p></div></div>
        <ul>${achItem(a)}</ul>
        <div>${S.congrats ? `<span class="trust s">${icon('check')}<span>You congratulated ${esc(short(f.person))}</span></span>` : `<button class="btn btn-outline btn-sm" data-act="congrats">Congratulate ${esc(short(f.person))}</button>`}</div></div></li>`;
    }
    if (f.type === 'requests') {
      if (role(f.club) !== 'founder') return '';
      const r = S.requests, c = C(f.club);
      if (!r.length) return `<li class="card"><div class="card-body row top">${tile(c.ini)}<div class="grow"><p>You answered every join request for <b>${esc(c.name)}</b></p><p class="xs muted">${memberCount(f.club)} members now</p></div></div></li>`;
      return `<li class="card"><div class="card-body stack">
        <div class="row top">${stack(r)}<div class="grow"><p><b>${r.map(id => esc(CS.P(id).name)).join(' and ')}</b> asked to join <b>${esc(c.name)}</b></p><p class="xs muted">${esc(f.when)} · you're its admin</p></div></div>
        <ul class="stack-sm">${r.map(id => `<li class="small row wrap tight"><span class="strong">${esc(short(id))}</span><span class="muted">${esc(CS.P(id).head)}</span>${vCount(id)}</li>`).join('')}</ul>
        <div><a class="btn btn-outline btn-sm" href="members.html?id=${f.club}">Review ${r.length === 1 ? 'request' : 'requests'}</a></div></div></li>`;
    }
    if (f.type === 'indexed') {
      if (!isIn(f.club)) return '';
      const c = C(f.club);
      return `<li class="card"><div class="card-body stack">
        <div class="row top">${tile(c.ini)}<div class="grow"><p><b>${plural(f.papers.length, 'paper')}</b> finished indexing in <a href="club.html?id=${f.club}" data-inline="1"><b>${esc(c.name)}</b></a></p>
        <p class="small muted">${f.papers.map(id => esc(D.papers[id].title.split(':')[0])).join(' · ')}. AI help is ready for both.</p><p class="xs muted">${esc(f.when)}</p></div></div>
        <div><a class="btn btn-outline btn-sm" href="library.html?ws=${f.club}">Open library</a></div></div></li>`;
    }
    const p = CS.P(f.person), s = CS.conn(f.person);
    return `<li class="card"><div class="card-body stack">
      <div class="row top">${av(f.person)}<div class="grow"><p><a href="profile.html?id=${f.person}" data-inline="1"><b>${esc(p.name)}</b></a> ${s === 'yes' ? 'and you are now connected' : 'wants to connect'}</p><p class="small muted">${esc(p.head)} · ${esc(where(p))}</p><p class="mt-sm">${vCount(f.person)}</p><p class="xs muted mt-sm">${esc(f.when)}</p></div></div>
      ${s === 'incoming' ? `<div class="row tight">${connectBtn(f.person)}</div>` : s === 'ignored' ? `<p class="trust s">${icon('x')}<span>Request ignored</span></p>` : ''}</div></li>`;
  };

  const side = () => {
    const ids = ['rima-haddad', 'lea-frem'];
    return `<section class="card card-body stack" aria-labelledby="pymk-h"><h2 class="h3" id="pymk-h">People you may know</h2>
      ${ids.map(id => `<div class="row top">${av(id, 'sm')}<div class="grow min0 stack-sm"><p class="small"><a data-inline="1" class="strong" href="profile.html?id=${id}">${esc(CS.P(id).name)}</a></p><p class="xs muted">${esc(CS.P(id).head)}</p><p class="xs">${mutualLine(id)}</p><div class="row wrap tight">${connectBtn(id)}</div></div></div>`).join('')}
      <a data-inline="1" class="small" href="people.html">See all people</a></section>`;
  };

  A.congrats = () => { S.congrats = true; refresh(); toast('Rima will see your congratulations', 'Undo', () => { S.congrats = false; refresh(); }); };

  CS.page(() => {
    const items = D.feed.map(item).filter(Boolean), next = upNext();
    $('#me-card').innerHTML = meCard();
    $('#up-next').innerHTML = next;
    $('#feed').innerHTML = items.join('');
    $('#feed-count').textContent = `${plural(items.length + (next ? 1 : 0), 'update')} since ${D.lastVisit}`;
    $('#strength-phone').innerHTML = strengthCard();
    $('#side').innerHTML = side();
  });
}
