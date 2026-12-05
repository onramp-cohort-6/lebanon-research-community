/* Members: the admin's join-request queue (approve or decline, with Undo, no confirm dialogs) and inline roles. */
{
  const { D, S, $, esc, icon, av, stack, tile, C, role, memberCount, vCount, where, plural, short, qp, A, CH, refresh, toast } = CS;
  const id = qp('id'), c = D.clubs[id];

  const req = pid => {
    const p = D.people[pid], r = D.joinRequests[pid], m = p.mutual;
    return `<li class="card"><div class="card-body stack">
      <div class="row top">${av(pid)}<div class="grow min0"><h3><a data-inline="1" href="profile.html?id=${pid}">${esc(p.name)}</a></h3><p class="small">${esc(p.head)}</p><p class="xs muted">${esc(where(p))}</p></div></div>
      ${r.msg ? `<blockquote class="msg small">${esc(r.msg)}</blockquote>` : ''}
      <div class="row wrap">${vCount(pid)}${m ? `<span class="xs muted row tight">${stack(m.faces)}${plural(m.count, 'mutual connection')}</span>` : ''}${CS.conn(pid) === 'yes' ? '<span class="badge green">Connected to you</span>' : ''}</div>
      <div class="row tight"><button class="btn btn-primary btn-sm grow" data-act="approve" data-id="${pid}">Approve</button><button class="btn btn-outline btn-sm grow" data-act="decline" data-id="${pid}">Decline</button></div>
    </div></li>`;
  };
  const memRow = ([pid, r]) => {
    const p = D.people[pid], you = pid === D.me;
    return `<li class="mrow">${av(pid, 'sm')}<div class="grow min0"><p class="small trunc"><a data-inline="1" class="strong link-plain" href="profile.html?id=${pid}">${esc(p.name)}</a>${you ? ' <span class="muted">(you)</span>' : ''}${S.newMember === pid ? ' <span class="badge green">New</span>' : ''}</p><p class="xs">${vCount(pid)}</p></div>
      ${you ? '<span class="badge">Founder · Admin</span>' : `<label class="sr-only" for="r-${pid}">Role for ${esc(p.name)}</label><select id="r-${pid}" class="input role-sel" data-change="role" data-id="${pid}">${['Admin', 'Moderator', 'Member'].map(x => `<option ${x === r ? 'selected' : ''}>${x}</option>`).join('')}</select>`}</li>`;
  };

  A.approve = el => {
    const pid = el.dataset.id, i = S.requests.indexOf(pid), prev = S.newMember;
    S.requests.splice(i, 1); S.members.push([pid, 'Member']); S.newMember = pid; refresh();
    toast(`${D.people[pid].name} is now a member`, 'Undo', () => { S.requests.splice(i, 0, pid); S.members = S.members.filter(m => m[0] !== pid); S.newMember = prev; refresh(); });
  };
  A.decline = el => {
    const pid = el.dataset.id, i = S.requests.indexOf(pid);
    S.requests.splice(i, 1); refresh();
    toast(`Declined ${short(pid)}'s request`, 'Undo', () => { S.requests.splice(i, 0, pid); refresh(); });
  };
  CH.role = el => {
    const m = S.members.find(x => x[0] === el.dataset.id), prev = m[1];
    m[1] = el.value; refresh();
    toast(`${D.people[m[0]].name} is now ${el.value === 'Admin' ? 'an' : 'a'} ${el.value.toLowerCase()}`, 'Undo', () => { m[1] = prev; refresh(); });
  };

  CS.page(() => {
    if (!c || role(id) !== 'founder') {
      $('#mem-body').hidden = true; $('#mem-side').innerHTML = '';
      $('#mem-head').innerHTML = `<section class="card"><div class="empty"><span class="empty-icon">${icon('lock')}</span><div class="stack-sm"><h1 class="h2">Only admins manage members</h1>
        <p class="small muted">${c ? `You're not an admin of ${esc(c.name)}, so its join requests and roles aren't shown to you.` : "This link doesn't match a club."}</p>
        <div><a class="btn btn-outline btn-sm" href="${c ? `club.html?id=${id}` : 'clubs.html'}">${c ? 'Go to the club' : 'Browse clubs'}</a></div></div></div></section>`;
      return;
    }
    document.title = `Members of ${c.name} · CedarScholar`;
    $('#mem-head').innerHTML = `<a class="crumb" href="club.html?id=${id}">${icon('chevl')} ${esc(c.name)}</a>
      <div class="row top mt-sm">${tile(c.ini, 'md')}<div class="grow min0"><h1>Members</h1><p class="small muted">${esc(c.name)} · ${memberCount(id)} members · approval required</p></div></div>`;
    $('#req-count').textContent = S.requests.length || '';
    $('#req-count').hidden = !S.requests.length;
    $('#req-list').innerHTML = S.requests.length ? `<ul class="stack">${S.requests.map(req).join('')}</ul>`
      : `<div class="card"><div class="empty"><span class="empty-icon">${icon('check')}</span><div><h3>No requests waiting</h3><p class="small muted">New ones will show up here and in your notifications.</p></div></div></div>`;
    $('#mem-list').innerHTML = `<ul class="card mem-card">${S.members.map(memRow).join('')}</ul><p class="small muted mt-sm">and ${memberCount(id) - S.members.length} more members</p>`;
    $('#mem-side').innerHTML = `<section class="card card-body stack-sm"><h2 class="h3">How joining works</h2>
      <p class="small">People ask to join with a short message. You see their verified achievements and who you both know, then approve or decline.</p>
      <p class="small muted">Approving adds them to the club's library and AI help. Declining sends no message.</p>
      <a data-inline="1" class="small" href="club.html?id=${id}">View the club page</a></section>`;
  });
}
