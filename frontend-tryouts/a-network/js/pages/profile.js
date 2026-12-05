/* Profile: the hero screen of the network. Credibility first: who verified what, and when. */
{
  const { D, S, $, esc, icon, av, stack, achOf, achItem, vCount, connectBtn, tile, C, role, memberCount, strengthCard, plural, short, qp, A, F, refresh, toast, openDialog, closeDialog } = CS;
  const id = qp('id') || D.me, p = D.people[id], mine = id === D.me;
  let showAll = false;

  const clubsOf = () => {
    const out = [];
    Object.keys(D.clubs).forEach(c => {
      if (mine) { if (CS.isIn(c)) out.push([c, role(c) === 'founder' ? 'Founder · Admin' : 'Member']); return; }
      if (D.clubs[c].founder === id) out.push([c, 'Founder']);
      else if (c === 'cedar-nlp') { const m = S.members.find(x => x[0] === id); if (m) out.push([c, m[1]]); }
    });
    return out;
  };

  const placeLine = () => p.abroad ? `${icon('globe')}<span>${esc(p.city)} · Abroad</span>`
    : p.inst ? `${icon('building')}<span>${esc(D.institutions[p.inst].name)} · ${esc(p.city)}</span>` : `${icon('pin')}<span>${esc(p.city)} · Independent</span>`;

  const hero = () => {
    const links = [p.orcid && `<a class="btn btn-outline btn-sm" href="https://orcid.org/${p.orcid}" target="_blank" rel="noopener">ORCID <span class="mono">${esc(p.orcid)}</span>${icon('ext')}</a>`,
      p.scholar && `<a class="btn btn-outline btn-sm" href="https://scholar.google.com/scholar?q=${encodeURIComponent(p.name.replace(/^Dr\. /, ''))}" target="_blank" rel="noopener">Google Scholar ${icon('ext')}</a>`,
      mine && S.orcid && `<a class="btn btn-outline btn-sm" href="https://orcid.org/${esc(S.orcid)}" target="_blank" rel="noopener">ORCID <span class="mono">${esc(S.orcid)}</span>${icon('ext')}</a>`].filter(Boolean);
    const act = mine ? `<button class="btn btn-primary" data-act="addAch">${icon('plus')} Add achievement</button>` : connectBtn(id, true);
    return `<section class="card profile-hero">
      <div class="cover" aria-hidden="true"></div>
      <div class="card-body">
        <div class="hero-av">${av(id, 'lg')}</div>
        <h1 class="mt-sm">${esc(p.name)}</h1>
        <p class="lead">${esc(p.head)}</p>
        <p class="small muted row tight mt-sm">${placeLine()}</p>
        ${mine ? `<p class="small mt-sm"><a data-inline="1" href="people.html"><b>${CS.myConnections()}</b> connections</a></p>` : p.mutual ? `<p class="small mt-sm">${CS.mutualLine(id)}</p>` : ''}
        <div class="actionbar mt">${act}</div>
        ${links.length ? `<div class="row wrap tight mt">${links.join('')}</div>` : ''}
      </div></section>`;
  };

  const summary = () => {
    const a = achOf(id), v = a.filter(x => x.s === 'v'), pe = a.filter(x => x.s === 'p'), se = a.filter(x => x.s === 's');
    const by = [...new Set(v.map(x => x.by))];
    return `<section class="card trust-summary" aria-label="Achievements at a glance">
      <div class="ts v"><span class="ts-n">${CS.seal()}<b>${v.length}</b></span><span>verified${by.length === 1 ? ` by ${esc(by[0])}` : ''}</span></div>
      <div class="ts p"><span class="ts-n">${icon('clock')}<b>${pe.length}</b></span><span>waiting to be verified</span></div>
      <div class="ts s"><span class="ts-n">${icon('pencil')}<b>${se.length}</b></span><span>self-reported</span></div></section>`;
  };

  const achievements = () => {
    const a = achOf(id), v = a.filter(x => x.s === 'v'), rest = a.filter(x => x.s !== 'v');
    const shown = showAll ? v : v.slice(0, 3);
    return `<section class="card card-body stack" aria-labelledby="ach-h">
      <div class="row between wrap"><h2 id="ach-h">Achievements</h2><button class="btn btn-ghost btn-sm" data-act="vinfo">${icon('info')} How verification works</button></div>
      ${v.length ? `<h3 class="small muted">Verified by ${mine ? 'your' : 'their'} institution</h3><ul class="stack-sm">${shown.map(achItem).join('')}</ul>
        ${v.length > 3 ? `<button class="btn btn-outline btn-sm btn-block" data-act="achAll" aria-expanded="${showAll}">${showAll ? 'Show fewer' : `Show all ${v.length} verified`}</button>` : ''}` : `<p class="small muted">No verified achievements yet.</p>`}
      ${rest.length ? `<h3 class="small muted">Waiting and self-reported</h3><ul class="stack-sm">${rest.map(achItem).join('')}</ul>` : ''}
    </section>`;
  };

  const side = () => {
    const cl = clubsOf(), m = p.mutual;
    return `${mine ? strengthCard() : ''}
    ${m ? `<section class="card card-body stack-sm" aria-labelledby="mut-h"><h2 class="h3" id="mut-h">Mutual connections</h2>
      <ul class="link-list">${m.faces.map(f => `<li><a class="row" href="profile.html?id=${f}">${av(f, 'sm')}<span class="grow min0"><span class="block small strong">${esc(D.people[f].name)}</span><span class="xs muted trunc">${esc(D.people[f].head)}</span></span></a></li>`).join('')}</ul>
      ${m.count > m.faces.length ? `<p class="xs muted">and ${plural(m.count - m.faces.length, 'other')} you both know</p>` : ''}</section>` : ''}
    ${cl.length ? `<section class="card card-body stack-sm" aria-labelledby="cl-h"><h2 class="h3" id="cl-h">Clubs</h2>
      <ul class="link-list">${cl.map(([c, r]) => `<li><a class="row" href="club.html?id=${c}">${tile(C(c).ini, 'sm')}<span class="grow min0"><span class="block small strong trunc">${esc(C(c).name)}</span><span class="xs muted">${esc(r)} · ${memberCount(c)} members · ${CS.score(c)} fair score</span></span>${icon('chevr')}</a></li>`).join('')}</ul></section>` : ''}
    <section class="card card-body stack-sm" aria-labelledby="int-h"><h2 class="h3" id="int-h">Interests</h2><div class="row wrap tight">${p.interests.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div></section>`;
  };

  A.achAll = () => { showAll = !showAll; CS.render(); };
  A.vinfo = () => openDialog('How verification works', `<ul class="stack">
    <li class="ach ach-verified"><p class="t">Verified</p><p class="small">The institution confirmed it. We show which institution and when, so you can judge it yourself.</p></li>
    <li class="ach ach-pending"><p class="t">Waiting to be verified</p><p class="small">The researcher asked their institution to confirm it. Until it answers, it stays marked as waiting.</p></li>
    <li class="ach ach-self"><p class="t">Self-reported</p><p class="small">Added by the researcher without asking anyone to confirm it. Read it as their own word.</p></li></ul>
    <p class="small muted mt">Only verified achievements count toward the institution leaderboard.</p>`);
  A.addAch = () => openDialog('Add an achievement', `<form data-form="ach" class="stack">
    <div class="field"><label class="label" for="ak">Type</label><select id="ak" class="input">${['Publication', 'Conference talk', 'Grant', 'Award', 'Supervision', 'Dataset', 'Software', 'Teaching', 'Service'].map(k => `<option>${k}</option>`).join('')}</select></div>
    <div class="field"><label class="label" for="at">Title</label><input id="at" class="input" required maxlength="140" autocomplete="off" autofocus></div>
    <div class="field"><label class="label" for="ay">Year</label><select id="ay" class="input">${[2026, 2025, 2024, 2023, 2022].map(y => `<option>${y}</option>`).join('')}</select></div>
    <label class="check"><input type="checkbox" id="av"> <span>Ask LAU to verify it</span></label>
    <p class="xs muted">If you don't ask, it shows as self-reported. You can ask later.</p>
    <button class="btn btn-primary btn-block">Add achievement</button></form>`);
  F.ach = f => {
    const a = { k: f.querySelector('#ak').value, t: f.querySelector('#at').value.trim(), y: +f.querySelector('#ay').value, s: f.querySelector('#av').checked ? 'p' : 's', by: 'LAU' };
    if (!a.t) return;
    S.myAch.unshift(a); closeDialog(); refresh();
    toast(a.s === 'p' ? 'Added. LAU has been asked to verify it.' : 'Added as self-reported', 'Undo', () => { S.myAch.shift(); refresh(); });
  };

  CS.page(() => {
    if (!p) {
      $('#profile-main').innerHTML = `<section class="card"><div class="empty"><span class="empty-icon">${icon('users')}</span><div class="stack-sm"><h1 class="h2">Profile not found</h1><p class="small muted">This link doesn't match anyone on CedarScholar. They may have left, or the link may be incomplete.</p><div><a class="btn btn-outline btn-sm" href="people.html">Browse people</a></div></div></div></section>`;
      $('#profile-side').innerHTML = '';
      return;
    }
    document.title = `${p.name} · CedarScholar`;
    $('#profile-main').innerHTML = hero() + summary() + achievements();
    $('#profile-side').innerHTML = side();
  });
}
