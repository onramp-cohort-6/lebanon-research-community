/* Club: about, next session, library, members and the rating, all by role (founder, member, non-member). */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, $$, esc, ic, av, avstack, mono, href, person, paper, stats, rankOf, roleIn, papersIn, paperStatus, dialog, toast, changed, join, leave, whyRank, plural, log } = CS;

  const c = CS.club(CS.param('id') || 'beirut-ai');
  if (!c) {
    document.title = 'Club not found · CedarScholar';
    $('#main').innerHTML = `<div class="blocked"><span class="empty-ic">${ic('users', 26)}</span><h1>We couldn’t find that club</h1><p>It may have been renamed or closed. Every active club is listed on Clubs.</p><div class="actions"><a class="btn btn-primary" href="clubs.html">See all clubs</a></div></div>`;
    log('club not found:', CS.param('id'));
    return;
  }
  document.title = `${c.name} · CedarScholar`;
  const draft = { stars: 0, detail: false };
  const known = () => c.known || (() => { const ids = c.roster.map(([id]) => id).filter(id => person(id).connected); return ids.length ? { count: ids.length, ids } : null; })();

  function joinArea(role) {
    if (role === 'founder') return `<div class="actions"><a class="btn btn-primary" href="${href.members(c.id)}">Manage members</a><a class="btn btn-outline" href="library.html?ws=${c.id}">${ic('library', 18)} Library</a></div><span class="hint">You founded this club</span>`;
    if (role === 'member') {
      const main = c.session ? `<a class="btn btn-primary" href="paper.html?id=${c.session.paper}&amp;mode=plain">${ic('sparkles', 18)} Prepare for Thursday</a><a class="btn btn-outline" href="library.html?ws=${c.id}">${ic('library', 18)} Library</a>`
        : `<a class="btn btn-primary" href="library.html?ws=${c.id}">${ic('library', 18)} Open the library</a>`;
      return `<div class="actions">${main}<button class="btn btn-ghost" type="button" id="leave">Leave</button></div><span class="hint">${ic('check', 14)} You’re a member</span>`;
    }
    if (c.policy === 'Open') return `<button class="btn btn-primary" type="button" id="join">${ic('plus', 18)} Join club</button><span class="hint">Open club: you’re in as soon as you join.</span>`;
    if (c.policy === 'Invite only') {
      const k = known();
      return `<span class="badge badge-outline" style="min-height:40px;padding:0 14px">${ic('lock', 16)} Invite only</span><span class="hint">A member can invite you.${k ? ` ${esc(person(k.ids[0]).name)} is a member.` : ''}</span>`;
    }
    if (S.req[c.id]) return `<div class="actions"><span class="badge badge-accent" style="min-height:40px;padding:0 14px">${ic('check', 16)} Request sent</span><button class="btn btn-ghost" type="button" id="cancel-req">Cancel request</button></div><span class="hint">An admin reviews it. The answer comes to your notifications.</span>`;
    return `<button class="btn btn-primary" type="button" id="request">Request to join</button><span class="hint">Approval required. A short note helps.</span>`;
  }

  function renderHero() {
    const role = roleIn(c.id), s = stats(c), k = known();
    $('#club-hero').style.setProperty('--club', c.col);
    $('#club-hero').innerHTML = `<div class="cover" aria-hidden="true"></div>
      <div class="club-id">${mono(c, 88)}
        <div style="display:grid;gap:8px;min-width:0"><h1>${esc(c.name)}</h1>
          <div class="meta-line"><span>${ic('users', 16)} ${s.members} members</span><span>${ic('cal', 16)} ${esc(c.cad)}</span><span>${ic('pin', 16)} ${esc(c.place)}</span><span>${ic('lock', 16)} ${esc(c.policy)}</span></div>
          <div class="club-tags">${c.tags.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>
          ${k ? `<span class="known">${avstack(k.ids)}<span>${k.count === 1 ? `<b>${esc(person(k.ids[0]).name)}</b> is a member` : `<b>${k.count} people you know</b> are members${c.id === 'beirut-ai' ? ', including Dr. Rima Haddad' : ''}`}</span></span>` : ''}</div>
        <div class="join-box">${joinArea(role)}</div></div>`;
    const on = (id, fn) => { const b = $('#' + id); if (b) b.addEventListener('click', fn); };
    on('join', () => join(c.id));
    on('leave', () => leave(c.id));
    on('cancel-req', () => { delete S.req[c.id]; changed(); toast('Request cancelled'); });
    on('request', () => dialog({
      title: `Ask to join ${esc(c.name)}`, desc: 'The admins read your note before they decide. It’s optional.',
      body: `<div class="field"><label class="label" for="note">Note to the admins</label><textarea class="textarea" id="note" name="note" maxlength="280" placeholder="What you’d like to read with the club" autofocus></textarea><span class="hint">Up to 280 characters.</span></div>`,
      foot: '<button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">Send request</button>',
      onSubmit: fd => { S.req[c.id] = { note: String(fd.get('note') || ''), at: Date.now() }; changed(); toast(`Request sent to <b>${esc(c.name)}</b>`); log('requested to join', c.id); },
    }));
  }

  function renderAbout() {
    const f = person(c.founder);
    $('#about').innerHTML = `<div class="card-head"><h2>About</h2></div><p class="about">${esc(c.about)}</p>
      ${f ? `<p class="muted" style="margin-top:12px">Founded by ${f.id === D.me ? 'you' : `<a class="link" data-inline="1" href="${href.person(f.id)}">${esc(f.name)}</a>`}</p>` : ''}`;
  }

  function renderSession() {
    const el = $('#session');
    if (!c.session) { el.innerHTML = `<div class="card-head"><h2>Sessions</h2></div><p>${esc(c.cad)}, ${esc(c.place.toLowerCase())}. The next date isn’t set yet.</p>`; return; }
    const s = c.session, host = person(s.host), p = paper(s.paper);
    el.innerHTML = `<div class="card-head"><h2>Next session</h2></div>
      <p class="session-title" style="font:600 22px/1.3 var(--font-read);margin-bottom:12px">${esc(s.title)}</p>
      <ul class="detail-list"><li>${ic('cal', 18)} ${esc(s.when)}</li><li>${ic('pin', 18)} ${esc(s.where)}</li><li>${ic('user', 18)} Hosted by&nbsp;<a class="link" data-inline="1" href="${href.person(host.id)}">${esc(host.name)}</a></li></ul>
      <a class="row" href="${href.paper(p.id)}" style="margin-top:14px;border-top:1px solid var(--border)"><span class="paper-ic">${ic('file', 20)}</span><span class="row-main"><span class="row-meta">Focus paper</span><span class="row-title" style="font-family:var(--font-read)">${esc(p.title)}</span><span class="row-meta">${esc(p.short)}</span></span>${ic('chevR', 18, 'i-chev')}</a>`;
  }

  function renderLibrary(role) {
    const el = $('#club-library'), ps = papersIn(c.id);
    if (role === 'non') {
      el.innerHTML = `<div class="card-head"><h2>Library</h2></div><p class="privacy">${ic('lock', 16)}<span>The library is private to members. They read and search its papers together, with AI help that never leaves the club.</span></p>`;
      return;
    }
    const st = p => { const x = paperStatus(p); return x === 'ok' ? `<span class="status ok">${ic('check', 14)} Indexed</span>` : x === 'run' ? `<span class="status run">${ic('clock', 14)} Indexing ${p.done} / ${p.pages}</span>` : x === 'fail' ? `<span class="status bad">${ic('alert', 14)} Indexing failed</span>` : `<span class="status run">${ic('clock', 14)} Queued</span>`; };
    el.innerHTML = `<div class="card-head"><h2>Library</h2><a class="btn btn-ghost btn-sm" href="library.html?ws=${c.id}">Open ${ic('chevR', 16)}</a></div>
      ${ps.length ? `<ul class="rows">${ps.slice(0, 3).map(p => `<li><a class="row" href="paper.html?id=${p.id}&amp;ws=${c.id}"><span class="row-main"><span class="row-title" style="font-family:var(--font-read)">${esc(p.title)}</span><span class="row-meta">${esc(p.short)}</span>${st(p)}</span>${ic('chevR', 18, 'i-chev')}</a></li>`).join('')}</ul>${ps.length > 3 ? `<p class="muted small">and ${ps.length - 3} more</p>` : ''}`
        : `<p class="muted">No papers yet. Members can add one from the library.</p>`}`;
  }

  function renderMembers(role) {
    const s = stats(c), shown = c.roster.map(([id]) => id).filter(id => id !== D.me || role !== 'non');
    $('#club-members').innerHTML = `<div class="card-head"><h2>Members</h2><span class="muted small">${s.members}</span></div>
      ${role === 'non' ? `<p class="muted">Members see the full list.${known() ? ' People you know are shown above.' : ''}</p>` : `<span class="known">${avstack(shown.slice(0, 5))}<span class="muted small">${shown.slice(0, 2).map(id => esc(person(id).first)).join(', ')} and ${s.members - 2} others</span></span>
      <a class="btn btn-outline btn-block" style="margin-top:14px" href="${href.members(c.id)}">See all members</a>`}`;
  }

  function renderRating(role) {
    const s = stats(c), el = $('#rating');
    const head = `<div class="card-head"><h2>Rating</h2></div>
      <div class="score"><span class="score-n">${s.fair.toFixed(2)}</span><span class="score-s"><b>Fair score · ranked ${rankOf(c)} of ${D.clubs.length}</b><br>${s.R.toFixed(1)} average from ${plural(s.v, 'rating')}</span></div>
      <button class="btn btn-ghost btn-sm" type="button" id="why" style="margin:8px 0 14px -12px">${ic('info', 16)} Why this rank?</button>`;
    let body;
    if (role === 'non') body = `<div class="alert">${ic('lock', 20)}<div><p class="alert-t">Join to rate</p><p class="alert-d">Only members rate clubs, so every score comes from people who took part.</p></div></div>`;
    else if (role === 'founder') body = `<div class="alert">${ic('info', 20)}<div><p class="alert-t">You founded this club, so you can’t rate it: that keeps the ranking fair.</p><p class="alert-d">Members’ ratings shape its score.</p></div></div>`;
    else if (S.rated[c.id]) {
      const r = S.rated[c.id];
      body = `<div class="alert">${ic('check', 20)}<div><p class="alert-t">You gave it ${plural(r.stars, 'star')}</p><p class="alert-d">It counts toward the fair score. You can change it any time.</p><div class="actions"><button class="btn btn-outline btn-sm" type="button" id="rerate">Change your rating</button></div></div></div>`;
    } else {
      body = `<form id="rate-form"><p class="label" id="rate-l">Your rating</p>
        <div class="stars" role="radiogroup" aria-labelledby="rate-l">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${draft.stars === n}" aria-label="${plural(n, 'star')}" class="${n <= draft.stars ? 'on' : ''}" data-star="${n}"><svg class="i" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">${window.CS_ICONS.star}</svg></button>`).join('')}</div>
        ${draft.detail ? `<div style="display:grid;gap:10px;margin-top:10px">${['Paper choice', 'Discussion', 'Organisation'].map((t, i) => `<div class="field"><label class="label" for="sub${i}">${t}</label><select class="select" id="sub${i}" name="sub${i}"><option value="">Skip</option>${[5, 4, 3, 2, 1].map(v => `<option>${v}</option>`).join('')}</select></div>`).join('')}</div>`
          : `<button class="btn btn-ghost btn-sm" type="button" id="detail" style="margin:6px 0 0 -12px">${ic('plus', 16)} Add detail (optional)</button>`}
        <div class="actions" style="margin-top:12px"><button class="btn btn-primary" type="submit" ${draft.stars ? '' : 'disabled'}>Submit rating</button></div></form>`;
    }
    el.innerHTML = head + body;
    $('#why').addEventListener('click', () => whyRank(c));
    $$('[data-star]', el).forEach(b => b.addEventListener('click', () => { draft.stars = Number(b.dataset.star); renderRating(role); $(`[data-star="${draft.stars}"]`).focus(); }));
    const d = $('#detail'); if (d) d.addEventListener('click', () => { draft.detail = true; renderRating(role); });
    const rr = $('#rerate'); if (rr) rr.addEventListener('click', () => { draft.stars = S.rated[c.id].stars; delete S.rated[c.id]; changed(); });
    const f = $('#rate-form');
    if (f) f.addEventListener('submit', e => {
      e.preventDefault(); if (!draft.stars) return;
      S.rated[c.id] = { stars: draft.stars, subs: [0, 1, 2].map(i => { const x = $('#sub' + i); return x ? x.value : ''; }) };
      changed();
      toast(`Thanks. Your rating counts: the fair score is now <b>${stats(c).fair.toFixed(2)}</b>`);
      log('rated', c.id, draft.stars, '→', stats(c).fair.toFixed(2));
    });
  }

  function renderKnown() {
    const k = known(), el = $('#known');
    if (!k) { el.hidden = true; return; }
    el.hidden = false;
    const rest = k.count - k.ids.length;
    el.innerHTML = `<div class="card-head"><h2>People you know here</h2></div><ul class="rows mini-rows">${k.ids.map(id => { const p = person(id), r = (c.roster.find(([x]) => x === id) || [])[1]; return `<li><a class="row" href="${href.person(id)}">${av(p, 40)}<span class="row-main"><span class="row-title">${esc(p.name)}</span><span class="row-meta">${esc(r || 'Member')} · ${esc(p.inst)}</span></span></a></li>`; }).join('')}</ul>${rest > 0 ? `<p class="muted small" style="margin-top:8px">and ${plural(rest, 'other connection')}</p>` : ''}`;
  }

  function render() {
    const role = roleIn(c.id);
    renderHero(); renderAbout(); renderSession(); renderLibrary(role); renderMembers(role); renderRating(role); renderKnown();
  }
  render(); CS.on(render);
  log('club', c.id, 'as', roleIn(c.id));
})();
