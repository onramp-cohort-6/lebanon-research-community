/* Profile: who someone is, what their institution verified, and their clubs. Rendered by ?id=. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, seal, av, avstack, mono, href, person, stats, dialog, toast, changed, log } = CS;

  const id = CS.param('id') || D.me;
  const p = person(id);
  let tab = 'all', more = false;

  if (!p) {
    document.title = 'Person not found · CedarScholar';
    $('#main').innerHTML = `<div class="blocked"><span class="empty-ic">${ic('user', 26)}</span><h1>We couldn’t find that person</h1><p>The link may be old, or the profile was removed. Everyone on CedarScholar is listed in People.</p><div class="actions"><a class="btn btn-primary" href="people.html">Go to People</a></div></div>`;
    log('profile not found:', id);
    return;
  }
  const isMe = p.id === D.me;
  document.title = `${p.name} · CedarScholar`;

  const achs = () => (D.achievements[p.id] || []).concat(isMe ? S.ach : []);
  const clubsOf = () => isMe
    ? D.clubs.filter(c => S.member[c.id]).map(c => [c, S.member[c.id] === 'founder' ? 'Founder' : 'Member'])
    : D.clubs.map(c => [c, (c.roster.find(([pid]) => pid === p.id) || [])[1]]).filter(([, r]) => r);

  function connectArea() {
    if (isMe) return `<button class="btn btn-primary" type="button" id="add-ach">${ic('plus', 18)} Add achievement</button>`;
    if (p.connected) return `<span class="badge badge-accent" style="min-height:40px;padding:0 14px">${ic('userCheck', 16)} Connected</span>`;
    if (S.conn[p.id]) return `<span class="badge badge-pending" style="min-height:40px;padding:0 14px">${ic('clock', 16)} Request pending</span><button class="btn btn-ghost" type="button" id="withdraw">Withdraw</button>`;
    return `<button class="btn btn-primary" type="button" id="connect">${ic('userPlus', 18)} Connect</button>`;
  }

  function renderHero() {
    const where = p.inst === 'Abroad' ? `Abroad · ${p.city}` : `${p.inst} · ${p.city}`;
    const social = isMe ? `<span>${ic('users', 16)} ${p.connections} connections</span>`
      : p.mutual && p.id !== 'rima-haddad' ? `<span>${ic('users', 16)} ${p.mutual} mutual connections</span>` : '';
    const mutual = p.id === 'rima-haddad' ? `<p class="mutual" style="margin-top:10px">${avstack(['nadine-abi-rached', 'omar-itani', 'maya-khoury'])}<span><a class="link" data-inline="1" href="profile.html?id=nadine-abi-rached">Nadine Abi Rached</a>, <a class="link" data-inline="1" href="profile.html?id=omar-itani">Omar Itani</a>, <a class="link" data-inline="1" href="profile.html?id=maya-khoury">Maya Khoury</a> and 9 others are mutual connections</span></p>` : '';
    $('#profile-hero').innerHTML = `<div class="profile-band" aria-hidden="true"></div>
      <div class="profile-id">${av(p, 96)}
        <div><h1 id="p-name">${esc(p.name)}</h1><p class="headline">${esc(p.head)}</p>
          <div class="meta-line"><span>${ic('pin', 16)} ${esc(where)}</span><span>${ic('flask', 16)} ${esc(p.field)}</span>${social}</div>${mutual}</div>
        <div class="actions">${connectArea()}</div></div>`;
    const c = $('#connect'), w = $('#withdraw'), a = $('#add-ach');
    if (c) c.addEventListener('click', () => { S.conn[p.id] = true; changed(); renderHero(); toast(`Request sent to <b>${esc(p.name)}</b>`, { undo: () => { delete S.conn[p.id]; changed(); renderHero(); } }); });
    if (w) w.addEventListener('click', () => { delete S.conn[p.id]; changed(); renderHero(); toast('Request withdrawn'); });
    if (a) a.addEventListener('click', addAchievement);
  }

  function achRow(a, i) {
    const tag = a.st === 'ver' ? `<span class="ver">${seal(16)} Verified by ${esc(a.by)} · ${esc(a.when)}</span>`
      : a.st === 'pend' ? `<span class="pend">${ic('pending', 16)} Pending · waiting for ${esc(a.by)} to verify</span>`
      : `<span class="selfr">${ic('user', 16)} Self-reported · not verified by an institution</span>`;
    let cg = '';
    if (!isMe && i === 0 && a.st === 'ver') cg = S.congrats[p.id] ? `<span class="muted small">${ic('check', 14)} You congratulated ${esc(p.first)}</span>` : `<button class="btn btn-outline btn-sm" type="button" id="congrats">Congratulate</button>`;
    return `<li class="ach-row"><span class="ach-k">${esc(a.k)}</span><span class="ach-t">${esc(a.t)}</span><span class="ach-meta">${tag}${cg}</span></li>`;
  }

  function renderAch() {
    const all = achs(), el = $('#achievements');
    if (!all.length) {
      el.innerHTML = `<div class="card-head"><h2>Achievements</h2></div>${p.ver
        ? `<p class="ver" style="font-size:15px">${seal(18)} ${p.ver} ${p.ver > 1 ? 'achievements' : 'achievement'} verified by their institution</p><p class="muted" style="margin-top:6px">${esc(p.first)} keeps the details private. The count is public.</p>`
        : `<div class="empty"><span class="empty-ic">${ic('shield', 22)}</span><h3>No verified achievements yet</h3><p>When ${esc(p.first)}’s institution verifies a publication, grant or award, it shows up here with who verified it and when.</p></div>`}`;
      return;
    }
    const groups = { ver: all.filter(a => a.st === 'ver'), pend: all.filter(a => a.st === 'pend'), self: all.filter(a => a.st === 'self') };
    const tabs = [['all', 'All', all.length], ['ver', 'Verified', groups.ver.length], ['pend', 'Pending', groups.pend.length], ['self', 'Self-reported', groups.self.length]].filter(t => t[2] || t[0] === 'all');
    let list;
    if (tab === 'all') {
      const shown = more ? groups.ver : groups.ver.slice(0, 3);
      list = shown.map(achRow).join('') + (groups.ver.length > 3 && !more ? `<li style="padding:8px 0"><button class="btn btn-ghost btn-sm" type="button" id="more">Show ${groups.ver.length - 3} more verified</button></li>` : '')
        + groups.pend.concat(groups.self).map(a => achRow(a, 9)).join('');
    } else list = groups[tab].map((a, i) => achRow(a, tab === 'ver' ? i : 9)).join('');
    el.innerHTML = `<div class="card-head"><h2>Achievements</h2><span class="muted small">${groups.ver.length} verified · ${groups.pend.length} pending · ${groups.self.length} self-reported</span></div>
      <div class="chips" role="group" aria-label="Show achievements">${tabs.map(([k, l, n]) => `<button class="chip" type="button" aria-pressed="${tab === k}" data-tab="${k}">${l} <span class="n">${n}</span></button>`).join('')}</div>
      <ul class="rows">${list}</ul>`;
    $$('[data-tab]', el).forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; renderAch(); }));
    const m = $('#more'); if (m) m.addEventListener('click', () => { more = true; renderAch(); });
    const cg = $('#congrats'); if (cg) cg.addEventListener('click', () => { S.congrats[p.id] = true; changed(); renderAch(); toast(`You congratulated <b>${esc(p.first)}</b>`); });
  }

  function renderRail() {
    const cl = clubsOf();
    let html = `<section class="card card-pad"><div class="card-head"><h2>Clubs</h2></div>${cl.length
      ? `<ul class="rows mini-rows">${cl.map(([c, r]) => `<li><a class="row" href="${href.club(c.id)}">${mono(c, 40)}<span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-meta">${esc(r)} · ${stats(c).members} members</span></span></a></li>`).join('')}</ul>`
      : `<p class="muted">Not in a club yet.</p>`}</section>`;
    if (isMe) {
      const items = [['Headline and institution', true], ['Interests', true], ['A verified achievement', true], ['Your ORCID iD', !!S.orcid]];
      const done = items.filter(x => x[1]).length, pct = Math.round(done / items.length * 100);
      html = `<section class="card card-pad complete"><div class="card-head" style="margin:0"><h2>Your profile</h2><span class="muted small">${pct}% complete</span></div>
        <span class="progress" role="progressbar" aria-label="Profile complete" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span>
        <ul class="detail-list">${items.map(([t, ok]) => `<li>${ok ? ic('check', 16) : ic('plus', 16)} <span class="${ok ? 'muted' : ''}">${t}</span></li>`).join('')}</ul>
        ${S.orcid ? `<p class="muted small">ORCID ${esc(S.orcid)}</p>` : '<button class="btn btn-outline btn-sm" type="button" id="orcid">Add your ORCID iD</button>'}</section>` + html
        + `<section class="card card-pad"><div class="card-head"><h2>Interests</h2></div><div class="actions">${p.interests.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div></section>`;
    } else if (p.id === 'rima-haddad') {
      html += `<section class="card card-pad"><div class="card-head"><h2>Elsewhere</h2></div><div class="actions"><a class="btn btn-outline btn-sm" href="https://orcid.org" target="_blank" rel="noopener">ORCID ${ic('ext', 14)}</a><a class="btn btn-outline btn-sm" href="https://scholar.google.com" target="_blank" rel="noopener">Google Scholar ${ic('ext', 14)}</a></div></section>`;
    }
    $('#rail').innerHTML = html;
    const o = $('#orcid');
    if (o) o.addEventListener('click', () => dialog({
      title: 'Add your ORCID iD', desc: 'It links your verified work to the records researchers already use.',
      body: `<div class="field"><label class="label" for="orcid-in">ORCID iD</label><input class="input" id="orcid-in" name="orcid" inputmode="numeric" placeholder="0000-0000-0000-0000" autocomplete="off" autofocus><span class="hint">Sixteen digits in four groups.</span><span class="err" id="orcid-err" hidden>That doesn’t look like an ORCID iD. It has four groups of four digits.</span></div>`,
      foot: '<button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">Save</button>',
      onSubmit: (fd, d) => {
        const v = String(fd.get('orcid') || '').trim();
        if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(v)) { $('#orcid-err', d).hidden = false; return false; }
        S.orcid = v; changed(); renderRail(); toast('ORCID iD added. Your profile is complete.');
      },
    }));
  }

  function addAchievement() {
    dialog({
      title: 'Add an achievement', desc: `Ask ${p.inst} to verify it, or list it as self-reported.`,
      body: `<div class="field"><label class="label" for="a-kind">Kind</label><select class="select" id="a-kind" name="kind">${['Publication', 'Conference talk', 'Grant', 'Award', 'Supervision', 'Peer review'].map(k => `<option>${k}</option>`).join('')}</select></div>
        <div class="field"><label class="label" for="a-title">Title</label><input class="input" id="a-title" name="title" autocomplete="off" autofocus><span class="err" id="a-err" hidden>Add a title so others know what it is.</span></div>
        <label class="check"><input type="checkbox" data-inline="1" name="verify"><span>Ask ${esc(p.inst)} to verify it<br><span class="muted small">Your institution confirms it before it shows as verified. Unticked, it shows as self-reported.</span></span></label>`,
      foot: '<button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">Add</button>',
      onSubmit: (fd, d) => {
        const t = String(fd.get('title') || '').trim();
        if (!t) { $('#a-err', d).hidden = false; return false; }
        const verify = fd.get('verify') === 'on';
        S.ach.push({ k: fd.get('kind'), t, st: verify ? 'pend' : 'self', by: p.inst }); changed(); renderAch();
        toast(verify ? `Added. <b>${esc(p.inst)}</b> will be asked to verify it.` : 'Added as self-reported');
      },
    });
  }

  renderHero(); renderAch(); renderRail();
  log('profile', p.id);
})();
