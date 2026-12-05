/* Members: join requests (approve or decline, with Undo) and the member list with inline roles.
   Admin tools only for the founder; members see the list; non-members see why they can't. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, seal, av, href, person, stats, roleIn, toast, changed, plural, log } = CS;

  const c = CS.club(CS.param('id') || 'cedar-nlp');
  if (!c) {
    document.title = 'Club not found · CedarScholar';
    $('#main').innerHTML = `<div class="blocked"><span class="empty-ic">${ic('users', 26)}</span><h1>We couldn’t find that club</h1><p>Every active club is listed on Clubs.</p><div class="actions"><a class="btn btn-primary" href="clubs.html">See all clubs</a></div></div>`;
    return;
  }
  document.title = `Members · ${c.name} · CedarScholar`;
  const role = roleIn(c.id), admin = role === 'founder';
  $('#crumbs').innerHTML = `<a href="clubs.html">Clubs</a>${ic('chevR', 14)}<a href="${href.club(c.id)}">${esc(c.name)}</a>${ic('chevR', 14)}<span aria-current="page">Members</span>`;

  if (role === 'non') {
    $('#members-body').innerHTML = `<div class="blocked"><span class="empty-ic">${ic('lock', 26)}</span><h1>Members only</h1><p>Members of ${esc(c.name)} see who else is in it. Join the club to see the list.</p><div class="actions"><a class="btn btn-primary" href="${href.club(c.id)}">Go to the club</a></div></div>`;
    log('members: not a member of', c.id); return;
  }

  const roster = () => {
    const base = c.roster.filter(([id]) => id !== D.me || S.member[c.id]);
    return base.concat(c.id === 'cedar-nlp' ? S.approved.map(id => [id, 'Member', true]) : [])
      .map(([id, r, fresh]) => [id, S.roles[`${c.id}:${id}`] || r, fresh]);
  };

  function renderHead() {
    $('#m-title').textContent = 'Members';
    $('#m-meta').textContent = `${stats(c).members} members · ${c.policy} · ${c.cad}, ${c.place.toLowerCase()}`;
  }

  function renderRequests() {
    const el = $('#requests');
    if (!admin) {
      el.innerHTML = `<div class="card-head"><h2>Join requests</h2></div><p class="privacy">${ic('lock', 16)}<span>Only admins see and answer join requests.</span></p>`;
      return;
    }
    const reqs = c.id === 'cedar-nlp' ? S.requests.map(id => D.requests.find(r => r.id === id)) : [];
    el.innerHTML = `<div class="card-head"><h2>Requests to join${reqs.length ? `<span class="count-pill">${reqs.length}</span>` : ''}</h2></div>
      ${reqs.length ? `<ul class="rows">${reqs.map(r => { const p = person(r.id); return `<li class="req">
        <div class="row" style="padding:0;align-items:flex-start">${av(p, 48)}<span class="row-main"><a class="row-title" data-inline="1" href="${href.person(p.id)}">${esc(p.name)}</a><span>${esc(p.head)} · ${esc(p.city)}</span>
          <span class="row-meta">${p.ver ? `<span class="ver">${seal(14)} ${p.ver} verified</span>` : 'No verified achievements yet'} · ${r.mutual} mutual connections · ${esc(r.when)}</span></span></div>
        <blockquote class="msg">“${esc(r.msg)}”</blockquote>
        <div class="actions"><button class="btn btn-primary" type="button" data-approve="${p.id}">Approve</button><button class="btn btn-outline" type="button" data-decline="${p.id}">Decline</button></div></li>`; }).join('')}</ul>`
        : `<div class="empty"><span class="empty-ic">${ic('check', 22)}</span><h3>No requests waiting</h3><p>New requests show up here and in your notifications. Nothing else needs you right now.</p></div>`}`;
    $$('[data-approve]', el).forEach(b => b.addEventListener('click', () => answer(b.dataset.approve, true)));
    $$('[data-decline]', el).forEach(b => b.addEventListener('click', () => answer(b.dataset.decline, false)));
  }

  function answer(id, yes) {
    const p = person(id), at = S.requests.indexOf(id);
    S.requests.splice(at, 1);
    if (yes) S.approved.push(id);
    changed(); render();
    toast(yes ? `<b>${esc(p.name)}</b> is now a member. We’ve let them know.` : `Request from <b>${esc(p.name)}</b> declined`, {
      undo: () => { S.requests.splice(at, 0, id); S.approved = S.approved.filter(x => x !== id); changed(); render(); },
    });
    log(yes ? 'approved' : 'declined', id, 'for', c.id);
  }

  function renderRoster() {
    const list = roster(), s = stats(c);
    $('#roster').innerHTML = `<div class="card-head"><h2>Members</h2><span class="muted small">Showing ${list.length} of ${s.members}</span></div>
      <ul class="rows">${list.map(([id, r, fresh]) => { const p = person(id), me = id === D.me; return `<li><div class="row">${av(p, 40)}
        <span class="row-main"><a class="row-title" data-inline="1" href="${href.person(id)}">${esc(p.name)}${me ? ' <span class="muted" style="font-weight:400">(you)</span>' : ''}</a><span class="row-meta">${fresh ? 'Joined just now' : esc(p.head)}</span></span>
        ${admin && !me && r !== 'Founder' ? `<label class="sr-only" for="role-${id}">Role for ${esc(p.name)}</label><select class="select role-sel" id="role-${id}" data-role="${id}">${['Admin', 'Moderator', 'Member'].map(o => `<option ${o === r ? 'selected' : ''}>${o}</option>`).join('')}</select>`
          : `<span class="badge ${r === 'Founder' ? 'badge-accent' : ''}">${esc(r)}</span>`}</div></li>`; }).join('')}</ul>
      <p class="muted small" style="margin-top:10px">${admin ? 'Role changes apply at once and can be undone.' : 'Only admins change roles.'}</p>`;
    $$('[data-role]').forEach(sel => sel.addEventListener('change', () => {
      const id = sel.dataset.role, k = `${c.id}:${id}`, was = (roster().find(x => x[0] === id) || [])[1];
      S.roles[k] = sel.value; changed();
      toast(`<b>${esc(person(id).name)}</b> is now ${sel.value === 'Admin' ? 'an' : 'a'} ${sel.value.toLowerCase()}`, { undo: () => { S.roles[k] = was; changed(); render(); } });
      log('role', id, '→', sel.value);
    }));
  }

  function render() { renderHead(); renderRequests(); renderRoster(); }
  render();
  log('members', c.id, admin ? '(admin)' : '(member)', plural(S.requests.length, 'request'));
})();
