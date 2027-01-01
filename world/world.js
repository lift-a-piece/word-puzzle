// 世界場景（隨學會的單字恢復）和開場動畫。A = 圖片網址
const World = A => {
  const el = (t, c, h = '') => { const e = document.createElement(t); if (c) e.className = c; e.innerHTML = h; return e }, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const PZ = 'M10 10h11c-3-5-1-9 4-9s7 4 4 9h11v11c5-3 9-1 9 4s-4 7-9 4v11H29c3-5 1-9-4-9s-7 4-4 9H10V29c5 3 9 1 9-4s-4-7-9-4z';
  const piece = `<svg viewBox="0 0 50 50" aria-hidden="true"><defs><linearGradient id="pzg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="#f0a93a"/></linearGradient></defs><path d="${PZ}" fill="#f6c560" stroke="#fff6d6" stroke-width="1"/></svg>`;
  const piko = () => el('span', 'piko', `<img src="${A.piko}" alt="Piko, a small fox and owl explorer">`);
  const cheer = p => { p.classList.remove('hop'); void p.offsetWidth; p.classList.add('hop'); setTimeout(() => p.classList.remove('hop'), 1600) };

  /* 場景：set(0–100) 改變恢復程度 */
  function scene(box) {
    box.classList.add('wd'); box.style.setProperty('--img', `url("${A.forest}")`);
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
        else if (p.k === 'leaf') { p.y += dt * 26 * p.v; if (p.y > H + 10) { p.y = -10; p.x = R() * W } x.save(); x.translate(p.x + Math.sin(p.a) * 26, p.y); x.rotate(p.a); x.scale(1, .35 + .65 * Math.abs(Math.sin(p.a * 1.3))); x.globalAlpha = p.o * .9; x.fillStyle = p.v > 1 ? '#9fce4f' : '#e2b64a'; x.beginPath(); x.ellipse(0, 0, 3 * p.s + 2, 1.6 * p.s + 1, 0, 0, 7); x.fill(); x.restore() }
        else { const b = p.k === 'bit'; if (b) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt } x.save(); x.translate(p.x, p.y + (b ? 0 : Math.sin(p.a * .6) * 12)); x.rotate(b ? p.a * 2 : Math.sin(p.a * .3) * .6); x.scale(p.s, p.s); x.translate(-25, -25); x.globalAlpha = p.o * (b ? 1 : .8); x.fillStyle = p.c || '#eaf6ff'; x.shadowColor = '#bfe6ff'; x.shadowBlur = b ? 0 : 14; x.fill(path); x.restore() }
      }
    }
    const tick = t => { if (!box.isConnected) return run = 0; if (!document.hidden && box.clientWidth) draw(Math.min(.05, (t - last) / 1000)); last = t; run = requestAnimationFrame(tick) };
    const burst = () => { if (still) return; for (let i = 0; i < 70; i++) { const a = R() * 6.3, v = 90 + R() * 240; P.push({ k: 'bit', x: W * .56, y: H * .25, s: .15 + R() * .25, a: R() * 7, v: 1 + R() * 2, o: 1, life: 1 + R() * .8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, c: ['#ffe28a', '#fff6dc', '#a9e37a', '#8fd8ff', '#f4a3bd'][i % 5] }) } };
    function set(n) {
      const was = pct; pct = Math.max(0, Math.min(100, n)); const q = pct / 100, S = box.style, step = (a, b) => Math.max(0, Math.min(1, (pct - a) / (b - a)));
      S.setProperty('--c', .18 + .82 * step(0, 85)); S.setProperty('--f', .95 * (1 - step(0, 62))); S.setProperty('--r', step(45, 100)); S.setProperty('--s', 1 - step(25, 55)); fill(); if (still) draw(0); if (pct === 100 && was < 100 && box.dataset.ready) burst(); box.dataset.ready = 1;
    }
    size(); new ResizeObserver(size).observe(box); if (!still) { last = performance.now(); run = requestAnimationFrame(tick) }
    return { set };
  }

  /* 還沒有圖的世界，先用霧中的剪影 */
  const ICON = ['', '<path d="M22 74V50a7 7 0 0 1 14 0V40a14 14 0 0 1 28 0v10a7 7 0 0 1 14 0v24zM48 16h4v12h-4zM12 78c8-5 13-5 19 0s12 5 19 0 12-5 19 0 12 5 19 0v8H12z"/>', '<path d="M47 82c2-14 1-20-9-27l3-3 8 5V42h4v13l9-7 3 3c-10 8-11 17-9 31z"/><circle cx="34" cy="44" r="14"/><circle cx="50" cy="33" r="17"/><circle cx="67" cy="44" r="14"/><path d="M14 82h72v4H14z"/>', '<path d="M50 26 82 44H18zM22 48h9v26h-9zM38 48h9v26h-9zM54 48h9v26h-9zM70 48h9v26h-9zM16 76h68v8H16z"/>', '<path d="M20 82V52l8-18 8 18v8h6V42l8-26 8 26v18h6v-8l8-18 8 18v30z"/>', '<path d="M24 82V56h52v26zM26 52a24 24 0 0 1 48 0zM58 34l20-16 5 6-19 16z"/><circle cx="28" cy="26" r="2.500"/><circle cx="44" cy="17" r="2"/>', ''];
  const WORLDS = [['Whispering Forest', 50, 16, '#8ee08a', ''], ['Crystal Ocean', 82, 29, '#5fd4e8', 'radial-gradient(circle at 35% 30%,#d6fbff,#35b7cf 45%,#0c4f7d)'], ['Sakura Valley', 86, 62, '#ffb3d1', 'radial-gradient(circle at 35% 30%,#fff0f7,#f59cc2 45%,#9a74c4)'], ['Golden Desert', 65, 88, '#ffc35e', 'radial-gradient(circle at 35% 30%,#fff1c4,#eca53c 45%,#9c4a24)'], ['Frozen Kingdom', 33, 88, '#bfe8ff', 'radial-gradient(circle at 35% 30%,#fff,#a8dcf6 45%,#7a86cf)'], ['Galaxy of Dreams', 14, 62, '#c08bff', 'radial-gradient(circle at 35% 30%,#ffc1ec,#7b45c9 45%,#1f1560)'], ['Sky Island', 18, 29, '#fff0b8', 'radial-gradient(circle at 35% 30%,#fff,#9dcbf5 45%,#4b7cc9)']];

  /* 開場動畫：約 14 秒，隨時可以跳過。結束或跳過後呼叫 done */
  function intro(done = () => {}) {
    const box = el('div', 'intro'), cap = el('p', 'cap'), skip = el('button', 'skip', 'Skip'), end = el('div', 'end', '<b>Word Puzzle</b><span>The Lost Memories</span>'), go = el('button', 'w-go', 'Begin Your Journey'), back = document.activeElement; let T = [];
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'The story of Word Puzzle'); cap.setAttribute('aria-live', 'polite'); skip.type = go.type = 'button'; end.append(go); end.hidden = true; box.style.setProperty('--img', `url("${A.forest}")`);
    const S = [1, 2, 3, 4, 5].map(n => el('div', `sc s${n}`)), pic = u => { const d = el('div', 'pic', '<i></i>'); d.style.setProperty('--u', `url("${u}")`); return d }, R = Math.random;
    const bits = el('div', 'bits', piece.replace(/<defs>.*<\/defs>/, '').repeat(22)); for (const s of bits.children) { const l = 8 + R() * 84, t = 6 + R() * 24; s.style.cssText = `--l:${l}%;--t:${t}%;--w:${14 + R() * 26}px;--d:${R() * .7}s;--x:${(l - 50) * 1.6}vw;--y:${-20 + R() * 95}vh;--a:${R() * 720 - 360}deg` }
    S[0].append(pic(A.sky), el('div', 'glow')); S[1].append(pic(A.storm), bits, el('div', 'fl')); S[2].append(pic(A.night));
    S[2].insertAdjacentHTML('beforeend', piece.replace('</svg>', `<text x="28.5" y="27.300">${[...'memory'].map((c, n) => `<tspan style="--n:${n}">${c}</tspan>`).join('')}</text></svg>`));
    const pk = el('div', 'pk'), P = piko(); pk.append(P, el('div', 'pz', piece)); S[3].append(el('div', 'bg'), pk);
    const dn = el('div', 'dn'), w7 = el('div', 'w7'); dn.style.setProperty('--u', `url("${A.dawn}")`);
    WORLDS.forEach(([n, l, t, g, bg], i) => { const u = i === 0 ? A.forest : i === 6 ? A.red : '', o = el('div', u ? 'o' : 'o fog', `<i>${u ? '' : `<svg viewBox="0 0 100 100" aria-hidden="true">${ICON[i]}</svg>`}</i>${n}`); o.style.cssText = `left:${l}%;top:${t}%;--l2:${7 + i * 14.3}%;--t2:${[58, 44, 36, 33, 36, 44, 58][i]}%;--n:${i};--g:${g}`; o.firstChild.style.background = u ? `url("${u}") ${i ? '50% 50%/cover' : '60% 12%/170%'}` : bg; w7.append(o) }); S[4].append(dn, w7);
    const TXT = ['Once, every precious memory was kept safe.', 'Until one day, everything shattered.', 'Every piece was sealed by a word.', 'But every word can bring a memory back.', 'Your journey begins here.'];
    const show = n => { S.forEach((s, i) => s.classList.toggle('on', i === n || n === 1 && i === 0)); cap.textContent = TXT[n]; cap.classList.remove('ch'); void cap.offsetWidth; cap.classList.add('ch'); if (n === 3) { P.classList.add('in'); T.push(setTimeout(() => { P.classList.remove('in'); cheer(P) }, 1000)) } };
    const last = () => { cap.hidden = true; skip.hidden = true; end.hidden = false; go.focus({ preventScroll: true }) };
    const close = () => { T.forEach(clearTimeout); document.removeEventListener('keydown', key); box.classList.add('bye'); setTimeout(() => { box.remove(); back?.focus?.({ preventScroll: true }) }, still ? 0 : 600); done() };
    const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') { e.preventDefault(); (end.hidden ? skip : go).focus() } };
    skip.onclick = go.onclick = close; document.addEventListener('keydown', key); box.append(...S, cap, skip, end); document.body.append(box); skip.focus({ preventScroll: true });
    requestAnimationFrame(() => show(0)); [2700, 5300, 8200, 11100].forEach((t, i) => T.push(setTimeout(show, t, i + 1))); T.push(setTimeout(last, 14000));
  }
  return { scene, intro, piko, cheer };
};
