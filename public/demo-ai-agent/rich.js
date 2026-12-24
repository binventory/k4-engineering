/* Fair-Agent – rich answers: safe Markdown -> HTML, exhibitor cards, welcome hero (Fairway design).
   The model never sends HTML: every text is escaped first, then a small fixed set of tags is added. */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STAND = /(^|[^0-9A-Za-z])([0-9]\s?[-‐‑–]\s?[A-Z]\d{1,3})\b/g;
  const FW = () => window.FW;
  const I = (n) => (FW() ? FW().I(n) : '');
  const tt = (k, fb) => (FW() && FW().t(k)) || fb || '';

  function inline(s) {
    let h = esc(s);
    h = h.replace(/\[([^\]]{1,120})\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    h = h.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, (m, p, u) => p + '<a href="' + u + '" target="_blank" rel="noopener">' + u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') + '</a>');
    h = h.replace(/`([^`]{1,80})`/g, '<code>$1</code>');
    h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/__(.+?)__/g, '<strong>$1</strong>');
    h = h.replace(/(^|[\s(])\*([^*\s][^*]{0,80}?)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
    h = h.replace(STAND, (m, p, st) => p + '<span class="std">' + st.replace(/\s/g, '') + '</span>');
    return h;
  }

  function md(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    let out = '', list = null, para = [];
    const flushP = () => { if (para.length) { out += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; } };
    const flushL = () => { if (list) { out += '</' + list + '>'; list = null; } };
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) { flushP(); flushL(); continue; }
      let m;
      if ((m = l.match(/^#{1,4}\s+(.*)$/))) { flushP(); flushL(); out += '<h3 aria-level="2">' + inline(m[1].replace(/[*_]{2}/g, '')) + '</h3>'; continue; }
      if ((m = l.match(/^[-*•–]\s+(.*)$/))) { flushP(); if (list !== 'ul') { flushL(); out += '<ul>'; list = 'ul'; } out += '<li>' + inline(m[1]) + '</li>'; continue; }
      if ((m = l.match(/^\d{1,2}[.)]\s+(.*)$/))) { flushP(); if (list !== 'ol') { flushL(); out += '<ol>'; list = 'ol'; } out += '<li>' + inline(m[1]) + '</li>'; continue; }
      if (/^(💡|ℹ️|👉)/.test(l)) { flushP(); flushL(); out += '<div class="tip">' + inline(l.replace(/^(💡|ℹ️|👉)\s*/, '')) + '</div>'; continue; }
      if (/^-{3,}$/.test(l)) { flushP(); flushL(); continue; }
      flushL(); para.push(l);
    }
    flushP(); flushL();
    return '<div class="rx">' + out + '</div>';
  }

  const initials = (n) => (String(n || '?').replace(/\b(GmbH|AG|KG|Co\.?|SE|Ltd|Inc|S\.?A\.?|S\.?r\.?l\.?|& )\b/gi, ' ').trim().split(/[\s\-–&]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();

  // cards: [{name, stand, sector, country, website, desc, sponsored}] – one full-width card per exhibitor, first 3 open
  function cards(d, list, C) {
    if (!Array.isArray(list) || !list.length) return;
    const meta = C.meta() || {}, halls = (meta.layout && meta.layout.halls) || [];
    const L = C.L, T = C.T;
    const sec = (s) => { const p = String(s || '').split('/').map((x) => x.trim()); return L === 'de' ? p[0] : (p[1] || p[0]); };
    const have = new Set(((window.NB && NB.saved) ? NB.saved() : []).map((c) => String(c.name || '').toLowerCase()));
    const box = document.createElement('div'); box.className = 'cards';
    list.forEach((e, i) => {
      const hid = C.hallsIn(e.stand)[0], hall = halls.find((h) => h.id === hid), u = C.safeUrl(e.website);
      const st = String(e.stand || '').replace(/\s/g, ''), short = hid ? st.replace(new RegExp('^' + hid + '[-‐‑–]'), '') : st;
      const on = have.has(String(e.name || '').toLowerCase());
      const c = document.createElement('article'); c.className = 'xc' + (i >= 3 ? ' xmore' : ''); c.style.animationDelay = (Math.min(i, 3) * 70) + 'ms';
      if (hall && /^#[0-9a-f]{3,8}$/i.test(hall.color || '')) c.style.setProperty('--hc', hall.color);
      const sub = [sec(e.sector), e.country].filter(Boolean).map(esc).join(' · ');
      c.innerHTML = '<div class="xh"><span class="mono" aria-hidden="true">' + esc(initials(e.name)) + '</span><div class="xt"><h3 aria-level="2">' + esc(e.name) + '</h3>' +
        (sub || e.sponsored ? '<p>' + (e.sponsored ? '<span class="adv">' + esc(T.ad) + '</span>' : '') + sub + '</p>' : '') + '</div>' +
        '<span class="xhb">' + (u ? '<a class="ib xw" href="' + esc(u) + '" target="_blank" rel="noopener" aria-label="' + esc(T.more) + '" title="' + esc(T.more) + '">' + I('ext') + '</a>' : '') +
        (window.NB ? '<button type="button" class="ib sv' + (on ? ' on' : '') + '" data-a="save" aria-pressed="' + on + '" aria-label="' + esc(on ? tt('saved', '✓') : tt('save', '☆')) + '"' + (on ? ' disabled' : '') + '>' + I(on ? 'bookmarked' : 'bookmark') + '</button>' : '') + '</span></div>' +
        (e.desc ? '<p class="xd">' + esc(e.desc) + '</p>' : '') +
        '<div class="xf">' + (st ? '<span class="hb">' + (hall ? '<b>' + esc(hall.name || hid) + '</b>' : '') + '<span>' + esc(T.stand + ' ' + (hall ? short : st)) + '</span></span>' : '<span></span>') +
        '<span class="xbtns">' + (hid ? '<button type="button" class="soft" data-a="map">' + I('pin') + '<span>' + esc(tt('showMap', T.map)) + '</span></button>' : '') + '</span></div>';
      const mb = c.querySelector('[data-a=map]'); if (mb) mb.onclick = () => C.showMap([hid]);
      const sb = c.querySelector('[data-a=save]');
      if (sb) sb.onclick = () => { NB.addCompany({ name: e.name, stand: e.stand, website: e.website, sector: e.sector, country: e.country }); sb.innerHTML = I('bookmarked'); sb.classList.add('on'); sb.disabled = true; sb.setAttribute('aria-pressed', 'true'); sb.setAttribute('aria-label', tt('saved', '✓')); };
      box.appendChild(c);
    });
    if (list.length > 3) {
      const more = document.createElement('button'); more.type = 'button'; more.className = 'xall';
      more.innerHTML = '<span>' + esc(tt('more', '+{n}').replace('{n}', list.length - 3)) + '</span>' + I('chev');
      more.onclick = () => { box.classList.add('open'); more.remove(); };
      box.appendChild(more);
    }
    d.appendChild(box);
    // the cards already offer "save" per company: keep only "save answer" and the programme buttons in the action row, below the cards
    const acts = d.querySelector('.acts');
    if (acts) { acts.querySelectorAll('.act.co').forEach((b) => b.remove()); d.appendChild(acts); }
  }

  // welcome block: fair, dates, venue, then the assistant's promise
  function hero(box, m, L, welcome) {
    const halls = ((m.layout && m.layout.halls) || []).length, n = (m.program && m.program.events || []).length;
    const facts = [m.venue, m.count ? m.count + '\u00a0' + tt('ex', 'exhibitors') : '', halls ? halls + '\u00a0' + tt('halls', 'halls') : '', n ? n + '\u00a0' + tt('sessions', 'talks') : ''].filter(Boolean);
    box.className = 'hero';
    box.innerHTML = '<p class="eyebrow"><span class="demo">' + esc(tt('demo', 'Demo')) + '</span>' + (m.dates ? '<bdi>' + esc(m.dates) + '</bdi>' : '') + '</p>' +
      '<h1 class="fair">' + esc(m.name || '') + '</h1>' + (facts.length ? '<p class="meta">' + facts.map((x) => '<bdi>' + esc(x) + '</bdi>').join(' · ') + '</p>' : '') +
      '<div class="hp"><hr><p class="kick">' + esc(tt('kick', 'Your fair assistant')) + '</p><h2 class="promise">' + esc(tt('promise', 'What are you looking for today?')) + '</h2>' +
      (welcome ? '<p class="wel">' + esc(welcome) + '</p>' : '') + '</div>';
    box.hidden = false;
  }

  window.RICH = { md, cards, hero, esc };
})();
