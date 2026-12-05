/* One club: about, next session, people you know, joining by its policy, and rating with its blocked states. */
{
  const { D, S, $, esc, icon, av, stack, tile, C, role, isIn, stats, score, memberCount, POLICY, plural, papersIn, paperState, vCount, qp, A, F, refresh, toast, openDialog, closeDialog } = CS;
  const id = qp('id'), c = D.clubs[id];
  let pick = 0, subOpen = false;
  document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('subscores')) subOpen = e.target.open; }, true);

  const actions = () => {
    const r = role(id);
    if (r === 'founder') return { main: `<a class="btn btn-primary" href="members.html?id=${id}">${icon('users')} Manage members</a>`, more: `<a class="btn btn-outline" href="library.html?ws=${id}">${icon('book')} Open library</a>` };
    if (r === 'member') return { main: `<a class="btn btn-primary" href="library.html?ws=${id}">${icon('book')} Open library</a>`, more: `<button class="btn btn-ghost" data-act="leave">${icon('userminus')} Leave club</button>` };
    if (r === 'requested') return { main: `<button class="btn btn-outline" data-act="cancelJoin">Cancel request</button>`, more: `<span class="btn btn-static">${icon('clock')} Request sent</span>` };
    if (c.policy === 'open') return { main: `<button class="btn btn-primary" data-act="join">${icon('userplus')} Join club</button>`, more: '' };
    if (c.policy === 'approval') return { main: `<button class="btn btn-primary" data-act="request">Request to join</button>`, more: '' };
    return { main: '', more: '' };
  };

  const statusLine = () => {
    const r = role(id), [pi, pl] = POLICY[c.policy];
    if (r === 'founder') return `<p class="small row tight ok-text">${icon('award')}<span>You founded this club</span></p>`;
    if (r === 'member') return `<p class="small row tight ok-text">${icon('check')}<span>You're a member</span></p>`;
    if (r === 'requested') return `<p class="small row tight muted">${icon('clock')}<span>Your request is with the admins. You'll get a notification when they answer.</span></p>`;
    if (c.policy === 'invite') return `<div class="alert">${icon('mail')}<div><b class="small">Invite only</b><p class="small">Members invite new people. If you know a member, ask them to invite you.</p></div></div>`;
    return `<p class="small row tight muted">${icon(pi)}<span>${pl}${c.policy === 'approval' ? '. The admins review each request.' : '. Join and come to the next meeting.'}</span></p>`;
  };

  const hero = () => {
    const s = stats(id), a = actions();
    return `<section class="card club-hero">
      <div class="cover" aria-hidden="true"></div>
      <div class="card-body stack">
        <div class="hero-av">${tile(c.ini, 'lg')}</div>
        <div><h1>${esc(c.name)}</h1><p class="small muted">Club · ${c.tags.map(esc).join(' · ')}</p></div>
        <dl class="stats">
          <div><dt>Members</dt><dd>${memberCount(id)}</dd></div>
          <div><dt>Fair score</dt><dd class="row tight">${icon('star', 'fill star-i')}${score(id)}</dd><dd class="xs muted">${plural(s.v, 'rating')}</dd></div>
          <div><dt>Meets</dt><dd>${esc(c.cadShort)}</dd><dd class="xs muted">${esc(c.place)}</dd></div>
        </dl>
        ${c.know ? `<p class="small row tight">${stack(c.know.faces)}<span><b>${c.know.count} people you know</b> are members</span></p>` : ''}
        ${c.founder && c.founder !== D.me ? `<p class="small row top tight">${av(c.founder, 'xs')}<span>Founded by <a data-inline="1" href="profile.html?id=${c.founder}">${esc(D.people[c.founder].name)}</a><br>${vCount(c.founder)}</span></p>` : ''}
        ${statusLine()}
        ${a.main || a.more ? `<div class="actionbar">${a.main}${a.more}</div>` : ''}
      </div></section>`;
  };

  const next = () => {
    const n = c.next; if (!n) return '';
    const p = D.papers[n.paper];
    return `<section class="card card-body stack-sm" aria-labelledby="next-h">
      <p class="small muted row tight">${icon('cal')}<span>Next session · ${esc(n.when)}</span></p>
      <h2 id="next-h" class="serif h-xl">${esc(n.title)}</h2>
      <p class="small row tight">${av(n.host, 'xs')}<span>Hosted by <a data-inline="1" href="profile.html?id=${n.host}">${esc(D.people[n.host].name)}</a></span></p>
      <p class="small row tight">${icon('pin')}<span>${esc(n.place)}</span></p>
      ${isIn(id) ? `<a class="focus-row" href="paper.html?id=${n.paper}&amp;ws=${id}"><span class="mono-tile sm" aria-hidden="true">${icon('file')}</span><span class="grow min0"><span class="block xs muted">Focus paper</span><span class="block serif strong">${esc(p.title)}</span></span>${icon('chevr')}</a>`
        : `<div class="focus-row"><span class="mono-tile sm" aria-hidden="true">${icon('file')}</span><span class="grow min0"><span class="block xs muted">Focus paper</span><span class="block serif strong">${esc(p.title)}</span><span class="block xs muted">Members read it in the club library</span></span></div>`}
    </section>`;
  };

  const about = () => `<section class="card card-body stack-sm" aria-labelledby="about-h"><h2 id="about-h">About</h2><p>${esc(c.about)}</p>
    <dl class="facts mt-sm"><dt>Meets</dt><dd>${esc(c.cadence)}</dd><dt>Place</dt><dd>${esc(c.place)}</dd><dt>Joining</dt><dd>${POLICY[c.policy][1]}</dd></dl></section>`;

  const library = () => {
    const ps = papersIn(id), ready = ps.filter(p => paperState(p).st === 'indexed').length;
    if (isIn(id)) return `<a class="card card-body row side-link" href="library.html?ws=${id}">${icon('book')}<span class="grow"><span class="block strong">Library</span><span class="small muted">${ps.length ? `${plural(ps.length, 'paper')} · ${ready} ready for AI help` : 'No papers yet'}</span></span>${icon('chevr')}</a>`;
    return `<section class="card card-body"><div class="alert">${icon('lock')}<div><b class="small">Library: members only</b><p class="small">Members read the club's papers here with AI help. It opens once you're a member.</p></div></div></section>`;
  };

  const rating = () => {
    const s = stats(id), r = role(id), mine = S.ratings[id];
    let body;
    if (r === 'none' || r === 'requested') body = `<div class="alert">${icon('lock')}<div><b class="small">Join to rate</b><p class="small">Only members can rate a club, so every rating comes from someone who takes part.</p></div></div>`;
    else if (r === 'founder') body = `<div class="alert">${icon('lock')}<div><b class="small">You can't rate this club</b><p class="small">You founded this club, so you can't rate it: that keeps the ranking fair.</p></div></div>`;
    else if (mine) body = `<div class="row wrap"><span class="stars-static" aria-label="Your rating: ${mine} of 5">${[1, 2, 3, 4, 5].map(n => icon('star', n <= mine ? 'fill' : '')).join('')}</span><span class="small">You rated it ${mine} of 5</span><button class="btn btn-ghost btn-sm" data-act="editRate">Change</button></div>`;
    else body = `<p class="small strong" id="rate-l">Your rating</p>
      <div class="stars" role="radiogroup" aria-labelledby="rate-l">${[1, 2, 3, 4, 5].map(n => `<button class="star ${n <= pick ? 'on' : ''}" type="button" role="radio" aria-checked="${n === pick}" aria-label="${plural(n, 'star')}" data-act="rate" data-id="${n}">${icon('star')}</button>`).join('')}</div>
      <details class="subscores" ${subOpen ? 'open' : ''}><summary class="small">Add detail (optional)</summary><div class="stack-sm mt-sm">${['Discussion', 'Paper choice', 'Organisation'].map((x, i) => `<div class="row between"><label class="small" for="sub-${i}">${x}</label><select id="sub-${i}" class="input sub-sel"><option value="">Skip</option>${[1, 2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select></div>`).join('')}</div></details>
      <button class="btn btn-secondary btn-block" data-act="saveRate" ${pick ? '' : 'disabled'}>Save rating</button>`;
    return `<section class="card card-body stack-sm" aria-labelledby="rating-h">
      <div class="row between"><h2 class="h3" id="rating-h">Rating</h2><button class="btn btn-ghost btn-sm" data-act="why" data-id="${id}">Why ${score(id)}?</button></div>
      <p class="small"><span class="big-num">${score(id)}</span> fair score · average ${s.R.toFixed(1)} from ${plural(s.v, 'rating')}</p>${body}</section>`;
  };

  const known = () => {
    if (id !== 'cedar-nlp' || !isIn(id)) return '';
    const ids = S.members.map(m => m[0]).filter(x => x !== D.me);
    return `<section class="card card-body stack-sm" aria-labelledby="known-h"><h2 class="h3" id="known-h">Members you know</h2>
      <ul class="link-list">${ids.map(x => `<li><a class="row" href="profile.html?id=${x}">${av(x, 'sm')}<span class="grow min0"><span class="block small strong">${esc(D.people[x].name)}</span><span class="xs muted">${esc(S.members.find(m => m[0] === x)[1])}</span></span></a></li>`).join('')}</ul>
      ${role(id) === 'founder' ? `<a data-inline="1" class="small" href="members.html?id=${id}">Manage members</a>` : ''}</section>`;
  };

  const was = () => S.clubs[id];
  A.join = () => { S.clubs[id] = 'member'; refresh(); toast(`You joined ${c.name}`, 'Undo', () => { delete S.clubs[id]; refresh(); }); };
  A.request = () => openDialog(`Ask to join ${c.name}`, `<form data-form="join" class="stack">
    <p class="small">The admins review each request. They'll see your profile, your verified achievements and your message.</p>
    <p class="small row tight">${av(D.me, 'xs')}<span>${esc(D.people[D.me].name)} · ${vCount(D.me)}</span></p>
    <div class="field"><label class="label" for="jmsg">Message to the admins <span class="muted">(optional)</span></label><textarea id="jmsg" class="input" rows="4" maxlength="300" placeholder="What you work on, and why you'd like to join" autofocus></textarea></div>
    <button class="btn btn-primary btn-block">Send request</button></form>`);
  F.join = f => { S.clubs[id] = 'requested'; S.joinMsg[id] = f.querySelector('#jmsg').value.trim(); closeDialog(); refresh(); toast('Request sent. The admins will review it.', 'Undo', () => { delete S.clubs[id]; refresh(); }); };
  A.cancelJoin = () => { delete S.clubs[id]; refresh(); toast('Request cancelled', 'Undo', () => { S.clubs[id] = 'requested'; refresh(); }); };
  A.leave = () => {
    const prevWs = S.ws, r = was(); delete S.clubs[id]; if (S.ws === id) S.ws = 'personal';
    refresh(); toast(`You left ${c.name}`, 'Undo', () => { S.clubs[id] = r; S.ws = prevWs; refresh(); });
  };
  A.rate = el => { pick = +el.dataset.id; CS.render(); };
  A.saveRate = () => { if (!pick) return; S.ratings[id] = pick; refresh(); toast('Rating saved. Thanks for rating.', 'Undo', () => { delete S.ratings[id]; refresh(); }); };
  A.editRate = () => { pick = S.ratings[id]; delete S.ratings[id]; refresh(); };

  CS.page(() => {
    if (!c) {
      $('#club-main').innerHTML = `<section class="card"><div class="empty"><span class="empty-icon">${icon('clubs')}</span><div class="stack-sm"><h1 class="h2">Club not found</h1><p class="small muted">This link doesn't match a club on CedarScholar. It may have closed, or the link may be incomplete.</p><div><a class="btn btn-outline btn-sm" href="clubs.html">Browse clubs</a></div></div></div></section>`;
      $('#club-side').innerHTML = '';
      return;
    }
    document.title = `${c.name} · CedarScholar`;
    $('#club-main').innerHTML = hero() + next() + about();
    $('#club-side').innerHTML = library() + rating() + known();
  });
}
