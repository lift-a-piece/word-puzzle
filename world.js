// 世界觀：七個世界的場景（隨學會的單字恢復）、嚮導 Piko 和開場動畫
const World = (() => {
  const P = f => new URL(`world/${f}.webp`, document.baseURI).href, A = { piko: P('piko'), forest: P('forest'), sky: P('sky'), storm: P('storm'), night: P('night'), dawn: P('dawn'), worlds: ['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'red'].map(P) };
  const FULL = ['forest', 'ocean', 'sakura', 'desert', 'frozen', 'galaxy'].map(P), TINT = [['#9fce4f', '#e2b64a'], ['#c9f4ff', '#8fe3f2'], ['#ffc4da', '#ff9dc2'], ['#ffe09a', '#f2b75c'], ['#ffffff', '#d5ecff'], ['#e5ccff', '#a9b8ff']];
  const el = (t, c, h = '') => { const e = document.createElement(t); if (c) e.className = c; e.innerHTML = h; return e }, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const PZ = 'M10 10h11c-3-5-1-9 4-9s7 4 4 9h11v11c5-3 9-1 9 4s-4 7-9 4v11H29c3-5 1-9-4-9s-7 4-4 9H10V29c5 3 9 1 9-4s-4-7-9-4z';
  const piece = `<svg viewBox="0 0 50 50" aria-hidden="true"><defs><linearGradient id="pzg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="#f0a93a"/></linearGradient></defs><path d="${PZ}" fill="#f6c560" stroke="#fff6d6" stroke-width="1"/></svg>`;
  // 會呼吸、眨眼、擺尾巴的 Piko（piko.js）；載不到時用原本的單張圖
  const piko = () => {
    const box = el('span', 'piko'); box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'Piko, a small fox and owl explorer');
    if (!window.PikoRig) { box.innerHTML = `<img src="${A.piko}" alt="">`; return box }
    box.rig = PikoRig.create({ base: 'piko/' }); for (const a of ['role', 'tabindex', 'aria-label']) box.rig.el.removeAttribute(a); box.append(box.rig.el); return box;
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

  const WORLDS = [['Whispering Forest', 50, 16, '#8ee08a'], ['Crystal Ocean', 82, 27, '#5fd4e8'], ['Sakura Valley', 87, 59, '#ffb3d1'], ['Golden Desert', 66, 95, '#ffc35e'], ['Frozen Kingdom', 34, 95, '#bfe8ff'], ['Galaxy of Dreams', 13, 59, '#c08bff'], ['Sky Island', 18, 27, '#fff0b8']];

  /* 開場動畫：約 14 秒，隨時可以跳過。結束或跳過後呼叫 done；最後一幕可以點一個世界，地圖放大停格後呼叫 done(第幾個世界)。note(i) 回傳 [說明, 能不能進去] */
  function intro(done = () => {}, note = () => ['', true]) {
    const box = el('div', 'intro'), cap = el('p', 'cap'), skip = el('button', 'skip', 'Skip'), end = el('div', 'end', '<b>Word Puzzle</b><span>The Lost Memories</span><small>Tap a world to look inside</small>'), go = el('button', 'w-go', 'Begin Your Journey'), back = document.activeElement; let T = [];
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'The story of Word Puzzle'); cap.setAttribute('aria-live', 'polite'); skip.type = go.type = 'button'; end.append(go); end.hidden = true; box.style.setProperty('--img', `url("${A.forest}")`);
    const S = [1, 2, 3, 4, 5].map(n => el('div', `sc s${n}`)), pic = u => { const d = el('div', 'pic', '<i></i>'); d.style.setProperty('--u', `url("${u}")`); return d }, R = Math.random;
    const bits = el('div', 'bits', piece.replace(/<defs>.*<\/defs>/, '').repeat(22)); for (const s of bits.children) { const l = 8 + R() * 84, t = 6 + R() * 24; s.style.cssText = `--l:${l}%;--t:${t}%;--w:${14 + R() * 26}px;--d:${R() * .7}s;--x:${(l - 50) * 1.6}vw;--y:${-20 + R() * 95}vh;--a:${R() * 720 - 360}deg` }
    S[0].append(pic(A.sky), el('div', 'glow')); S[1].append(pic(A.storm), bits, el('div', 'fl')); S[2].append(pic(A.night));
    // 左右都是凸出的拼圖片，字才能放在正中央；材質和遊戲裡選中的琥珀水晶一樣
    const WP = 'M10 10h11c-3-5-1-9 4-9s7 4 4 9h11v11c5-3 9-1 9 4s-4 7-9 4v11H29c3-5 1-9-4-9s-7 4-4 9H10V29c-5 3-9 1-9-4s4-7 9-4z';
    const gem = (id, t = '') => `<svg viewBox="0 0 50 50" aria-hidden="true"><defs><clipPath id="${id}c"><path d="${WP}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff6cf"/><stop offset=".4" stop-color="#eebb55"/><stop offset=".7" stop-color="#a86a1c"/><stop offset="1" stop-color="#f6d88a"/></linearGradient></defs><path d="${WP}" transform="translate(0 1.3)" fill="#7a4309"/><g clip-path="url(#${id}c)"><path d="${WP}" fill="#f2b23c"/><image href="ui/crystal-on.webp" x="-8" y="-20" width="66" height="82.500"/><path d="${WP}" fill="#ffe49b" opacity=".28"/><path d="${WP}" fill="none" stroke="#fffbe2" stroke-width="3.200" opacity=".5"/><path d="${WP}" fill="none" stroke="url(#${id}g)" stroke-width="1.700"/></g>${t}</svg>`;
    S[2].insertAdjacentHTML('beforeend', gem('wa', `<text x="25" y="23.200">${[...'memory'].map((c, n) => `<tspan style="--n:${n}">${c}</tspan>`).join('')}</text>`));
    const pk = el('div', 'pk'), P = piko(); pk.append(P, el('div', 'pz', gem('wb'))); S[3].append(el('div', 'bg'), pk);
    const dn = el('div', 'dn'), w7 = el('div', 'w7'); dn.style.setProperty('--u', `url("${A.dawn}")`);
    WORLDS.forEach(([n, l, t, g], i) => { const u = A.worlds[i], o = el('button', 'o', `<i></i><span>${n}</span>`); o.type = 'button'; o.onclick = () => look(i, o); o.style.cssText = `left:${l}%;top:${t}%;--l2:${7 + i * 14.3}%;--t2:${[58, 44, 36, 33, 36, 44, 58][i]}%;--n:${i};--g:${g}`; o.firstChild.style.background = `url("${u}") 50% 50%/cover`; w7.append(o) }); S[4].append(dn, w7);
    const TXT = ['Once, every precious memory was kept safe.', 'Until one day, everything shattered.', 'Every piece was sealed by a word.', 'But every word can bring a memory back.', 'Your journey begins here.'];
    const show = n => { if (n === 4 && !navigator.connection?.saveData) for (const u of ALL) new Image().src = u; S.forEach((s, i) => s.classList.toggle('on', i === n || n === 1 && i === 0)); cap.textContent = TXT[n]; cap.classList.remove('ch'); void cap.offsetWidth; cap.classList.add('ch'); if (n === 3) { P.classList.add('come'); T.push(setTimeout(() => { P.classList.remove('come'); cheer(P) }, 1450)) } };
    const last = () => { cap.hidden = true; skip.hidden = true; end.hidden = false; go.focus({ preventScroll: true }) };
    const gone = () => { T.forEach(clearTimeout); document.removeEventListener('keydown', key); P.rig?.destroy(); box.remove() };
    const close = () => { T.forEach(clearTimeout); document.removeEventListener('keydown', key); box.classList.add('bye'); setTimeout(() => { gone(); back?.focus?.({ preventScroll: true }) }, still ? 0 : 600); done() };
    let busy = false; const look = async (i, o) => {
      if (busy || !S[4].classList.contains('on')) return; busy = true; T.forEach(clearTimeout); const [text, ok] = note(i), leave = await visit(i, o.firstChild, text);
      if (ok) { gone(); await Promise.race([Promise.resolve(done(i)).catch(() => {}), new Promise(f => setTimeout(f, 8000))]); leave() } else { leave(); last(); o.focus({ preventScroll: true }); busy = false }
    };
    const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') { e.preventDefault(); const a = [...(S[4].classList.contains('on') ? w7.children : []), end.hidden ? skip : go], n = a.indexOf(document.activeElement); a[(n + (e.shiftKey ? -1 : 1) + a.length) % a.length].focus() } };
    skip.onclick = go.onclick = () => close(); document.addEventListener('keydown', key); box.append(...S, cap, skip, end); document.body.append(box); skip.focus({ preventScroll: true });
    /* 前兩幕的圖先載好再開始，網路慢的話最多等 4 秒 */
    const begin = () => { if (begin.on || !box.isConnected || box.classList.contains('bye')) return; begin.on = 1; show(0);[2700, 5300, 8200, 11100].forEach((t, i) => T.push(setTimeout(show, t, i + 1))); T.push(setTimeout(last, 14000)); for (const u of [A.night, A.forest, A.dawn, ...A.worlds]) new Image().src = u };
    Promise.all([A.sky, A.storm].map(u => { const i = new Image(); i.src = u; return i.decode() })).then(begin, begin); T.push(setTimeout(begin, 4000));
  }
  /* 進入世界：從點的地方放大到整張地圖，停格幾秒讓玩家欣賞，再進遊戲。點一下可以提早進去。
     回傳 leave()，呼叫後地圖淡出 */
  const ALL = [...FULL, A.sky];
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
  return { visit, pass, scene, intro, piko, cheer, names: WORLDS.map(w => w[0]), scenes: [...FULL, A.sky] };
})();
