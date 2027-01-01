// 班級回憶 Class Memories：每天一張全班照片，切成 48 片，大家合力打開。照片只在記憶體，不存進瀏覽器或離線快取
const Memory = (() => {
  const $ = i => document.getElementById(i), { rpc, el } = Community, SVG = 'http://www.w3.org/2000/svg', N = 48;
  let h, D = null, src = '', pick = null, Q = null, timer = 0, count = 0, queue = [], busy = false, seen = null, fresh = false;
  const dlg = () => $('mem'), who = n => n || 'A hidden player', wide = () => D.w >= D.h, H = () => Math.round(960 * Math.min(1.5, Math.max(.5, D.h / D.w)));
  const btn = (t, f, c = '') => el('button', { type: 'button', textContent: t, className: c, onclick: f });
  /* 入口：開始頁和 My path 的欄位，顯示今天的進度 */
  function entry() {
    const on = !!D && !D.empty && (!D.locked || D.ready), t = !on ? '' : D.locked ? 'A new class photo every day. Members only.' : D.open.length >= N ? 'Today’s photo is complete!' : `${D.open.length} of ${N} pieces open today`;
    for (const b of document.querySelectorAll('.mem-in')) { b.hidden = !on; b.querySelector('small').textContent = t; const i = b.querySelector('i.mb i'); i.style.width = (D?.open?.length || 0) / N * 100 + '%'; i.parentElement.hidden = !on || D.locked }
  }
  async function load() { const d = await rpc('class_memory'); take(d); return d }
  function take(d) {
    if (d.id !== D?.id || d.day !== D?.day) { src = ''; seen = null; pick = Q = null }
    D = d; D.at = Date.now(); entry(); if (dlg().open) draw();
  }
  function card(head, text, ...b) { $('mem-b').replaceChildren(el('div', { className: 'mem-c' }, el('h3', { textContent: head }), el('p', { textContent: text }), ...b)); }
  function draw() {
    const b = $('mem-b');
    if (D.locked) return locked();
    if (D.empty) return card('No photo yet', 'The first class photo will be here soon.');
    if (!b.querySelector('#mem-v') || b.dataset.id !== D.id) build();
    const open = new Map(D.open), old = seen; seen = new Set(open.keys());
    for (const g of b.querySelectorAll('.p')) {
      const i = +g.dataset.i; if (!open.has(i) || g.classList.contains('off')) continue;
      g.classList.add('off'); g.setAttribute('tabindex', '-1'); if (old) { Effects.piece(g.querySelector('.fc')); setTimeout(() => g.remove(), 820) } else g.remove();
      if (pick === i && !(Q && Q.done != null)) { pick = null; const f = free(); if (Q && f.length) choose(f[Math.random() * f.length | 0], true) }
    }
    const n = D.open.length, full = n >= N, last = D.open.at(-1);
    $('mem-t').textContent = D.title || 'Today’s class photo'; $('mem-n').innerHTML = `<b>${n}</b> / ${N} pieces open`; $('mem-bar').style.width = n / N * 100 + '%';
    $('mem-l').textContent = full ? 'Class 227 opened the whole photo together!' : last ? `${who(last[1])} opened the last piece.` : 'Nobody has opened a piece yet. Be the first!';
    const list = (id, a, none) => $(id).replaceChildren(...a.length ? a.map((x, i) => { const l = el('li', { className: x.me ? 'me' : '' }, el('i', { textContent: '🥇🥈🥉'.match(/./gu)[i] || i + 1 }), el('b', { textContent: who(x.name) + (x.me ? ' (you)' : '') }), el('span', { textContent: x.n + (x.n === 1 ? ' piece' : ' pieces') })); return l }) : [el('li', { className: 'none', textContent: none })]);
    list('mem-d', D.top, 'Nobody yet today.'); list('mem-a', D.all, 'Nobody yet.'); $('mem-me').textContent = D.mine[1] ? `You opened ${D.mine[0]} today and ${D.mine[1]} in total.` : '';
    if (full && (old && old.size < N || !old)) { if (old) Effects.done(); pick = null; if (!(Q && Q.done != null)) Q = null }
    ask();
  }
  /* 還不能看：沒登入就先登入；以前的帳號核對一次座號和名字 */
  function locked() {
    if ($('mem-k')) return; const a = el('div', { id: 'mem-k' }); card('Only for Class 227', D.account ? 'Tell us your real Chinese name and seat number once, and you can see the class photos. Your player name stays the same.' : 'Sign in or create an account to see the class photos.', a);
    if (!D.account) return Community.authBox(a, () => { try { sessionStorage.setItem('word-puzzle-mem', '1') } catch {} location.reload() });
    const n = el('input', { maxLength: 20, autocomplete: 'off', spellcheck: false }), l = el('label', {}, el('span', { textContent: 'Name' }), n), err = el('p', { className: 'err' }), go = el('button', { type: 'submit', className: 'main', textContent: 'Check my name' }), f = el('form', { noValidate: true, className: 'auth' }, l, err, go); err.setAttribute('role', 'alert'); a.append(f);
    Community.ghost(n); const S = Community.seatField(l, n, () => false); l.after(S.box); S.box.hidden = false;
    f.onsubmit = async e => {
      e.preventDefault(); if (go.disabled) return; err.textContent = ''; if (!n.value.trim() || !/^\d{1,2}$/.test(S.seat.value.trim())) { err.textContent = 'Please type your name and seat number.'; return } go.disabled = true;
      try { const r = await rpc('class_verify', { p_seat: +S.seat.value, p_name: n.value }); if (r.ok && !r.used) { D = null; await load(); return } err.textContent = Community.WHY[r.wait ? 'SLOW' : r.used ? 'SEAT_USED' : 'NOT_MATCH'] } catch { err.textContent = 'We cannot reach the server. Please try again later.' } go.disabled = false;
    };
  }
  const free = () => { const s = new Set(D.open.map(x => x[0])); return [...Array(N).keys()].filter(i => !s.has(i)) };
  function build() {
    const b = $('mem-b'), [C, R] = wide() ? [8, 6] : [6, 8], hh = H(), t = new Date(D.day + 'T00:00').getDate() % 6; b.dataset.id = D.id;
    b.innerHTML = `<div class="mem-g"><div><div class="mem-f"><svg id="mem-v" viewBox="0 0 960 ${hh}" role="group" aria-label="Class photo"><g id="mem-pic"></g><g id="mem-p">${Tiles.defs('tm', t, hh)}${h.shapes(C, R, hh).map((p, i) => `<g class="p" data-i="${i}" role="button" tabindex="0" aria-label="Piece ${i + 1}">${Tiles.face(p, t)}</g>`).join('')}</g></svg></div><p class="mem-bar" aria-hidden="true"><i id="mem-bar"></i></p><p id="mem-n"></p><p id="mem-l" role="status"></p></div><div id="mem-q"></div></div><div class="mem-r"><section><h3>Top today</h3><ol id="mem-d"></ol></section><section><h3>Top of all time</h3><ol id="mem-a"></ol></section></div><p id="mem-me"></p>`;
    const P = $('mem-p'), tap = e => { const g = e.target.closest('.p'); if (g && !g.classList.contains('off')) choose(+g.dataset.i) };
    P.onclick = tap; P.onkeydown = e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); tap(e) } }; photo();
  }
  async function photo() {
    const id = D.id; if (!src) { try { const x = await rpc('class_photo', { p_id: id }); if (D.id !== id) return; if (!x) return load(); src = 'data:image/jpeg;base64,' + x } catch { return setTimeout(() => dlg().open && D.id === id && photo(), 4000) } }
    const g = $('mem-pic'); if (!g) return; const i = document.createElementNS(SVG, 'image'); for (const [k, v] of Object.entries({ width: 960, height: H(), preserveAspectRatio: 'xMidYMid slice', href: src })) i.setAttribute(k, v); g.replaceChildren(i);
  }
  /* 題目：目前級數的字，先出還沒學會的 */
  function choose(i, keep) {
    if (busy || Q && Q.done != null) return; pick = i; for (const g of document.querySelectorAll('#mem-p .p')) Tiles.light(g, +g.dataset.i === i); const g = document.querySelector(`#mem-p .p[data-i="${i}"]`); g?.parentNode.append(g);
    if (!D.account || keep && Q) return ask(); if (!Q) { if (!queue.length) queue = h.queue(); const w = queue.shift(), q = h.word(w); Q = { w, o: h.mix([q.a, ...q.d]), done: null } }
    ask(); if (matchMedia('(max-width:799px)').matches) $('mem-q').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function ask() {
    const b = $('mem-q'); if (!b) return; const full = D.open.length >= N;
    if (Q && pick == null && Q.done == null && full) Q = null;
    if (!Q || pick == null && Q.done == null) {
      if (full) return b.replaceChildren(el('div', { className: 'mem-c' }, el('h3', { textContent: 'Memory complete!' }), el('p', { id: 'mem-w', textContent: wait() })));
      if (!D.account) { if (b.querySelector('.mem-s')) return; const a = el('div', { className: 'mem-s' }); b.replaceChildren(el('div', { className: 'mem-c' }, el('h3', { textContent: 'Help your class' }), el('p', { textContent: 'Sign in to open pieces, so your name can be in the top list.' }), a)); return Community.authBox(a, () => location.reload()) }
      return b.replaceChildren(el('div', { className: 'mem-c' }, el('h3', { textContent: 'Choose a piece' }), el('p', { textContent: 'One right answer opens one piece for the whole class.' }), btn('Pick one for me', () => { const f = free(); choose(f[Math.random() * f.length | 0]) }, 'main')));
    }
    const q = h.word(Q.w), key = Q.w + '|' + Q.done + '|' + busy; if (b.dataset.k === key && b.querySelector('.mem-o')) return; b.dataset.k = key;
    const [x, y] = q.s.split(/\[.+\]/), ok = Q.done != null && Q.o[Q.done] === q.a, s = el('p', { className: 'mem-e' }, x, el('u', { textContent: Q.done == null ? '\u00a0' : q.a }), y);
    const o = el('div', { className: 'mem-o' }, ...Q.o.map((t, k) => { const e = btn('', () => answer(k)); e.append(el('i', { textContent: 'ABCD'[k] }), el('span', { textContent: t })); if (Q.done != null) { e.disabled = true; e.className = t === q.a ? 'good' : k === Q.done ? 'bad' : '' } return e }));
    b.replaceChildren(el('div', { className: 'mem-c' }, el('h3', { textContent: 'Complete the sentence' }), s, o, el('p', { id: 'mem-m', className: 'mem-m', role: 'status', textContent: Q.note || '' }), ...Q.done == null ? [] : [el('p', { className: 'mem-z', lang: 'zh-Hant', textContent: `${q.w}  ${q.m}` }), btn(D.open.length >= N && ok ? 'See the photo' : 'Next piece', next, 'main')]));
    b.querySelector('.main')?.focus({ preventScroll: true }); if (busy) b.querySelector('.main') && (b.querySelector('.main').disabled = true);
  }
  function next() { Q = null; const f = free(); pick = null; for (const g of document.querySelectorAll('#mem-p .p')) Tiles.light(g, false); if (f.length) choose(f[Math.random() * f.length | 0]); else { ask(); $('mem-v').scrollIntoView({ block: 'center', behavior: 'smooth' }) } }
  async function answer(k) {
    if (busy || !Q || Q.done != null) return; const q = h.word(Q.w), ok = Q.o[k] === q.a, id = D.id, p = pick; Q.done = k; h.study(Q.w, ok);
    if (!ok) { Q.note = 'Not this time. This piece stays closed.'; return ask() }
    busy = true; Q.note = 'Right! Opening the piece…'; ask(); const me = Q;
    for (let n = 0; ; n++) {
      try {
        const r = await rpc('class_open', { p_id: id, p_piece: p }); busy = false; me.note = r.got == null ? (r.id === id ? 'Right! The photo was already complete.' : 'Right! A new day has started, so here is a new photo.') : r.got === p ? 'Right! You opened this piece.' : 'Right! Somebody opened that piece first, so you opened the one next to it.';
        if (r.id !== id) Q = null; take(r); return
      } catch (e) {
        if (n < 3 && !/SIGN_IN|CLASS/.test(e.message)) { await new Promise(f => setTimeout(f, 1600)); continue }
        busy = false; me.note = /SIGN_IN/.test(e.message) ? 'Please sign in again. This piece was not saved.' : /CLASS/.test(e.message) ? 'Please check your name again. This piece was not saved.' : 'We cannot reach the server, so this piece was not saved. Please try again.'; return ask()
      }
    }
  }
  const wait = () => { const m = Math.max(0, Math.ceil(((D.at || 0) + D.next * 1000 - Date.now()) / 60000)), a = m / 60 | 0; return `The next class photo opens in ${a ? a + ' h ' : ''}${m % 60} min.` };
  async function poll() { clearTimeout(timer); if (!dlg().open) return; if (!busy && !document.hidden) try { await load() } catch {} timer = setTimeout(poll, 6000) }
  async function open() {
    const d = dlg(); if (!d.open) d.showModal(); d.scrollTop = 0;
    if (!D) card('One moment…', ''); else draw(); try { await load(); draw() } catch { if (!D) card('Something went wrong', 'We cannot reach the server. Please try again later.') } timer = setTimeout(poll, 6000);
  }
  function init(x) {
    h = x; if (!Community.on) return; for (const b of document.querySelectorAll('.mem-in')) b.onclick = open; const d = dlg(); d.querySelector('.x').onclick = () => d.close(); d.onclose = () => clearTimeout(timer);
    load().then(() => { try { if (sessionStorage.getItem('word-puzzle-mem')) { sessionStorage.removeItem('word-puzzle-mem'); open() } } catch {} }).catch(() => {});
  }
  return { init, open, refresh: () => load().catch(() => {}) };
})();
