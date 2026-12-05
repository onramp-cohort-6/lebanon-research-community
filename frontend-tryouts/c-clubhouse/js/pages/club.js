/* One club, rendered by ?id=. What shows depends on Karim's relationship to it:
   member (RSVP, rating), founder (manage members, can't rate), not a member (the join ladder for its policy:
   open, approval or invite), request pending, invited. */
(() => {
  const { D, S, $, esc, ic, param, person, club, relOf, isIn, stats, fair, f2, pct, rankOf, memberCount, lib, paperOf,
    mono, av, stack, names, plural, relBadge, policyBadge, empty, ladderHTML, firstStepsHTML, sessionHTML, save } = CS;
  const id = param('id') || 'beirut-ai', c = club(id);
  const main = $('#main');

  if (!c) {
    document.title = 'Club not found · CedarScholar';
    $('#club-page').innerHTML = `<div class="card">${empty('search-x', 'This club doesn’t exist', 'It may have been closed, or the link is mistyped.', '<a class="btn btn-primary" href="clubs.html">Browse clubs</a>')}</div>`;
    return;
  }
  document.title = `${c.name} · CedarScholar`;
  main.classList.add(`k-${c.col}`);
  if (isIn(id)) { S.ws = id; save(); }
  let stars = S.ratings[id] || 0;

  function headActions() {
    const r = relOf(id);
    if (r === 'founder') { const n = S.requests.length; return `<a class="btn btn-primary" href="members.html?id=${id}">${ic('users', 'i-sm')} Manage members${n ? ` <span class="btn-count">${n}</span>` : ''}</a>`; }
    if (r === 'member') return `<button class="btn btn-secondary" type="button" popovertarget="club-more">${ic('check', 'i-sm')} Joined ${ic('chevron-down', 'i-sm')}</button>`;
    if (r === 'pending' || r === 'asked') return `<button class="btn btn-outline" type="button" data-action="cancel-join" data-id="${id}">Cancel request</button>`;
    if (r === 'invited') return `<button class="btn btn-primary" type="button" data-action="accept-invite" data-id="${id}">Accept invite</button><button class="btn btn-outline" type="button" data-action="decline-invite" data-id="${id}">Decline</button>`;
    const label = { open: 'Join club', approval: 'Request to join', invite: 'Ask for an invite' }[c.policy];
    return `<button class="btn btn-primary" type="button" data-action="join" data-id="${id}">${ic(c.policy === 'invite' ? 'mail' : 'user-plus', 'i-sm')} ${label}</button>`;
  }

  function headHTML() {
    const k = c.known.filter(x => x !== D.ME);
    const know = id === 'cedar-nlp' ? `You founded this club · ${plural(S.requests.length, 'request')} waiting`
      : k.length ? `You know ${plural(c.knownCount, 'member')}: ${names(k, c.knownCount)}` : '';
    return `<div class="club-head-in">
      ${mono(c, 'xl')}
      <div class="club-head-t">
        <h1>${esc(c.name)}</h1>
        <p class="meta"><span class="meta-item">${ic('users', 'i-sm')} ${memberCount(c)} members</span>${policyBadge(c)}<span class="meta-item">${ic('calendar', 'i-sm')} ${esc(c.cadence)}</span><span class="meta-item">${ic('pin', 'i-sm')} ${esc(c.place)}</span></p>
        <div class="tags">${relBadge(id)}${c.tags.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>
        ${know ? `<p class="know">${k.length && id !== 'cedar-nlp' ? stack(k) : ''}<span>${esc(know)}</span></p>` : ''}
      </div>
      <div class="club-head-actions">${headActions()}</div>
    </div>`;
  }

  function statusHTML() {
    const r = relOf(id);
    if (S.fresh[id] && r === 'member') return `<div class="fs">${firstStepsHTML(id)}</div>`;
    if (r === 'founder' || r === 'member') return '';
    const w = S.waits[id];
    const head = {
      none: `<h2>How joining works</h2><p class="sm muted">${esc(D.POLICY[c.policy].label)}. ${c.policy === 'open' ? 'Join in one step.' : c.policy === 'approval' ? 'The founder approves each new member.' : 'Members invite the people they read with.'}</p>`,
      pending: `<div class="sec-head"><h2>Your request</h2><span class="badge badge-pending">${ic('clock', 'i-sm')} Waiting for ${esc(person(c.founder).name)}</span></div>`,
      asked: `<div class="sec-head"><h2>Your invite request</h2><span class="badge badge-pending">${ic('clock', 'i-sm')} Waiting for ${esc(person(w ? w.by : c.founder).name)}</span></div>`,
      invited: `<div class="sec-head"><h2>You're invited</h2><span class="badge badge-k">${ic('mail', 'i-sm')} From ${esc(person(S.inviter[id] || c.founder).name)}</span></div>`
    }[r];
    return `${head}${w && w.msg ? `<blockquote class="msg">${esc(w.msg)}</blockquote>` : ''}${ladderHTML(c)}`;
  }

  function papersHTML() {
    if (!isIn(id)) return `<div class="lock-note">${ic('lock')}<p><strong>Papers and AI help are for members</strong><span class="sm muted">They stay inside the club: nothing is shared with other workspaces.</span></p></div>`;
    const items = lib(id);
    if (!items.length) return empty('book', 'No papers yet', 'Members add the papers the club reads. They stay inside the club.', `<a class="btn btn-outline" href="library.html?ws=${id}">${ic('plus', 'i-sm')} Add a paper</a>`);
    return `<ul class="mini-papers">${items.slice(0, 4).map(it => {
      const p = paperOf(it.id), st = it.st === 'indexed' ? `<span class="badge badge-verified">${ic('check', 'i-sm')} Indexed</span>` : it.st === 'indexing' ? `<span class="badge">${ic('clock', 'i-sm')} Indexing</span>` : `<span class="badge badge-fail">${ic('alert', 'i-sm')} Indexing failed</span>`;
      return `<li>${ic('file', 'muted')}<span class="mp-t">${it.added ? `<strong>${esc(p.title)}</strong>` : `<a href="paper.html?id=${it.id}&ws=${id}" data-inline="1">${esc(p.title)}</a>`}<span class="sm muted">${esc([p.by, p.year].filter(Boolean).join(' · '))}</span></span>${st}</li>`;
    }).join('')}</ul>`;
  }

  function scoreHTML() {
    const st = stats(c), s = st.v / (st.v + D.M);
    return `<div class="score-big"><span class="score-num">${f2(fair(c))}</span><span><strong>Rank ${rankOf(id)} of ${D.CLUBS.length}</strong><span class="sm muted">${plural(st.v, 'rating')}, average ${st.R.toFixed(1)}</span></span></div>
      <div class="wbar" role="img" aria-label="${pct(s)} from its own ratings, ${pct(1 - s)} from the platform average"><span style="width:${(s * 100).toFixed(1)}%"></span></div>
      <p class="sm muted">${pct(s)} from its own ratings, ${pct(1 - s)} from the platform average of ${D.C}</p>
      <button class="btn btn-ghost btn-sm" type="button" data-action="why" data-id="${id}">${ic('info', 'i-sm')} Why this rank</button>`;
  }

  const lockNote = (i, t, p) => `<div class="lock-note">${ic(i)}<p><strong>${esc(t)}</strong><span class="sm muted">${esc(p)}</span></p></div>`;
  function rateHTML() {
    const r = relOf(id);
    if (r === 'founder') return lockNote('shield-check', "You can't rate this club", "You founded this club, so you can't rate it: that keeps the ranking fair.");
    if (r !== 'member') return lockNote('lock', 'Join to rate', 'Only members who take part can rate a club. That keeps every score honest.');
    if (S.fresh[id]) return lockNote('clock', 'Rate after your first session', 'You can rate the club once you have taken part in a session.');
    const mine = S.ratings[id];
    return `<form data-form="rate" class="rate-form">
      <p class="sm">${mine ? `You rated it ${plural(mine, 'star')}.` : 'How is this club for you?'}</p>
      <div class="stars" role="radiogroup" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star${n <= stars ? ' on' : ''}" role="radio" aria-checked="${stars === n}" aria-label="${plural(n, 'star')}" data-action="star" data-n="${n}">${ic('star')}</button>`).join('')}</div>
      <details class="subs"><summary>Add detail <span class="muted">(optional)</span></summary>
        ${['Paper choice', 'Discussion', 'Organisation'].map((l, i) => `<label class="label" for="sub${i}">${l}</label><select id="sub${i}" class="input"><option value="">Skip</option>${[5, 4, 3, 2, 1].map(n => `<option>${n}</option>`).join('')}</select>`).join('')}
      </details>
      <button class="btn btn-outline btn-block" type="submit" ${stars && stars !== mine ? '' : 'disabled'}>${mine ? 'Update rating' : 'Save rating'}</button>
      <p class="sm muted">Your rating moves the fair score a little, like every member's.</p>
    </form>`;
  }

  function knownHTML() {
    const k = c.known.filter(x => x !== D.ME);
    if (!k.length) return '<p class="sm muted">No one you know is here yet.</p>';
    const rest = c.knownCount - k.length;
    return `<ul class="people-mini">${k.map(pid => { const p = person(pid); return `<li>${av(p, 'sm')}<span><a href="profile.html?id=${p.id}" data-inline="1">${esc(p.name)}</a><span class="sm muted">${pid === c.founder ? 'Founder' : esc(p.headline)}</span></span></li>`; }).join('')}</ul>
      ${rest > 0 ? `<p class="sm muted">and ${plural(rest, 'other person', 'other people')} you know</p>` : ''}`;
  }

  function aboutHTML() {
    const f = person(c.founder);
    return `<p>${esc(c.about)}</p><dl class="dl">
      <dt>Meets</dt><dd>${esc(c.cadence)}</dd><dt>Where</dt><dd>${esc(c.place)}</dd><dt>Joining</dt><dd>${esc(D.POLICY[c.policy].label)}</dd>
      <dt>Founder</dt><dd>${f.me ? 'You' : `<a href="profile.html?id=${f.id}" data-inline="1">${esc(f.name)}</a>`}</dd></dl>`;
  }

  function render() {
    $('#club-head').innerHTML = headHTML();
    const st = statusHTML(), box = $('#club-status');
    box.innerHTML = st; box.hidden = !st;
    $('#club-session').innerHTML = c.session ? sessionHTML(id, { primary: true })
      : `<div class="card">${lockNote('calendar', 'The next date isn’t set yet', `${c.cadence}, ${c.place.toLowerCase() === 'online' ? 'online' : 'in ' + c.place}. Members hear first when it is.`)}</div>`;
    $('#club-papers').innerHTML = papersHTML();
    const all = $('#club-lib-link'); all.hidden = !isIn(id); all.href = `library.html?ws=${id}`;
    $('#club-about').innerHTML = aboutHTML();
    $('#club-score').innerHTML = scoreHTML();
    $('#club-rate').innerHTML = rateHTML();
    $('#club-known').innerHTML = knownHTML();
    $('#club-more').innerHTML = `<ul class="menu"><li><button type="button" class="menu-item" data-action="copy-link">${ic('link', 'i-sm')} Copy link</button></li>${relOf(id) === 'member' ? `<li><button type="button" class="menu-item danger" data-action="leave" data-id="${id}">${ic('logout', 'i-sm')} Leave club</button></li>` : ''}</ul>`;
    document.body.classList.toggle('is-member', isIn(id));
  }

  CS.actions.star = b => { stars = +b.dataset.n; render(); CS.$(`.star[data-n="${stars}"]`)?.focus(); };
  CS.actions['copy-link'] = () => {
    $('#club-more').hidePopover?.();
    const done = () => CS.toast('Link copied');
    try { navigator.clipboard.writeText(location.href).then(done, done); } catch (e) { done(); }
  };
  CS.forms.rate = () => {
    if (!stars) return;
    const prev = S.ratings[id];
    S.ratings[id] = stars; CS.commit();
    CS.toast(`Rating saved. Fair score now ${f2(fair(c))}`, { undo: () => { if (prev) S.ratings[id] = prev; else delete S.ratings[id]; stars = prev || 0; CS.commit(); } });
  };
  // Arrow keys move between the stars, like a radio group
  $('#club-rate').addEventListener('keydown', e => {
    if (!e.target.classList.contains('star') || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    stars = Math.min(5, Math.max(1, (stars || 0) + (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1)));
    render(); $(`.star[data-n="${stars}"]`).focus();
  });
  CS.onChange(render);
})();
