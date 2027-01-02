// 世界觀：七個世界的場景（隨學會的單字恢復）、嚮導 Piko 和開場動畫
const World = (() => {
  const P = f => new URL(`world/${f}.webp`, document.baseURI).href, A = { piko: P('piko'), forest: P('forest'), sky: P('sky'), eater: P('eater'), sealed: P('campus-night'), sleep: P('sleep'), wake: P('wake'), face: P('duel0'), clash: P('duel1'), day: P('campus-day'), ghosts: [0, 1, 2, 3, 4].map(i => P('ghost' + i)), dawn: P('dawn'), worlds: ['w0', 'w1', 'w2', 'w3', 'w4', 'w5'].map(P) };
  const FULL = ['forest', 'ocean', 'sakura', 'desert', 'frozen', 'galaxy'].map(P), TINT = [['#9fce4f', '#e2b64a'], ['#c9f4ff', '#8fe3f2'], ['#ffc4da', '#ff9dc2'], ['#ffe09a', '#f2b75c'], ['#ffffff', '#d5ecff'], ['#e5ccff', '#a9b8ff']];
  const el = (t, c, h = '') => { const e = document.createElement(t); if (c) e.className = c; e.innerHTML = h; return e }, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const PZ = 'M10 10h11c-3-5-1-9 4-9s7 4 4 9h11v11c5-3 9-1 9 4s-4 7-9 4v11H29c3-5 1-9-4-9s-7 4-4 9H10V29c5 3 9 1 9-4s-4-7-9-4z';
  const piece = `<svg viewBox="0 0 50 50" aria-hidden="true"><defs><linearGradient id="pzg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="#f0a93a"/></linearGradient></defs><path d="${PZ}" fill="#f6c560" stroke="#fff6d6" stroke-width="1"/></svg>`;
  // 會呼吸、眨眼、擺尾巴的 Piko（piko.js）；載不到時用原本的單張圖
  const piko = () => {
    const box = el('span', 'piko'); box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'Lex, your guide, a small fox with owl wings');
    if (!window.PikoRig) { box.innerHTML = `<img src="${A.piko}" alt="">`; return box }
    box.rig = PikoRig.create({ base: 'piko/' }); for (const a of ['role', 'tabindex', 'aria-label']) box.rig.el.removeAttribute(a); box.append(box.rig.el); try { box.rig.dress(Bag.look()) } catch {} return box;
  };
  const cheer = p => p.rig?.react();

  /* 場景：set(0–100) 改變恢復程度 */
  function scene(box) {
    box.classList.add('wd'); let at = 0;
    box.replaceChildren(el('div', 'w-i w-d'), el('div', 'w-i w-c'), el('div', 'w-r'), el('div', 'w-f'), el('div', 'w-f'), el('div', 'w-s', `<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28"/><g transform="translate(5 5)"><path d="${PZ}"/></g></svg>`), el('canvas'), el('div', 'w-v'));
    const cv = box.querySelector('canvas'), x = cv.getContext('2d'), P = [], R = Math.random, path = new Path2D(PZ); let pct = 0, W = 0, H = 0, run = 0, last = 0;
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; cv.width = W * d; cv.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); if (still) draw(0) };
    const want = () => ({ shard: pct >= 100 ? 0 : Math.round(9 - pct * .08), fly: Math.round(5 + pct * .26), leaf: pct >= 25 ? Math.round(3 + pct * .09) : 0 });
    const mk = k => ({ k, x: R() * W, y: k === 'leaf' ? R() * H : (k === 'shard' ? .06 + R() * .5 : .12 + R() * .75) * H, s: k === 'shard' ? .35 + R() * .45 : 1 + R() * 1.6, a: R() * 7, v: .5 + R(), o: 0 });
    const fill = () => { const w = want(); for (const k in w) { let n = 0; for (const p of P) if (p.k === k && !p.end) (++n > w[k]) && (p.end = 1); while (n++ < w[k]) P.push(mk(k)) } };
    function draw(dt) {
      x.clearRect(0, 0, W, H);
      for (let i = P.length; i--;) {
        const p = P[i]; p.a += dt * p.v; p.o = p.life != null ? Math.min(1, p.life) : Math.max(0, Math.min(1, p.o + (p.end ? -dt : dt))); if (still && !p.end) p.o = 1;
        if (p.life != null && (p.life -= dt * .6) <= 0 || p.end && p.o <= 0) { P.splice(i, 1); continue }
        if (p.k === 'fly') { const X = p.x + Math.sin(p.a * .7) * 22, Y = p.y + Math.cos(p.a * .9) * 16, o = p.o * (.45 + .55 * Math.sin(p.a * 2)), g = x.createRadialGradient(X, Y, 0, X, Y, p.s * 6); if (o <= 0) continue; g.addColorStop(0, `rgba(255,246,170,${o})`); g.addColorStop(.25, `rgba(255,220,110,${o * .5})`); g.addColorStop(1, 'rgba(255,210,90,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, p.s * 6, 0, 7); x.fill() }
        else if (p.k === 'leaf') { p.y += dt * 26 * p.v; if (p.y > H + 10) { p.y = -10; p.x = R() * W } x.save(); x.translate(p.x + Math.sin(p.a) * 26, p.y); x.rotate(p.a); x.scale(1, .35 + .65 * Math.abs(Math.sin(p.a * 1.3))); x.globalAlpha = p.o * .9; x.fillStyle = TINT[at][p.v > 1 ? 0 : 1]; x.beginPath(); x.ellipse(0, 0, 3 * p.s + 2, 1.6 * p.s + 1, 0, 0, 7); x.fill(); x.restore() }
        else { const b = p.k === 'bit'; if (b) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt } x.save(); x.translate(p.x, p.y + (b ? 0 : Math.sin(p.a * .6) * 12)); x.rotate(b ? p.a * 2 : Math.sin(p.a * .3) * .6); x.scale(p.s, p.s); x.translate(-25, -25); x.globalAlpha = p.o * (b ? 1 : .8); x.fillStyle = p.c || '#eaf6ff'; x.shadowColor = '#bfe6ff'; x.shadowBlur = b ? 0 : 14; x.fill(path); x.restore() }
      }
    }
    const tick = t => { if (!document.hidden && box.clientWidth) draw(Math.min(.05, (t - last) / 1000)); last = t; run = requestAnimationFrame(tick) };
    const burst = () => { if (still) return; for (let i = 0; i < 70; i++) { const a = R() * 6.3, v = 90 + R() * 240; P.push({ k: 'bit', x: W * .56, y: H * .25, s: .15 + R() * .25, a: R() * 7, v: 1 + R() * 2, o: 1, life: 1 + R() * .8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, c: ['#ffe28a', '#fff6dc', '#a9e37a', '#8fd8ff', '#f4a3bd'][i % 5] }) } };
    const world = i => { at = i; box.dataset.w = i; box.style.setProperty('--img', `url("${FULL[i]}")`) };
    function set(n) {
      const was = pct; pct = Math.max(0, Math.min(100, n)); const q = pct / 100, S = box.style, step = (a, b) => Math.max(0, Math.min(1, (pct - a) / (b - a)));
      S.setProperty('--c', .18 + .82 * step(0, 85)); S.setProperty('--f', .95 * (1 - step(0, 62))); S.setProperty('--r', step(45, 100)); S.setProperty('--s', 1 - step(25, 55)); fill(); if (still) draw(0); if (pct === 100 && was < 100 && box.dataset.ready) burst(); box.dataset.ready = 1;
    }
    size(); new ResizeObserver(size).observe(box); if (!still) { last = performance.now(); run = requestAnimationFrame(tick) }
    return { set, world, burst };
  }

  const WORLDS = [['Whispering Forest', 30, 25, '#8ee08a'], ['Crystal Ocean', 70, 25, '#5fd4e8'], ['Sakura Valley', 87, 60, '#ffb3d1'], ['Golden Desert', 67, 95, '#ffc35e'], ['Frozen Kingdom', 33, 95, '#bfe8ff'], ['Galaxy of Dreams', 13, 60, '#c08bff']];

  /* 飛舞的單字：up 往上飄、in 被吸進嘴裡、out 從嘴裡噴出來 */
  const SPELL = ['dream', 'brave', 'magic', 'shine', 'wonder', 'curious', 'memory', 'hope', 'spark', 'light', 'create', 'forest', 'kind', 'explore', 'friend', 'bright'];
  const pic = u => { const d = el('div', 'pic', '<i></i>'); d.style.setProperty('--u', `url("${u}")`); return d };
  const words = (how, n) => { const d = el('div', 'fw ' + how), R = Math.random; d.setAttribute('aria-hidden', 'true'); for (let i = 0; i < n; i++) { const w = el('span', '', SPELL[i % SPELL.length]), a = i / n * 6.3 + R() * .5; w.style.cssText = `--x:${8 + (i * 37 % 84)}%;--y:${how === 'up' ? 46 + R() * 30 : 56 + R() * 34}%;--d:${(i / n * (how === 'up' ? 3 : 1.9)).toFixed(2)}s;--s:${(22 + R() * 15).toFixed(0)}px;--a:${(R() * 50 - 25).toFixed(0)}deg;--ox:${(Math.cos(a) * 62).toFixed(0)}vmax;--oy:${(Math.sin(a) * 62).toFixed(0)}vmax`; d.append(w) } return d };
  /* 噬字魔的嘴巴在畫面上的位置（圖片 941×1672，嘴巴在 60%、22%），和 .pic 的裁切方式一致 */
  const mouth = box => { const W = innerWidth, H = innerHeight; let w, x, y, h; if (W >= H) { w = H * .84; h = H * 1.47; x = (W - w) / 2; y = -H * .05 } else { const k = Math.max(W / 941, H / 1672); w = 941 * k; h = 1672 * k; x = (W - w) / 2; y = (H - h) * .3 } box.style.setProperty('--mx', x + w * .6 + 'px'); box.style.setProperty('--my', y + h * .22 + 'px') };

  /* 開場故事的旁白（標準美式發音的電腦語音）：每一幕一個檔案，沒有檔案的那幕只有字幕。可以關掉，記在這台裝置。
     瀏覽器不讓網頁自己出聲的時候，先請玩家點一下（blocked），點了從第一幕開始唸 */
  const VOICE = [1, 2, 3, 4, 5, 9, 7]; let talk = null;
  const talking = () => !!talk && !talk.paused && !talk.ended;
  function narrate(b, blocked) {
    const K = 'word-puzzle-voice', a = new Audio(); let on = true, wait = false, cur = -1; try { on = localStorage.getItem(K) !== '0' } catch {}
    a.preload = 'auto'; talk = a; const draw = () => { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', 'Narration'); b.title = 'Narration: ' + (on ? 'on' : 'off') }; draw();
    const src = n => `voice/u${VOICE[n]}.mp3`, play = () => { if (!on || !VOICE[cur] || document.hidden) return; a.src = src(cur); if (cur === 0 && navigator.userActivation?.hasBeenActive === false) { wait = true; blocked(true) } a.play().then(() => { if (wait) { wait = false; blocked(false) } }, e => { if (e.name === 'NotAllowedError' && cur === 0) { wait = true; blocked(true) } }) }, hide = () => { if (document.hidden) a.pause() };
    document.addEventListener('visibilitychange', hide);
    b.onclick = () => { on = !on; try { localStorage.setItem(K, on ? '1' : '0') } catch {} draw(); if (wait) { wait = false; blocked(false) } on ? play() : a.pause() };
    return { say(n) { cur = n; wait = false; a.pause(); play(); if (on && VOICE[n + 1]) fetch(src(n + 1)).catch(() => {}) }, start() { if (!wait) return false; wait = false; play(); return true }, end() { a.pause(); document.removeEventListener('visibilitychange', hide); if (talk === a) talk = null } };
  }
  /* 開場故事：建中是魔法學校 → 噬字魔吞掉單字和記憶 → 六位守護者失敗，被封進畫裡 → 學校安靜了，學生變成畫，鬼搬進來 → 噬字魔漏掉圖書館，單字之神 Lex 在那裡睡覺 → Lex 醒來，選玩家當 The Unsealer（解封者） → 六個世界。
     每一幕都等玩家點一下才繼續，也可以跳過。結束或跳過後呼叫 done；最後一幕只能點已經解鎖的世界，地圖放大停格後呼叫 done(第幾個世界)。
     note(i) 回傳 [說明, 解鎖了嗎] */
  function intro(done = () => {}, note = () => ['', true]) {
    const box = el('div', 'intro'), cap = el('p', 'cap'), skip = el('button', 'skip', 'Skip'), tap = el('button', 'tap', 'Tap to continue'), end = el('div', 'end', '<b>Word Puzzle</b><span>The Lost Memories</span><small role="status">Restore one world to unlock the next.</small>'), go = el('button', 'w-go', 'Begin Your Journey'), back = document.activeElement, vo = el('button', 'vo', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path class="w" d="M15 9a4.200 4.200 0 0 1 0 6M17.500 6.500a7.800 7.800 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="x" d="M15.500 9.500l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'), V = narrate(vo, x => { tap.textContent = x ? 'Tap to start' : 'Tap to continue' }); let T = [], at = -1;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'The story of Word Puzzle'); cap.setAttribute('aria-live', 'polite'); skip.type = go.type = tap.type = vo.type = 'button'; end.append(go); end.hidden = true; mouth(box);
    const S = ['s1', 's2', 's3', 's4', 's6', 's5', 's7'].map(n => el('div', 'sc ' + n)), SIX = S.pop(), LAST = S.length;
    S[0].append(pic(A.sky), el('div', 'glow'), words('up', 12)); S[1].append(pic(A.eater), words('in', 16), el('div', 'fl'));
    S[2].append(pic(A.sealed)); A.ghosts.forEach((u, i) => { const g = el('img', 'gst'); g.alt = ''; g.src = u; g.style.cssText = `left:${[22, 74, 46, 84, 14][i]}%;top:${[30, 22, 47, 52, 58][i]}%;--n:${i}`; S[2].append(g) });
    S[3].append(pic(A.sleep), el('div', 'zz', '<i>z</i><i>z</i><i>Z</i>')); S[4].append(pic(A.wake), el('div', 'glow'), words('up', 9));
    const dn = el('div', 'dn'), w7 = el('div', 'w7'), hint = end.querySelector('small'), LK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#ffe9b0" stroke-width="2.400"/><rect x="4.500" y="10.500" width="15" height="11" rx="2.500" fill="#e9b04a" stroke="#7a4309"/><path d="M12 14.500v3.200" stroke="#7a4309" stroke-width="2.200" stroke-linecap="round"/></svg>'; dn.style.setProperty('--u', `url("${A.dawn}")`);
    const open = WORLDS.map((_, i) => note(i)[1]), now = open.lastIndexOf(true);
    WORLDS.forEach(([n, l, t, g], i) => { const o = el('button', 'o' + (open[i] ? i === now ? ' now' : '' : ' shut'), `<i>${open[i] ? '' : LK}</i><span>${n}</span>`); o.type = 'button'; if (!open[i]) o.setAttribute('aria-label', n + ', locked'); o.onclick = () => look(i, o); o.style.cssText = `left:${l}%;top:${t}%;--l2:${8 + i * 16.8}%;--t2:${[56, 43, 35, 35, 43, 56][i]}%;--n:${i};--g:${g}`; o.firstChild.style.background = `url("${A.worlds[i]}") 50% 50%/cover`; w7.append(o) }); S[LAST - 1].append(dn, w7); SIX.append(pic(A.sealed)); { const r = el('div', 'six'); r.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 6; i++) { const f = el('i', '', LK); f.style.cssText = `--n:${i};--g:${WORLDS[i][3]};--u:url("${Guards.seal(i)}")`; r.append(f) } SIX.append(r) } S.splice(2, 0, SIX);
    const TXT = ['Chien Kuo High School was once a school of magic. Every word spoken here came alive.', 'Then the Word Eater came, and swallowed every word and every memory.', 'Six guardians tried to stop him, but they failed. They were sealed inside six paintings, one in each world.', 'No words, no magic. The school fell silent. Most of the students were turned into paintings, and the ghosts moved in.', 'Luckily, the Word Eater missed the library. Lex the fox was there, asleep on a vocabulary book. He is, in fact, the deity of vocabulary!', 'Lex woke up and chose one student to be The Unsealer. His role is to save the school and everyone in it. That person is you!', 'Lex will be your guide. Learn the words, free the six guardians, and you may be able to defeat the Word Eater!'], END = 7000;
    const last = () => { cap.hidden = true; skip.hidden = true; end.hidden = false; go.focus({ preventScroll: true }) };
    const show = n => { T.forEach(clearTimeout); at = n; if (n === LAST && !navigator.connection?.saveData) for (const [i, u] of ALL.entries()) if (open[i]) new Image().src = u; S.forEach((s, i) => s.classList.toggle('on', i === n)); cap.textContent = TXT[n]; cap.classList.remove('ch'); void cap.offsetWidth; cap.classList.add('ch'); tap.hidden = n === LAST; if (n < LAST) tap.focus({ preventScroll: true }); V.say(n); T = n < LAST ? [] : [setTimeout(last, END)] };
    const gone = () => { V.end(); T.forEach(clearTimeout); document.removeEventListener('keydown', key); removeEventListener('resize', size); box.remove() }, size = () => mouth(box);
    const close = () => { V.end(); T.forEach(clearTimeout); document.removeEventListener('keydown', key); box.classList.add('bye'); setTimeout(() => { gone(); back?.focus?.({ preventScroll: true }) }, still ? 0 : 600); done() };
    let busy = false; const look = async (i, o) => {
      if (busy || at !== LAST) return; const [text, ok] = note(i); if (!ok) { if (end.hidden) { T.forEach(clearTimeout); last() } hint.textContent = text; o.classList.remove('no'); void o.offsetWidth; o.classList.add('no'); return }
      busy = true; T.forEach(clearTimeout); const leave = await visit(i, o.firstChild, text); gone(); await Promise.race([Promise.resolve(done(i)).catch(() => {}), new Promise(f => setTimeout(f, 8000))]); leave()
    };
    const next = () => { if (V.start()) { tap.textContent = 'Tap to continue'; return } show(at + 1) };
    const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' && at >= 0 && at < LAST) next(); else if (e.key === 'Tab') { e.preventDefault(); const a = [...(at === LAST ? w7.children : []), ...(end.hidden ? at < LAST && at >= 0 ? [tap, vo, skip] : [vo, skip] : [vo, go])], n = a.indexOf(document.activeElement); a[(n + (e.shiftKey ? -1 : 1) + a.length) % a.length].focus() } };
    box.onclick = e => { if ((e.target === tap || !e.target.closest('button')) && at >= 0 && at < LAST) next() };
    skip.onclick = go.onclick = () => close(); document.addEventListener('keydown', key); addEventListener('resize', size); box.append(...S, cap, tap, skip, vo, end); document.body.append(box); skip.focus({ preventScroll: true });
    /* 前兩幕的圖先載好再開始，網路慢的話最多等 4 秒 */
    const begin = () => { if (at >= 0 || !box.isConnected || box.classList.contains('bye')) return; show(0); for (const u of [A.dawn, ...A.worlds]) new Image().src = u };
    Promise.all([A.sky, A.eater].map(u => { const i = new Image(); i.src = u; return i.decode() })).then(begin, begin); T.push(setTimeout(begin, 4000));
  }
  /* 圖片上的某一點（0–1）在畫面上的位置，讓字貼著圖走 */
  const spot = (e, fx, fy) => { const W = innerWidth, H = innerHeight; let w, h, x, y; if (W >= H) { w = H * .84; h = H * 1.47; x = (W - w) / 2; y = -H * .05 } else { const k = Math.max(W / 941, H / 1672); w = 941 * k; h = 1672 * k; x = (W - w) / 2; y = (H - h) * .3 } e.style.left = x + w * fx + 'px'; e.style.top = y + h * fy + 'px'; e.style.setProperty('--w', w + 'px') };
  /* Word Conquest 的故事：噬字魔會回來，所以 227 班分成兩隊對戰練習，Lex 和 Vox 各帶一隊。點畫面看下一幕，也可以跳過；結束時 resolve */
  function duel() {
    return new Promise(f => {
      const box = el('div', 'intro tale'), cap = el('p', 'cap'), skip = el('button', 'skip', 'Skip'), tap = el('small', 'tap', 'Tap to continue'), go = el('button', 'w-go', 'Enter the arena'), back = document.activeElement; let at = -1, T = 0, over = false;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'The story of Word Conquest'); cap.setAttribute('aria-live', 'polite'); skip.type = go.type = 'button'; go.hidden = true; mouth(box);
      const S = ['s2', 'd2', 'd3'].map(n => el('div', 'sc ' + n)), tag = (t, c, x, y) => { const e = el('b', c, t); e.setAttribute('aria-hidden', 'true'); e.at = [x, y]; return e }, tags = [tag('VS', 'vs', .5, .172), tag('Lex', 'nm red', .28, .312), tag('Vox', 'nm blue', .745, .312), tag('', 'win', .512, .156)], size = () => { mouth(box); for (const e of tags) spot(e, ...e.at) };
      S[0].append(pic(A.eater), words('in', 10), el('div', 'fl')); S[1].append(pic(A.face), ...tags.slice(0, 3)); S[2].append(pic(A.clash), tags[3]);
      const TXT = ['The Word Eater will be back. One Unsealer is not enough.', 'So Class 227 trains in two teams. Lex guides one, and his rival Vox guides the other.', 'Answer fast. Claim the pieces. The loser buys the drinks!'], HOLD = [4400, 5400];
      const show = n => { clearTimeout(T); at = n; S.forEach((s, i) => s.classList.toggle('on', i === n)); cap.textContent = TXT[n]; cap.classList.remove('ch'); void cap.offsetWidth; cap.classList.add('ch'); const last = n === 2; tap.hidden = skip.hidden = last; go.hidden = !last; box.classList.toggle('last', last); if (last) go.focus({ preventScroll: true }); else T = setTimeout(() => show(n + 1), HOLD[n]) };
      const close = () => { if (over) return; over = true; clearTimeout(T); document.removeEventListener('keydown', key, true); removeEventListener('resize', size); box.classList.add('bye'); setTimeout(() => box.remove(), still ? 0 : 600); if (back?.isConnected) back.focus({ preventScroll: true }); f() };
      const key = e => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' && at >= 0 && at < 2) show(at + 1); else if (e.key === 'Tab') { e.preventDefault(); (at === 2 ? go : skip).focus() } };
      box.onclick = e => { if (!e.target.closest('button') && at >= 0 && at < 2) show(at + 1) }; skip.onclick = go.onclick = close; document.addEventListener('keydown', key, true); addEventListener('resize', size);
      box.append(...S, cap, tap, go, skip); document.body.append(box); size(); skip.focus({ preventScroll: true });
      const begin = () => { if (at < 0 && !over) show(0) }; Promise.all([A.eater, A.face, A.clash].map(u => { const i = new Image(); i.src = u; return i.decode() })).then(begin, begin); T = setTimeout(begin, 4000);
    });
  }
  /* 第二輪結束：噬字魔把單字全吐出來，逃走前留一句話。點一下可以提早結束 */
  function escape() {
    return new Promise(f => {
      const calm = still || document.documentElement.classList.contains('still'), box = el('div', 'intro esc' + (calm ? ' calm' : '')), day = el('div', 'day'), run = el('div', 'run'), say = el('p', 'say', 'I’ll be back!'), cap = el('p', 'cap ch', 'The Word Eater spat out every word and ran away.'), tap = el('small', 'tap', 'Tap to continue');
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'The Word Eater: I’ll be back! He spat out every word and ran away.'); box.tabIndex = -1; mouth(box); day.style.backgroundImage = `url("${A.day}")`; run.append(pic(A.eater)); box.append(day, run, words('out', 30), say, cap, tap);
      let on = true, up = false; const t0 = Date.now(), stop = e => { if (e?.type === 'keydown') { e.preventDefault(); e.stopPropagation() } if (!on || e && Date.now() - t0 < 900) return; on = false; document.removeEventListener('keydown', stop, true); box.classList.add('bye'); setTimeout(() => box.remove(), calm ? 0 : 600); f() };
      const im = new Image(); im.src = A.eater; const go = () => { if (up) return; up = true; document.body.append(box); box.focus({ preventScroll: true }); document.addEventListener('keydown', stop, true); box.onclick = stop; setTimeout(stop, 8200) }; im.decode().then(go, go); setTimeout(go, 3000);
    });
  }
  /* 進入世界：從點的地方放大到整張地圖，停格幾秒讓玩家欣賞，再進遊戲。點一下可以提早進去。
     回傳 leave()，呼叫後地圖淡出 */
  const ALL = FULL;
  /* 轉動的齒輪：載入和轉場共用 */
  const gears = () => el('div', 'v-load', `<svg viewBox="0 0 128 112" aria-hidden="true"><g transform="translate(48 52)"><circle r="34"/><path class="a" d="M34.3 -6.8L43.7 -4.9L43.7 4.9L34.3 6.8L33.1 11.3L40.3 17.6L35.4 26.1L26.3 23.1L23.1 26.3L26.1 35.4L17.6 40.3L11.3 33.1L6.8 34.3L4.9 43.7L-4.9 43.7L-6.8 34.3L-11.3 33.1L-17.6 40.3L-26.1 35.4L-23.1 26.3L-26.3 23.1L-35.4 26.1L-40.3 17.6L-33.1 11.3L-34.3 6.8L-43.7 4.9L-43.7 -4.9L-34.3 -6.8L-33.1 -11.3L-40.3 -17.6L-35.4 -26.1L-26.3 -23.1L-23.1 -26.3L-26.1 -35.4L-17.6 -40.3L-11.3 -33.1L-6.8 -34.3L-4.9 -43.7L4.9 -43.7L6.8 -34.3L11.3 -33.1L17.6 -40.3L26.1 -35.4L23.1 -26.3L26.3 -23.1L35.4 -26.1L40.3 -17.6L33.1 -11.3ZM23 0A23 23 0 1 0 -23 0A23 23 0 1 0 23 0Z"/><g transform="scale(.82) translate(-27 -27)"><path class="p" d="${PZ}"/></g></g><g transform="translate(99 84)"><path class="b" d="M15.8 -4.8L22.7 -3.8L22.7 3.8L15.8 4.8L14.6 7.8L18.7 13.3L13.3 18.7L7.8 14.6L4.8 15.8L3.8 22.7L-3.8 22.7L-4.8 15.8L-7.8 14.6L-13.3 18.7L-18.7 13.3L-14.6 7.8L-15.8 4.8L-22.7 3.8L-22.7 -3.8L-15.8 -4.8L-14.6 -7.8L-18.7 -13.3L-13.3 -18.7L-7.8 -14.6L-4.8 -15.8L-3.8 -22.7L3.8 -22.7L4.8 -15.8L7.8 -14.6L13.3 -18.7L18.7 -13.3L14.6 -7.8ZM7 0A7 7 0 1 0 -7 0A7 7 0 1 0 7 0Z"/></g></svg><span>Loading<i>.</i><i>.</i><i>.</i></span>`);
  /* 換頁的轉場：地圖淡入蓋住畫面，在後面換頁，再淡出。swap() 換頁並等到換好 */
  let passing = false; async function pass(i, swap) {
    if (passing) return; passing = true; const calm = still || document.documentElement.classList.contains('still'), box = el('div', 'visit pass on'), pic = el('div', 'pic', '<i></i>'), nap = ms => new Promise(f => setTimeout(f, ms)), no = e => { e.stopPropagation(); e.preventDefault() };
    pic.style.setProperty('--u', `url("${ALL[i]}"),url("${A.worlds[i]}")`); box.append(pic, gears()); box.setAttribute('role', 'status'); document.body.append(box); document.addEventListener('keydown', no, true);
    try {
      box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); if (!calm) pic.animate([{ transform: 'scale(1.14)' }, { transform: 'none' }], { duration: 1500, easing: 'cubic-bezier(.2,.7,.3,1)' });
      await nap(330); await Promise.all([swap(), nap(850)]);
    } finally { document.removeEventListener('keydown', no, true); passing = false; box.style.pointerEvents = 'none'; box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).onfinish = () => box.remove(); setTimeout(() => box.remove(), 900) }
  }
  async function visit(i, from, sub = '') {
    const HOLD = 3000, calm = still || document.documentElement.classList.contains('still'), box = el('div', 'visit'), pic = el('div', 'pic', '<i></i>'), cap = el('p', 'v-cap', `<b>${WORLDS[i][0]}</b><span></span>`), back = document.activeElement, r = from.getBoundingClientRect(), W = innerWidth, H = innerHeight, im = new Image(); im.src = ALL[i];
    pic.style.setProperty('--u', `url("${ALL[i]}"),url("${A.worlds[i]}")`); cap.lastChild.textContent = sub; cap.setAttribute('role', 'status'); box.tabIndex = -1; box.append(pic, gears(), cap, el('small', '', 'Tap to continue'));
    let skip, done = false; const tap = new Promise(f => { skip = f }), wait = ms => Promise.race([tap, new Promise(f => setTimeout(f, ms))]), key = e => { e.stopPropagation(); if (e.key === 'Tab') e.preventDefault(); else if (['Enter', ' ', 'Escape'].includes(e.key) && !e.repeat) { e.preventDefault(); skip() } };
    const full = im.decode().catch(() => {}); await Promise.race([full, new Promise(f => setTimeout(f, 700))]);   /* 網路慢時先用小圖放大，大圖到了再開始停格 */
    document.body.append(box); box.focus({ preventScroll: true }); document.addEventListener('keydown', key, true); box.onclick = skip;
    if (calm) box.animate([{ opacity: 0 }, { opacity: 1 }], 300);
    else {
      const o = { duration: 1300, easing: 'cubic-bezier(.6,.02,.2,1)' }, k = Math.max(r.width / W, r.height / H) * 1.15, x = r.left + r.width / 2 - W / 2, y = r.top + r.height / 2 - H / 2, c = getComputedStyle(from).borderTopLeftRadius;
      box.animate([{ clipPath: `inset(${Math.max(0, r.top)}px ${Math.max(0, W - r.right)}px ${Math.max(0, H - r.bottom)}px ${Math.max(0, r.left)}px round ${c})` }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], o);
      pic.animate([{ transform: `translate(${x}px,${y}px) scale(${k})` }, { transform: 'none' }], o); await wait(1300);
    }
    box.classList.add('on'); await Promise.race([full, wait(2500)]); await wait(HOLD);
    return () => { if (done) return; done = true; document.removeEventListener('keydown', key, true); box.onclick = null; if (document.activeElement === box) back?.isConnected && back.focus({ preventScroll: true }); box.style.pointerEvents = 'none'; const a = box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm ? 200 : 600, fill: 'forwards' }); a.onfinish = () => box.remove(); setTimeout(() => box.remove(), 1000) };
  }
  return { visit, pass, scene, intro, duel, escape, piko, cheer, names: WORLDS.map(w => w[0]), scenes: FULL, talking };
})();
