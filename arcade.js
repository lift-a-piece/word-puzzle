// Lex's Arcade：花金幣玩的小遊戲，和英文無關。疊課本（canvas）和趕鬼（按鈕）。
// 開始時付 10 枚，獎金只看表現、沒有運氣。S.ar = {d 日期, books, ghosts}：今天各領過幾次獎金（一天最多 3 次）
const Arcade = (() => {
  const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  const COIN = '<i class="coin" aria-hidden="true"></i>', COST = 10, DAY = 3, n$ = n => n + (n === 1 ? ' coin' : ' coins');
  const G = {
    books: { name: 'Book Tower', how: 'Tap to drop each book. The part that hangs over the edge is cut off. Miss the tower and the game is over!', unit: ['book', 'books'], tier: [[20, 15], [12, 10], [6, 5]] },
    ghosts: { name: 'Ghost Patrol', how: 'You have 30 seconds. Tap the ghosts in the windows. The ghost king gives 3 points, but do not tap Lex, or you lose 3!', unit: ['point', 'points'], tier: [[35, 15], [25, 10], [15, 5]] },
  };
  let h = {}, k = '', run = null, no = 0;
  const used = g => { const a = h.state()?.ar; return a?.d === h.today() ? a[g] || 0 : 0 }, left = g => DAY - used(g), prize = (g, n) => (G[g].tier.find(x => n >= x[0]) || [0, 0])[1], unit = (g, n) => G[g].unit[+(n !== 1)];

  /* 書包裡的遊戲頁 */
  function fill() {
    const c = h.coins();
    $('ar-l').replaceChildren(...Object.entries(G).map(([g, x]) => {
      const e = el('section', 'bx ar-c'), d = el('div'), b = el('button', 'main'); const pic = el('div', 'ar-p ' + g); pic.setAttribute('aria-hidden', 'true'); pic.innerHTML = g === 'books' ? '<i></i><i></i><i></i><i></i>' : '<img src="world/ghost2.webp" alt="" loading="lazy">';
      const ul = el('ul'); for (const [n, p] of [...x.tier].reverse()) { const li = el('li'); li.innerHTML = `<span>${n}+ ${x.unit[1]}</span><b>${COIN}${p}</b>`; ul.append(li) }
      b.type = 'button'; b.dataset.g = g; b.innerHTML = `Play for ${COIN}${COST}`; b.disabled = c < COST; b.onclick = () => start(g);
      const t = el('p', 'ar-n', c < COST ? `You need ${n$(COST - c)} more. Play a map to earn them.` : left(g) ? `You can win coins ${left(g) === 1 ? 'one more time' : left(g) + ' more times'} today.` : 'No more prizes today, but you can still play for the best score.');
      d.append(el('h3', '', x.name), el('p', '', x.how), ul, b, t); e.append(pic, d); return e;
    }));
  }

  /* 開始、結束 */
  function start(g) {
    if (!h.state() || h.coins() < COST) return; h.spend(COST); h.save(); k = g; $('bagd').close();
    const d = $('arc'); d.dataset.g = g; $('ar-h').textContent = G[g].name; $('ar-e').hidden = true; $('ar-s').hidden = false; score(0); $('ar-m').textContent = ''; if (!d.open) d.showModal(); run?.stop(); run = (g === 'books' ? books : ghosts)(finish); $('ar-s').querySelector('canvas,button')?.focus({ preventScroll: true });
  }
  const score = n => { $('ar-n').textContent = `${n} ${unit(k, n)}` };
  function finish(n) {
    run?.stop(); run = null; const s = h.state(), me = ++no, g = k, p = s && left(g) > 0 ? prize(g, n) : 0;
    if (p) { const a = s.ar?.d === h.today() ? s.ar : { d: h.today() }; a[g] = (a[g] || 0) + 1; s.ar = a; h.earn(p); h.save() }
    $('ar-s').hidden = true; $('ar-e').hidden = false; $('ar-r').textContent = `${n} ${unit(g, n)}`;
    const next = [...G[g].tier].reverse().find(x => x[0] > n); $('ar-w').innerHTML = p ? `You win ${COIN}${p}` : ''; $('ar-q').textContent = !p && prize(g, n) ? 'You have won all your prizes for today. This one is for the record!' : next ? `Get ${next[0]} ${G[g].unit[1]} to win ${n$(next[1])}.` : 'That is the top prize. Amazing!';
    const b = $('ar-go'); b.innerHTML = `Play again for ${COIN}${COST}`; b.disabled = h.coins() < COST; b.onclick = () => start(g); (b.disabled ? $('ar-no') : b).focus({ preventScroll: true });
    const t = $('ar-t'); t.replaceChildren(); $('ar-b').textContent = ''; if (!h.signed()) { $('ar-b').textContent = 'Sign in to join the class top three.'; return }
    h.rpc('arcade_score', { p_game: g, p_n: n }).then(r => { if (me !== no || $('ar-e').hidden) return; $('ar-b').textContent = r.top.length ? 'Best this week' : ''; const l = r.top.map(x => { const li = el('li', x.me ? 'me' : ''), a = el('span', '', x.name || (x.me ? 'You (name hidden)' : 'Anonymous')); li.append(a, el('b', '', x.n)); return [x.name, a, li] }); t.replaceChildren(...l.map(x => x[2])); h.tag(l.map(x => [x[0], x[1]])) }).catch(() => {});
  }

  /* 疊課本 */
  function books(end) {
    const W = 360, H = 470, B = 26, c = el('canvas'), x = c.getContext('2d'); c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', 'Drop the book'); $('ar-s').replaceChildren(c);
    const dpr = Math.min(3, devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr; x.scale(dpr, dpr);
    const COL = ['#a92d43', '#1f6b57', '#27508f', '#c8862a', '#6a3d86', '#2f7f8c'];
    let st = [{ x: 80, w: 200, c: 1 }], cur = null, cut = [], cam = 0, over = 0, last = 0, raf = 0, hit = 0, msg = 0, tap = false;
    const n = () => st.length - 1, next = () => { const t = st.at(-1), d = n() % 2 ? -1 : 1; cur = { w: t.w, x: d > 0 ? -t.w * .4 : W - t.w * .6, d, v: Math.min(330, 130 + n() * 9), c: st.length % 6 } };
    const book = (a, y) => { const w = a.w, g = COL[a.c]; x.fillStyle = g; x.beginPath(); x.roundRect(a.x, y, w, B, 4); x.fill(); if (w > 14) { x.fillStyle = '#fbf1da'; x.fillRect(a.x + 5, y + 5, w - 5, B - 10); x.fillStyle = '#d9c69c'; for (let i = 0; i < 3; i++) x.fillRect(a.x + 5, y + 8 + i * 4, w - 5, 1); x.fillStyle = g; x.fillRect(a.x, y, 12, B); x.fillStyle = '#ffdf8f'; x.fillRect(a.x + 3, y + 5, 6, 2); x.fillRect(a.x + 3, y + B - 7, 6, 2) } x.strokeStyle = '#2a1a12'; x.lineWidth = 1.5; x.beginPath(); x.roundRect(a.x, y, w, B, 4); x.stroke() };
    const Y = i => H - 56 - i * B + cam;
    function drop() {
      if (over || !cur) return; const t = st.at(-1), off = cur.x - t.x, near = Math.abs(off) < 5; let L = Math.max(cur.x, t.x), R = Math.min(cur.x + cur.w, t.x + t.w);
      if (R - L < 4) { cut.push({ ...cur, y: Y(st.length), vy: 0, r: 0, s: cur.d }); cur = null; over = 1; h.sound?.('bad'); return }
      if (near) { L = t.x; R = t.x + Math.min(200, t.w + 4); if (R > W - 10) R = W - 10; hit = 1; msg = 1 } else { h.sound?.('tick'); const lw = off < 0 ? { x: cur.x, w: L - cur.x } : { x: R, w: cur.x + cur.w - R }; if (lw.w > 2) cut.push({ ...lw, c: cur.c, y: Y(st.length), vy: 0, s: Math.sign(off) }) }
      if (near) h.sound?.('good'); st.push({ x: L, w: R - L, c: cur.c }); score(n()); if (n() >= 300) { cur = null; over = 1 } else next();
    }
    function frame(ts) {
      const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts; raf = requestAnimationFrame(frame);
      if (cur) { cur.x += cur.v * cur.d * dt; if (cur.x > W - cur.w * .5) { cur.x = W - cur.w * .5; cur.d = -1 } if (cur.x < -cur.w * .5) { cur.x = -cur.w * .5; cur.d = 1 } }
      cam += (Math.max(0, st.length * B - 250) - cam) * Math.min(1, dt * 7); hit = Math.max(0, hit - dt * 3); msg = Math.max(0, msg - dt * 1.3);
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#12233f'); g.addColorStop(1, '#2d5a5e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#ffe9b8'; for (let i = 0; i < 26; i++) { const sy = (i * 97 + cam * .25) % H; x.globalAlpha = .25 + .5 * ((i * 37) % 10) / 10; x.fillRect((i * 53) % W, sy, 2, 2) } x.globalAlpha = 1;
      const f = H - 56 + B + cam; x.fillStyle = '#5b3a20'; x.fillRect(0, f, W, H); x.fillStyle = '#8a5b30'; x.fillRect(0, f, W, 7);
      st.forEach((a, i) => { const y = Y(i); if (y < H && y > -B) book(a, y) }); if (hit) { const t = st.at(-1), y = Y(n()); x.globalAlpha = hit; x.strokeStyle = '#ffdf6b'; x.lineWidth = 4; x.strokeRect(t.x - 6 * (1 - hit), y - 6 * (1 - hit), t.w + 12 * (1 - hit), B + 12 * (1 - hit)); x.globalAlpha = 1 }
      if (cur) book(cur, Y(st.length) - 8); cut = cut.filter(a => { a.vy += 900 * dt; a.y += a.vy * dt; a.x += a.s * 40 * dt; book(a, a.y); return a.y < H + 40 });
      if (msg) { x.globalAlpha = Math.min(1, msg * 2); x.fillStyle = '#ffdf6b'; x.font = '700 30px Philosopher, serif'; x.textAlign = 'center'; x.fillText('Perfect!', W / 2, 60); x.globalAlpha = 1 }
      if (!n() && cur) { x.fillStyle = '#fff'; x.font = '600 20px Philosopher, serif'; x.textAlign = 'center'; x.fillText('Tap to drop the book', W / 2, 100) }
      if (over) { over += dt; if (over > 1.9) end(n()) }
    }
    const down = e => { e.preventDefault(); drop() }, key = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); drop() } }; c.addEventListener('pointerdown', down); c.addEventListener('keydown', key); next(); raf = requestAnimationFrame(frame);
    return { stop: () => cancelAnimationFrame(raf), quit: () => end(n()), at: () => ({ cur, top: st.at(-1), n: n() }) };
  }

  /* 趕鬼 */
  function ghosts(end) {
    const T = 30, box = el('div', 'gp'), w = Array.from({ length: 9 }, (_, i) => { const b = el('button', 'gw'); b.type = 'button'; b.setAttribute('aria-label', `Window ${i + 1}`); b.append(el('span')); box.append(b); return { b, s: b.firstChild, on: 0, kind: '' } }); $('ar-s').replaceChildren(box);
    for (let i = 0; i < 6; i++) { const m = new Image(); m.src = `world/ghost${i}.webp` } const lex = new Image(); lex.src = 'ui/c-lex.webp';
    let n = 0, t = -1.2, last = 0, raf = 0, wait = 0, prev = -1;
    const name = { ghost: 'a ghost', king: 'the ghost king', lex: 'Lex' }, label = (o, i) => o.b.setAttribute('aria-label', `Window ${i + 1}${o.on > 0 ? ', ' + name[o.kind] : ''}`);
    const hide = (o, i) => { o.on = 0; o.b.classList.remove('up'); label(o, i) };
    const pop = () => { const free = w.map((_, i) => i).filter(i => !w[i].on && !w[i].rest && i !== prev); if (!free.length) return; const i = free[Math.random() * free.length | 0], o = w[i], r = Math.random(); prev = i; o.kind = r < .17 ? 'lex' : r < .27 ? 'king' : 'ghost'; const m = new Image(); m.alt = ''; m.draggable = false; m.src = o.kind === 'lex' ? 'ui/c-lex.webp' : `world/ghost${o.kind === 'king' ? 5 : Math.random() * 4 | 0}.webp`; o.s.replaceChildren(m); o.on = (o.kind === 'king' ? .85 : 1.25) - t / T * .4; o.b.className = 'gw up ' + o.kind; label(o, i) };
    const hitIt = (o, i) => { if (!(o.on > 0) || t < 0) return; const d = o.kind === 'lex' ? -3 : o.kind === 'king' ? 3 : 1; n = Math.max(0, n + d); score(n); h.sound?.(d < 0 ? 'bad' : 'good'); const f = el('em', d < 0 ? 'no' : '', d > 0 ? '+' + d : '−3'); o.b.append(f); setTimeout(() => f.remove(), 700); o.rest = .35; o.b.classList.add('hit'); setTimeout(() => o.b.classList.remove('hit'), 260); hide(o, i) };
    w.forEach((o, i) => { o.b.onpointerdown = e => { e.preventDefault(); hitIt(o, i) }; o.b.onclick = e => { if (!e.detail) hitIt(o, i) } });
    function frame(ts) {
      const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts; raf = requestAnimationFrame(frame); t += dt; $('ar-m').textContent = t < 0 ? 'Get ready…' : `${Math.max(0, Math.ceil(T - t))} s`; if (t < 0) return; if (t >= T) return end(n);
      w.forEach((o, i) => { if (o.rest) o.rest = Math.max(0, o.rest - dt); if (o.on > 0) { o.on -= dt; if (o.on <= 0) { hide(o, i); o.rest = .25 } } }); wait -= dt; if (wait <= 0) { pop(); wait = .8 - t / T * .4 }
    }
    raf = requestAnimationFrame(frame); return { stop: () => cancelAnimationFrame(raf), quit: () => end(n), win: () => w.map(o => o.on > 0 ? o.kind : ''), skip: v => { t += v } };
  }
  function init(x) { h = x; const d = $('arc'), out = () => { if (run) run.quit(); else d.close() }; d.querySelector('.x').onclick = out; d.oncancel = e => { if (run) { e.preventDefault(); out() } }; d.onclose = () => { run?.stop(); run = null; no++ }; $('ar-no').onclick = () => { d.close(); h.back() } }
  return { init, fill, start, run: () => run };
})();
