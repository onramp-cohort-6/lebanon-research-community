/* Today: continue reading, the next session, what's new in this workspace, and what needs you. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, D, $, esc, ic, av, avstack, mono, person, club, paper, curWs, stats, quota, href, plural } = CS;

  const secName = id => (D.sections.find(s => s.id === id) || {}).h || '';
  const secLabel = id => id === 'abs' ? 'the abstract' : `§${id} ${secName(id)}`;
  const firstPassage = id => {
    const s = D.sections.find(x => x.id === id); if (!s) return '';
    const t = s.ps.find(p => !p.startsWith('F:')).replace(/<[^>]+>/g, '');
    return t.length > 150 ? t.slice(0, t.lastIndexOf(' ', 150)) + '…' : t;
  };
  const nextThursday = () => { const d = new Date(); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || 7)); return d; };

  function cont(ws) {
    if (ws.id === 'beirut-ai') {
      const pos = S.pos.attention || { pct: 38, sec: '3.2' }, p = paper('attention');
      return { p, pct: pos.pct, href: 'paper.html?id=attention#resume', btn: pos.sec === 'abs' ? 'Continue reading' : `Continue at §${pos.sec}`, at: secLabel(pos.sec), quote: firstPassage(pos.sec), left: Math.max(1, Math.round(p.minutes * (1 - pos.pct / 100))) };
    }
    if (ws.id === 'cedar-nlp') return { p: paper('arabert'), pct: 12, href: href.paper('arabert'), btn: 'Open the paper', quote: D.papers.find(x => x.id === 'arabert').abstract[0] };
    if (ws.id === 'aub-lab') return { p: paper('lab-draft'), pct: 10, href: href.paper('lab-draft'), btn: 'Open the draft', quote: paper('lab-draft').abstract[0] };
    return null;
  }

  function renderContinue(ws) {
    const c = cont(ws), el = $('#continue');
    if (!c) {
      el.innerHTML = `<div class="empty"><span class="empty-ic">${ic('book', 22)}</span><h3>Nothing open in ${esc(ws.name)} yet</h3><p>Papers you open here show up on Today, ready to pick up where you left off.</p><a class="btn btn-outline" href="library.html">${ic('library', 18)} Go to the library</a></div>`;
      return;
    }
    el.innerHTML = `<div class="card card-pad continue">
      <div style="display:grid;gap:12px;min-width:0">
        <h2 class="section-title" id="h-continue">Continue reading</h2>
        <p class="continue-title"><a href="${c.href}" data-inline="1">${esc(c.p.title)}</a></p>
        <p class="muted">${esc(c.p.short)}${c.at ? ` · you stopped at ${esc(c.at)}` : ''}</p>
        ${c.quote ? `<p class="excerpt">“${esc(c.quote)}”</p>` : ''}
        <div class="prog-row"><span class="progress" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.pct}"><i style="width:${c.pct}%"></i></span><span>${c.pct}% read${c.left ? ` · about ${c.left} min left` : ''}</span></div>
        <div class="actions" style="margin-top:4px"><a class="btn btn-primary" href="${c.href}">${ic('book', 18)} ${esc(c.btn)}</a></div>
      </div>
      <div class="thumb" aria-hidden="true"><b>${esc(c.p.title)}</b>${Array.from({ length: 11 }, (_, i) => `<i${i === 5 || i === 6 ? ' class="thumb-hl"' : ''}></i>`).join('')}</div>
    </div>`;
  }

  function renderSession(ws) {
    const el = $('#next-session');
    const c = club(ws.id);
    if (!c) { el.hidden = true; return; }
    el.hidden = false;
    if (c.session) {
      const s = c.session, d = nextThursday(), host = person(s.host);
      const reading = (S.pos.attention || {}).pct > 0;
      el.innerHTML = `<div class="card card-pad session">
        <h2 class="section-title" id="h-next">Next session</h2>
        <div class="session-when"><span class="datebox" aria-hidden="true"><span>${d.toLocaleDateString('en-GB', { month: 'short' })}</span><b>${d.getDate()}</b></span>
          <div><p class="session-title">${esc(s.title)}</p><p class="muted">${esc(s.when)} · ${esc(s.where)}</p></div></div>
        <p>Hosted by <a class="link" data-inline="1" href="${href.person(host.id)}">${esc(host.name)}</a>. Focus paper: <a class="link" data-inline="1" href="${href.paper(s.paper)}"><i>${esc(paper(s.paper).title)}</i></a>${reading ? ', the one you’re reading' : ''}.</p>
        <div class="actions"><a class="btn btn-ai" href="paper.html?id=${s.paper}&amp;mode=plain">${ic('sparkles', 18)} Prepare in 5 minutes</a><a class="btn btn-ghost" href="${href.club(c.id)}">Club page ${ic('chevR', 16)}</a></div>
      </div>`;
    } else {
      const founder = CS.roleIn(c.id) === 'founder';
      el.innerHTML = `<div class="card card-pad session"><h2 class="section-title" id="h-next">Sessions</h2><p>${esc(c.cad)}, ${esc(c.place.toLowerCase())}. The next date isn’t set yet.</p>
        <div class="actions">${founder ? `<a class="btn btn-outline" href="${href.members(c.id)}">Manage members</a>` : ''}<a class="btn btn-ghost" href="${href.club(c.id)}">Club page ${ic('chevR', 16)}</a></div></div>`;
    }
  }

  function feedItems(ws) {
    const row = (lead, html, when, h) => `<li><a class="row" href="${h}">${lead}<span class="row-main"><span>${html}</span><span class="row-meta">${esc(when)}</span></span>${ic('chevR', 18, 'i-chev')}</a></li>`;
    const icon = n => `<span class="feed-ic">${ic(n, 18)}</span>`;
    if (ws.id === 'beirut-ai') {
      return [
        row(av(person('rima-haddad'), 40), '<b>Dr. Rima Haddad</b> set Thursday’s focus paper: <i>Attention Is All You Need</i>', 'Yesterday', href.club('beirut-ai')),
        row(icon('check'), '<b>AraBERT</b> and <b>BERT</b> are indexed. Search covers their full text.', 'Yesterday', 'library.html'),
        row(icon('clock'), '<b>Language Models are Few-Shot Learners</b> is being indexed: 38 of 112 pages', 'Today', 'library.html'),
        S.retry.lora ? row(icon('retry'), '<b>LoRA</b> is queued for indexing again, with text recognition', 'Today', 'library.html')
          : row(icon('alert'), '<b>LoRA</b> couldn’t be indexed: pages 7–9 are scanned images', 'Today', 'library.html'),
      ];
    }
    if (ws.id === 'cedar-nlp') {
      const out = [];
      if (S.requests.length) out.push(row(avstack(S.requests), `<b>${S.requests.map(id => esc(person(id).name)).join('</b> and <b>')}</b> asked to join`, 'Needs an answer', href.members('cedar-nlp')));
      S.approved.forEach(id => out.push(row(av(person(id), 40), `<b>${esc(person(id).name)}</b> joined the circle`, 'Today', href.members('cedar-nlp'))));
      out.push(row(icon('check'), '<b>AraBERT</b> is in the circle’s library and indexed', 'This week', 'library.html'));
      return out;
    }
    return [];
  }

  function renderFeed(ws) {
    const items = feedItems(ws), el = $('#feed');
    el.innerHTML = `<div class="card-head"><h2 id="h-feed">Latest in ${esc(ws.kind === 'Personal' ? 'your workspace' : ws.name)}</h2></div>
      ${items.length ? `<ul class="rows">${items.join('')}</ul>` : `<p class="muted">Nothing new here this week.</p>`}
      <p class="end-note">${ic('check', 16)} You’re all caught up</p>`;
  }

  function renderRail() {
    const needs = $('#needs-you');
    if (S.requests.length) {
      needs.hidden = false;
      needs.innerHTML = `<div class="card-head"><h2>Needs you</h2></div>
        <div class="row" style="padding-top:0">${avstack(S.requests)}<span class="row-main"><span>${plural(S.requests.length, 'person', 'people')} asked to join <b>Cedar NLP Circle</b></span></span></div>
        <a class="btn btn-outline btn-block" href="${href.members('cedar-nlp')}">Review requests</a>`;
    } else needs.hidden = true;

    const left = quota.left();
    $('#quota-card').innerHTML = `<div class="card-head"><h2>Read with AI</h2>${ic('sparkles', 18)}</div>
      <p class="quota-n">${left} <small>of ${D.quotaMax} questions left this hour</small></p>
      <span class="progress" style="margin:12px 0" role="progressbar" aria-label="AI questions left" aria-valuemin="0" aria-valuemax="${D.quotaMax}" aria-valuenow="${left}"><i style="width:${left / D.quotaMax * 100}%"></i></span>
      <p class="muted small">Resets at ${quota.resetAt()}. Opening a saved answer never uses a question.</p>`;

    const mine = D.clubs.filter(c => S.member[c.id]);
    $('#your-clubs').innerHTML = `<div class="card-head"><h2>Your clubs</h2><a class="btn btn-ghost btn-sm" href="clubs.html">All clubs</a></div>
      ${mine.length ? `<ul class="rows mini-rows">${mine.map(c => `<li><a class="row" href="${href.club(c.id)}">${mono(c, 40)}<span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-meta">${S.member[c.id] === 'founder' ? 'You founded it' : 'Member'} · fair score ${stats(c).fair.toFixed(2)}</span></span></a></li>`).join('')}</ul>` : '<p class="muted">You’re not in a club yet.</p>'}`;
  }

  function render() {
    const ws = curWs(), h = new Date().getHours();
    $('#greet').textContent = `${h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening'}, ${person(D.me).first}`;
    $('#today-date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    renderContinue(ws); renderSession(ws); renderFeed(ws); renderRail();
  }
  render();
  CS.on(render);
})();
