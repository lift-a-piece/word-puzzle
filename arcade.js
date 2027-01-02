// Lex's Arcade：花金幣玩的小遊戲，和英文無關。疊課本（canvas）和趕鬼（按鈕）。
// 開始時付 10 枚，獎金只看表現、沒有運氣。S.ar = {d 日期, books, ghosts}：今天各領過幾次獎金（每個遊戲一天 1 次；只有最高獎比 10 枚的門票多，讓大家主要靠拼圖賺錢）
const Arcade = (() => {
  const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  const COIN = '<i class="coin" aria-hidden="true"></i>', COST = 10, DAY = 1, n$ = n => n + (n === 1 ? ' coin' : ' coins');
  const G = {
    books: { name: 'Book Tower', how: 'Tap to drop each book. The part that hangs over the edge is cut off. Miss the tower and the game is over!', unit: ['book', 'books'], tier: [[40, 15], [25, 8], [15, 4]] },
    ghosts: { name: 'Ghost Patrol', how: 'You have 30 seconds. Tap the ghosts in the windows. The ghost king gives 3 points, but do not tap Lex, or you lose 3!', unit: ['point', 'points'], tier: [[45, 15], [35, 8], [25, 4]] },
    bricks: { name: 'Brick Breaker', how: 'You have 60 seconds and 3 balls. Move the board with your finger to keep the ball in the air. A gold brick gives 3 points!', unit: ['point', 'points'], tier: [[40, 15], [30, 8], [20, 4]] },
  };
  let h = {}, k = '', run = null, no = 0;
  const used = g => { const a = h.state()?.ar; return a?.d === h.today() ? a[g] || 0 : 0 }, left = g => Math.max(0, DAY - used(g)), prize = (g, n) => (G[g].tier.find(x => n >= x[0]) || [0, 0])[1], unit = (g, n) => G[g].unit[+(n !== 1)];

  /* 書包裡的遊戲頁 */
  function fill() {
    const c = h.coins();
    $('ar-l').replaceChildren(...Object.entries(G).map(([g, x]) => {
      const e = el('section', 'bx ar-c'), d = el('div'), b = el('button', 'main'); const pic = el('div', 'ar-p ' + g); pic.setAttribute('aria-hidden', 'true'); pic.innerHTML = g !== 'ghosts' ? '<i></i><i></i><i></i><i></i>' : '<img src="world/ghost2.webp" alt="" loading="lazy">';
      const ul = el('ul'); for (const [n, p] of [...x.tier].reverse()) { const li = el('li'); li.innerHTML = `<span>${n}+ ${x.unit[1]}</span><b>${COIN}${p}</b>`; ul.append(li) }
      b.type = 'button'; b.dataset.g = g; b.innerHTML = `Play for ${COIN}${COST}`; b.disabled = c < COST; b.onclick = () => start(g);
      const t = el('p', 'ar-n', c < COST ? `You need ${n$(COST - c)} more. Play a map to earn them.` : left(g) ? 'You can win coins once a day in this game.' : 'You have won your prize for today, but you can still play for the best score.');
      d.append(el('h3', '', x.name), el('p', '', x.how), ul, b, t); e.append(pic, d); return e;
    }));
  }

  /* 開始、結束 */
  function start(g) {
    if (!h.state() || h.coins() < COST) return; h.spend(COST); h.save(); k = g; $('bagd').close();
    const d = $('arc'); d.dataset.g = g; $('ar-h').textContent = G[g].name; $('ar-e').hidden = true; $('ar-s').hidden = false; score(0); $('ar-m').textContent = ''; if (!d.open) d.showModal(); run?.stop(); run = ({ books, ghosts, bricks })[g](finish); $('ar-s').querySelector('canvas,button')?.focus({ preventScroll: true });
  }
  const score = n => { $('ar-n').textContent = `${n} ${unit(k, n)}` };
  function finish(n) {
    run?.stop(); run = null; const s = h.state(), me = ++no, g = k, p = s && left(g) > 0 ? prize(g, n) : 0;
    if (p) { const a = s.ar?.d === h.today() ? s.ar : { d: h.today() }; a[g] = (a[g] || 0) + 1; s.ar = a; h.earn(p); h.save() }
    $('ar-s').hidden = true; $('ar-e').hidden = false; $('ar-r').textContent = `${n} ${unit(g, n)}`;
    const next = [...G[g].tier].reverse().find(x => x[0] > n); $('ar-w').innerHTML = p ? `You win ${COIN}${p}` : ''; $('ar-q').textContent = !p && prize(g, n) ? 'You already won your prize for today. This one is for the record!' : next ? `Get ${next[0]} ${G[g].unit[1]} to win ${n$(next[1])}.` : 'That is the top prize. Amazing!';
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
    for (let i = 0; i < 6; i++) { const m = new Image(); m.src = `world/ghost${i}.webp` } const lex = new Image(); lex.src = Bag.pic('face');
    let n = 0, t = -1.2, last = 0, raf = 0, wait = 0, prev = -1;
    const name = { ghost: 'a ghost', king: 'the ghost king', lex: 'Lex' }, label = (o, i) => o.b.setAttribute('aria-label', `Window ${i + 1}${o.on > 0 ? ', ' + name[o.kind] : ''}`);
    const hide = (o, i) => { o.on = 0; o.b.classList.remove('up'); label(o, i) };
    const pop = () => { const free = w.map((_, i) => i).filter(i => !w[i].on && !w[i].rest && i !== prev); if (!free.length) return; const i = free[Math.random() * free.length | 0], o = w[i], r = Math.random(); prev = i; o.kind = r < .17 ? 'lex' : r < .27 ? 'king' : 'ghost'; const m = new Image(); m.alt = ''; m.draggable = false; m.src = o.kind === 'lex' ? Bag.pic('face') : `world/ghost${o.kind === 'king' ? 5 : Math.random() * 4 | 0}.webp`; o.s.replaceChildren(m); o.on = (o.kind === 'king' ? .85 : 1.25) - t / T * .4; o.b.className = 'gw up ' + o.kind; label(o, i) };
    const hitIt = (o, i) => { if (!(o.on > 0) || t < 0) return; const d = o.kind === 'lex' ? -3 : o.kind === 'king' ? 3 : 1; n = Math.max(0, n + d); score(n); h.sound?.(d < 0 ? 'bad' : 'good'); const f = el('em', d < 0 ? 'no' : '', d > 0 ? '+' + d : '−3'); o.b.append(f); setTimeout(() => f.remove(), 700); o.rest = .35; o.b.classList.add('hit'); setTimeout(() => o.b.classList.remove('hit'), 260); hide(o, i) };
    w.forEach((o, i) => { o.b.onpointerdown = e => { e.preventDefault(); hitIt(o, i) }; o.b.onclick = e => { if (!e.detail) hitIt(o, i) } });
    function frame(ts) {
      const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts; raf = requestAnimationFrame(frame); t += dt; $('ar-m').textContent = t < 0 ? 'Get ready…' : `${Math.max(0, Math.ceil(T - t))} s`; if (t < 0) return; if (t >= T) return end(n);
      w.forEach((o, i) => { if (o.rest) o.rest = Math.max(0, o.rest - dt); if (o.on > 0) { o.on -= dt; if (o.on <= 0) { hide(o, i); o.rest = .25 } } }); wait -= dt; if (wait <= 0) { pop(); wait = .8 - t / T * .4 }
    }
    raf = requestAnimationFrame(frame); return { stop: () => cancelAnimationFrame(raf), quit: () => end(n), win: () => w.map(o => o.on > 0 ? o.kind : ''), skip: v => { t += v } };
  }
  /* 打磚塊 */
  function bricks(end) {
    const W = 360, H = 470, T = 60, PY = H - 34, R = 7, c = el('canvas'), x = c.getContext('2d'); c.tabIndex = 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Brick Breaker. Move with your finger, the mouse, or the left and right keys.'); $('ar-s').replaceChildren(c);
    const dpr = Math.min(3, devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr; x.scale(dpr, dpr);
    const COL = 7, ROW = 5, BW = (W - 20) / COL, BH = 21, KEY = {}; let wall = [], bits = [], n = 0, t = 0, balls = 3, px = W / 2, to = W / 2, b = null, hold = 1.1, last = 0, raf = 0, done = 0, level = 0;
    const PW = () => Math.max(58, 82 - level * 6), build = () => { wall = []; for (let r = 0; r < ROW; r++) for (let k = 0; k < COL; k++) wall.push({ x: 10 + k * BW, y: 46 + r * BH, g: false, c: ['#b4503a', '#a3432f', '#c26349'][(r * 3 + k) % 3] }); for (let i = 0; i < 4; i++) wall[Math.random() * wall.length | 0].g = true };
    const serve = () => { b = { x: px, y: PY - R - 1, vx: 0, vy: 0 }; hold = 1.1 }, speed = () => 390 + t * 2.5 + level * 25;
    const go = () => { if (!b || b.vy) return; const a = (Math.random() * .8 - .4), v = speed(); b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v };
    const at = e => { const q = c.getBoundingClientRect(), w = Math.min(q.width, q.height * W / H); return (e.clientX - q.left - (q.width - w) / 2) / w * W };
    c.addEventListener('pointerdown', e => { e.preventDefault(); c.focus({ preventScroll: true }); try { c.setPointerCapture(e.pointerId) } catch {} to = at(e); if (hold < .9) go() }); c.addEventListener('pointermove', e => { to = at(e) });
    c.addEventListener('keydown', e => { if (/^Arrow(Left|Right)$/.test(e.key)) { KEY[e.key] = 1; e.preventDefault() } if (e.key === ' ') { e.preventDefault(); go() } }); c.addEventListener('keyup', e => { delete KEY[e.key] });
    function step(dt) {
      b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) } if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) } if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) }
      const w = PW(); if (b.vy > 0 && b.y > PY - R && b.y < PY + 10 && Math.abs(b.x - px) < w / 2 + R) { const a = Math.max(-1, Math.min(1, (b.x - px) / (w / 2))) * 1.05, v = speed(); b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v; b.y = PY - R; h.sound?.('tick') }
      for (let i = 0; i < wall.length; i++) { const k = wall[i], cx = Math.max(k.x, Math.min(b.x, k.x + BW)), cy = Math.max(k.y, Math.min(b.y, k.y + BH)), dx = b.x - cx, dy = b.y - cy; if (dx * dx + dy * dy > R * R) continue;
        if (Math.abs(dx) > Math.abs(dy)) b.vx = Math.sign(dx) * Math.abs(b.vx) || b.vx; else if (dy) b.vy = Math.sign(dy) * Math.abs(b.vy); else b.vy = -b.vy; wall.splice(i, 1); n += k.g ? 3 : 1; score(n); h.sound?.('good'); for (let j = 0; j < 6; j++) bits.push({ x: k.x + BW / 2, y: k.y + BH / 2, vx: Math.random() * 200 - 100, vy: Math.random() * -130, l: .6, c: k.g ? '#ffcf4d' : k.c }); break }
      if (!wall.length) { level++; build(); serve() } else if (b.y > H + 20) { balls--; h.sound?.('bad'); if (balls) serve(); else { b = null; done = .01 } }
    }
    function frame(ts) {
      const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts; raf = requestAnimationFrame(frame); if (!done) { t += dt; if (t >= T) { b = null; done = .01 } } else { done += dt; if (done > 1.1) return end(n) }
      $('ar-m').textContent = `${Math.max(0, Math.ceil(T - t))} s`; if (KEY.ArrowLeft) to = px - 420 * dt; if (KEY.ArrowRight) to = px + 420 * dt; const w = PW(); px = Math.max(w / 2, Math.min(W - w / 2, to)); if (KEY.ArrowLeft || KEY.ArrowRight) to = px;
      if (b) { if (!b.vy) { b.x = px; hold -= dt; if (hold <= 0) go() } else { const k = Math.ceil(speed() * dt / 4); for (let i = 0; i < k && b?.vy; i++) step(dt / k) } }
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#26355e'); g.addColorStop(1, '#101c34'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#ffe9b8'; for (let i = 0; i < 24; i++) { x.globalAlpha = .15 + ((i * 37) % 10) / 22; x.fillRect((i * 53) % W, (i * 97) % H, 2, 2) } x.globalAlpha = 1;
      for (const k of wall) { x.fillStyle = k.g ? '#ffcf4d' : k.c; x.beginPath(); x.roundRect(k.x + 1.5, k.y + 1.5, BW - 3, BH - 3, 3); x.fill(); x.fillStyle = k.g ? '#fff3b0' : '#ffffff2b'; x.fillRect(k.x + 4, k.y + 4, BW - 8, 2.5); if (k.g) { x.fillStyle = '#8a5310'; x.font = '700 13px Philosopher, serif'; x.textAlign = 'center'; x.fillText('+3', k.x + BW / 2, k.y + 16) } }
      bits = bits.filter(a => { a.l -= dt; a.vy += 500 * dt; a.x += a.vx * dt; a.y += a.vy * dt; x.globalAlpha = Math.max(0, a.l / .6); x.fillStyle = a.c; x.fillRect(a.x - 3, a.y - 2, 6, 4); return a.l > 0 }); x.globalAlpha = 1;
      x.fillStyle = '#57c4b4'; x.strokeStyle = '#ffdf8f'; x.lineWidth = 2; x.beginPath(); x.roundRect(px - w / 2, PY, w, 11, 6); x.fill(); x.stroke(); if (b) { x.fillStyle = '#fff6d8'; x.beginPath(); x.arc(b.x, b.y, R, 0, 7); x.fill() }
      for (let i = 0; i < balls; i++) { x.fillStyle = '#fff6d8'; x.beginPath(); x.arc(18 + i * 19, 21, 6, 0, 7); x.fill() } if (b && !b.vy && !n) { x.fillStyle = '#fff'; x.font = '600 20px Philosopher, serif'; x.textAlign = 'center'; x.fillText('Slide to move the board', W / 2, 250) } if (done) { x.fillStyle = '#ffdf6b'; x.font = '700 32px Philosopher, serif'; x.textAlign = 'center'; x.fillText(t >= T ? 'Time is up!' : 'No more balls!', W / 2, 260) }
    }
    build(); serve(); raf = requestAnimationFrame(frame); return { stop: () => cancelAnimationFrame(raf), quit: () => end(n), ball: () => b && { x: b.x, y: b.y, vy: b.vy }, move: v => { to = v }, wall: () => wall.length, skip: v => { t += v }, time: () => t };
  }
  function init(x) { h = x; const d = $('arc'), out = () => { if (run) run.quit(); else d.close() }; d.querySelector('.x').onclick = out; d.oncancel = e => { if (run) { e.preventDefault(); out() } }; d.onclose = () => { run?.stop(); run = null; no++ }; $('ar-no').onclick = () => { d.close(); h.back() } }
  return { init, fill, start, run: () => run };
})();
