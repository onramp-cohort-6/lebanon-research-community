/* Members of a club Karim runs (?id=, Cedar NLP Circle by default): the join-request queue with Approve / Decline
   and Undo (no confirm dialogs), and the member list with an inline role change. */
(() => {
  const { D, S, $, esc, ic, param, person, club, relOf, where, verifiedCount, memberCount, av, mono, plural, verifiedBadge, empty, save } = CS;
  const id = param('id') || 'cedar-nlp', c = club(id);
  if (!c || relOf(id) !== 'founder') {
    document.title = 'Members · CedarScholar';
    $('#members-page').innerHTML = `<div class="card">${empty('lock', 'Only the club’s admins manage members', c ? `You can see who you know in ${c.name} on its page.` : 'This club doesn’t exist.', `<a class="btn btn-primary" href="${c ? `club.html?id=${id}` : 'clubs.html'}">${c ? 'Open the club' : 'Browse clubs'}</a>`)}</div>`;
    return;
  }
  S.ws = id; save();
  $('#main').classList.add(`k-${c.col}`);
  document.title = `Members · ${c.short} · CedarScholar`;
  let q = '';
  const MSG = Object.fromEntries(D.REQUESTS.map(r => [r.id, r.msg]));

  function reqHTML(pid) {
    const p = person(pid), v = verifiedCount(p);
    return `<article class="card req">
      <div class="req-top">${av(p, 'lg')}<div><h3><a href="profile.html?id=${p.id}" data-inline="1">${esc(p.name)}</a></h3><p class="sm muted">${esc(p.headline)} · ${esc(where(p))}</p></div></div>
      <blockquote class="msg">${esc(MSG[pid])}</blockquote>
      <div class="tags">${v ? verifiedBadge(v) : `<span class="badge badge-self">${ic('user', 'i-sm')} No verified achievements yet</span>`}${p.mutual ? `<span class="badge">${ic('users', 'i-sm')} ${plural(p.mutual, 'mutual connection')}</span>` : ''}</div>
      <div class="btn-row"><button class="btn btn-primary" type="button" data-action="approve" data-id="${p.id}">Approve</button><button class="btn btn-outline" type="button" data-action="decline" data-id="${p.id}">Decline</button></div>
    </article>`;
  }
  function rowsHTML() {
    const rows = S.members.filter(m => !q.trim() || person(m.id).name.toLowerCase().includes(q.trim().toLowerCase()));
    if (!rows.length) return `<li class="mrow sm muted">No member called “${esc(q.trim())}” in this list.</li>`;
    return rows.map(m => {
      const p = person(m.id);
      return `<li class="mrow">${av(p)}<div class="mrow-t"><a href="profile.html?id=${p.id}" data-inline="1">${esc(p.name)}${p.me ? ' (you)' : ''}</a><span class="sm muted">${esc(where(p))}</span></div>
        ${p.me ? '<span class="badge badge-k">Founder · Admin</span>' : `<label class="sr-only" for="role-${p.id}">Role for ${esc(p.name)}</label><select id="role-${p.id}" class="input role" data-role="${p.id}">${['Admin', 'Moderator', 'Member'].map(o => `<option${o === m.role ? ' selected' : ''}>${o}</option>`).join('')}</select>`}</li>`;
    }).join('');
  }
  function render() {
    $('#mem-club').innerHTML = `${mono(c, 'sm')}<a href="club.html?id=${id}" data-inline="1">${esc(c.name)}</a>`;
    $('#mem-sub').textContent = `${memberCount(c)} members · ${D.POLICY[c.policy].label.toLowerCase()} to join`;
    const n = S.requests.length;
    $('#req-count').textContent = n; $('#req-count').hidden = !n;
    $('#req-list').innerHTML = n ? S.requests.map(reqHTML).join('') : `<div class="card">${empty('check-circle', 'No requests waiting', 'New requests show up here. Approving adds the person at once, and you can undo it.')}</div>`;
    $('#mem-list').innerHTML = rowsHTML();
    const more = memberCount(c) - S.members.length;
    $('#mem-more').textContent = more > 0 ? `and ${more} more members` : '';
  }
  CS.actions.approve = b => {
    const pid = b.dataset.id, i = S.requests.indexOf(pid);
    S.requests.splice(i, 1); S.members.splice(2, 0, { id: pid, role: 'Member' }); CS.commit();
    CS.toast(`${person(pid).name} is now a member`, { undo: () => { S.requests.splice(i, 0, pid); S.members = S.members.filter(m => m.id !== pid); CS.commit(); } });
    $('[data-action="approve"]')?.focus();
  };
  CS.actions.decline = b => {
    const pid = b.dataset.id, i = S.requests.indexOf(pid);
    S.requests.splice(i, 1); CS.commit();
    CS.toast(`Declined ${person(pid).name}'s request`, { undo: () => { S.requests.splice(i, 0, pid); CS.commit(); } });
    $('[data-action="approve"]')?.focus();
  };
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t.dataset.role) return;
    const m = S.members.find(x => x.id === t.dataset.role), old = m.role;
    m.role = t.value; save();
    const a = { Admin: 'an admin', Moderator: 'a moderator', Member: 'a member' };
    CS.toast(`${person(m.id).name} is now ${a[m.role]}`, { undo: () => { m.role = old; CS.commit(); } });
  });
  $('#mem-q').addEventListener('input', e => { q = e.target.value; $('#mem-list').innerHTML = rowsHTML(); });
  CS.onChange(render);
})();
