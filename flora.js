// My path 兩側的手繪圖案。全部用程式畫線條，沒有用任何外部圖片。
const Flora = (() => {
  let seed = 7; const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (a - b) * (seed / 2147483647) };
  const f = n => Math.round(n * 10) / 10, line = (d, w = 1.6) => `<path d="${d}" stroke-width="${w}"/>`, dot = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" class="f"/>`;
  const at = (x, y, a, l) => [x + Math.cos(a) * l, y + Math.sin(a) * l], UP = -Math.PI / 2;
  // 曲線上的點和方向
  const bez = (p, t) => { const u = 1 - t, q = k => u * u * p[0][k] + 2 * u * t * p[1][k] + t * t * p[2][k], d = k => 2 * u * (p[1][k] - p[0][k]) + 2 * t * (p[2][k] - p[1][k]); return [q(0), q(1), Math.atan2(d(1), d(0))] };
  const curve = p => `M${f(p[0][0])} ${f(p[0][1])}Q${f(p[1][0])} ${f(p[1][1])} ${f(p[2][0])} ${f(p[2][1])}`;
  function head(x, y, a, r) {                 // 繖形花：放射的細枝，末端一小簇花
    let o = '', n = 9; for (let i = 0; i < n; i++) { const b = a + (i / (n - 1) - .5) * 2.3, l = r * (1 - .22 * Math.abs(i / (n - 1) - .5) * 2) * rnd(1.05, .92), [X, Y] = at(x, y, b, l); o += line(`M${f(x)} ${f(y)}Q${f(x + (X - x) * .4)} ${f(y + (Y - y) * .62)} ${f(X)} ${f(Y)}`, 1.1); for (let k = 0; k < 5; k++) { const [u, v] = at(X, Y, b + (k - 2) * .55, r * .17); o += line(`M${f(X)} ${f(Y)}L${f(u)} ${f(v)}`, .8) + dot(u, v, r * rnd(.05, .032)) } } return o;
  }
  const leaf = (x, y, a, l, w) => { const [X, Y] = at(x, y, a, l), [p, q] = at(x, y, a - w, l * .55), [r, s] = at(x, y, a + w, l * .55); return line(`M${f(x)} ${f(y)}Q${f(p)} ${f(q)} ${f(X)} ${f(Y)}Q${f(r)} ${f(s)} ${f(x)} ${f(y)}M${f(x)} ${f(y)}L${f(X)} ${f(Y)}`, 1.1) };
  const DRAW = {
    parsley() { const p = [[90, 400], [130, 230], [96, 70]]; let o = line(curve(p), 2.4) + head(96, 70, UP, 58); for (const [t, s, l] of [[.3, 1, 120], [.48, -1, 105], [.68, 1, 74]]) { const [x, y] = bez(p, t), [X, Y] = at(x, y, UP + s * .62, l), q = [[x, y], [x + s * l * .18, y - l * .5], [X, Y]]; o += line(curve(q), 1.7) + head(X, Y, UP + s * .35, 34) + leaf(x, y, UP - s * 1.1, 34, .5) } return o },
    fern() { const p = [[60, 400], [70, 190], [150, 30]]; let o = line(curve(p), 2); for (let i = 2; i < 24; i++) { const t = i / 24, [x, y, a] = bez(p, t), l = 66 * Math.sin(Math.PI * Math.min(1, t * .86 + .16)) + 4; for (const s of [-1, 1]) o += leaf(x, y, a + s * 1.12, l, .2) } return o },
    feather() { const p = [[50, 390], [80, 210], [160, 20]]; let o = line(curve(p), 2.4), L = '', R = ''; for (let i = 0; i <= 46; i++) { const t = .2 + i / 46 * .8, [x, y, a] = bez(p, t), l = 48 * Math.pow(Math.sin(Math.PI * Math.min(1, (t - .2) / .8 * .93 + .07)), .7); if ([13, 14, 29].includes(i)) continue; for (const s of [-1, 1]) { const [X, Y] = at(x, y, a + s * .62, l * (s > 0 ? 1 : .8)), [u, v] = at(x, y, a + s * .95, l * .5); o += line(`M${f(x)} ${f(y)}Q${f(u)} ${f(v)} ${f(X)} ${f(Y)}`, .9) } } return o },
    branch() { const p = [[40, 400], [130, 250], [110, 30]]; let o = line(curve(p), 2.2); for (let i = 1; i < 11; i++) { const [x, y, a] = bez(p, i / 11), s = i % 2 ? 1 : -1; o += leaf(x, y, a + s * .85, 62 - i * 2.4, .42) } return o + leaf(110, 30, UP, 34, .4) },
    butterfly() { let o = line('M100 150C97 180 97 205 100 232C103 205 103 180 100 150M100 150C92 130 84 122 74 118M100 150C108 130 116 122 126 118', 1.8); for (const s of [1, -1]) { const X = x => f(100 + s * x), c = (...a) => a.map((v, i) => i % 2 ? v : X(v)).join(' '); o += line(`M${c(2, 166)}C${c(30, 100, 88, 92, 94, 122)}C${c(98, 160, 60, 188, 2, 184)}M${c(2, 188)}C${c(46, 184, 76, 206, 66, 236)}C${c(56, 266, 22, 250, 2, 210)}`, 1.6) + [[70, 108], [88, 126], [80, 152], [54, 172]].map(e => line(`M${c(3, 172)}Q${c(34, 140, ...e)}`, .8)).join('') + [[60, 212], [56, 240], [32, 242]].map(e => line(`M${c(3, 194)}L${c(...e)}`, .8)).join('') + dot(+X(76), 130, 5) + dot(+X(50), 226, 4) } return o },
    mushroom() { let o = ''; for (const [x, y, k] of [[86, 250, 1], [142, 316, .6]]) { const q = v => f(v * k); o += line(`M${x - q(58)} ${y}C${x - q(54)} ${y - q(78)} ${x + q(54)} ${y - q(78)} ${x + q(58)} ${y}Q${x} ${y + q(20)} ${x - q(58)} ${y}M${x - q(10)} ${y + q(9)}C${x - q(8)} ${y + q(60)} ${x - q(14)} ${y + q(90)} ${x - q(18)} ${y + q(120)}M${x + q(10)} ${y + q(9)}C${x + q(8)} ${y + q(60)} ${x + q(14)} ${y + q(90)} ${x + q(18)} ${y + q(120)}`, 1.8); for (let i = -4; i < 5; i++) o += line(`M${x + q(i * 12)} ${f(y + q(8 - Math.abs(i) * 1.2))}L${x + q(i * 3)} ${y + q(18)}`, .8); o += dot(x - q(20), y - q(30), 5 * k) + dot(x + q(16), y - q(38), 4 * k) + dot(x + q(34), y - q(16), 3 * k) } return o + line('M30 372Q100 356 184 374', 1.2) },
    shell() { let d = '', o = ''; const r = a => 4.2 * Math.exp(.176 * a); for (let a = 0; a <= 18.2; a += .2) { const [x, y] = at(104, 220, a, r(a)); d += (a ? 'L' : 'M') + f(x) + ' ' + f(y) } for (let a = 7; a < 18.2; a += .42) { const [x, y] = at(104, 220, a, r(a)), [X, Y] = at(104, 220, a - .25, r(a - 6.283)), [u, v] = at(104, 220, a - .32, (r(a) + r(a - 6.283)) / 2); o += line(`M${f(x)} ${f(y)}Q${f(u)} ${f(v)} ${f(X)} ${f(Y)}`, .9) } return line(d, 1.9) + o },
    helix() { let a = '', b = '', o = ''; for (let i = 0; i <= 60; i++) { const y = 30 + i * 5.8, x = Math.sin(i / 7.6) * 40; a += (i ? 'L' : 'M') + f(100 + x) + ' ' + f(y); b += (i ? 'L' : 'M') + f(100 - x) + ' ' + f(y); if (i % 3 === 1 && Math.abs(x) > 9) o += line(`M${f(100 + x)} ${f(y)}L${f(100 - x)} ${f(y)}`, .9) + dot(100 + x, y, 2.6) + dot(100 - x, y, 2.6) } return line(a, 1.8) + line(b, 1.8) + o },
    moon() { let o = ''; [[40, 1], [100, .5], [168, 0], [236, -.5], [304, -1]].forEach(([y, k], i) => { const r = i === 2 ? 34 : 24, Y = y + 30; o += `<circle cx="100" cy="${Y}" r="${r}" stroke-width="1.5"/>`; if (k) o += line(`M100 ${Y - r}A${f(r * Math.abs(k) * .8 + 2)} ${r} 0 0 ${k > 0 ? 1 : 0} 100 ${Y + r}`, 1.1) + [0, 1, 2, 3, 4].map(j => { const v = (j - 2) * r * .34, w = Math.sqrt(r * r - v * v); return line(`M${f(100 - Math.sign(k) * w)} ${f(Y + v)}L${f(100 - Math.sign(k) * 3)} ${f(Y + v)}`, .7) }).join(''); else o += dot(90, Y - 8, 5) + dot(110, Y + 6, 7) + dot(94, Y + 14, 3) }); return o },
    stars() { const s = [[40, 60], [88, 104], [72, 170], [134, 206], [168, 150], [120, 290], [60, 330], [150, 356]]; let o = line('M40 60L88 104L72 170L134 206L168 150L88 104M134 206L120 290L60 330M120 290L150 356', .9); for (const [x, y] of s) { const r = rnd(9, 6); o += dot(x, y, 2.6) + line(`M${x} ${f(y - r)}V${f(y + r)}M${f(x - r)} ${y}H${f(x + r)}`, .9) } for (let i = 0; i < 16; i++) o += dot(rnd(190, 10), rnd(390, 20), rnd(1.6, .8)); return o },
    planet() { let o = `<circle cx="100" cy="200" r="38" stroke-width="1.8"/>`; for (const [x, y, k] of [[78, 26, 1.2], [90, 32, 1], [66, 20, .8]]) o += `<ellipse cx="100" cy="200" rx="${x}" ry="${y}" transform="rotate(-20 100 200)" stroke-width="${k}"/>`; for (let i = 0; i < 6; i++) o += line(`M${f(100 - Math.sqrt(1444 - (i * 10 - 25) ** 2) * .96)} ${175 + i * 10}Q100 ${181 + i * 10} ${f(100 + Math.sqrt(1444 - (i * 10 - 25) ** 2) * .96)} ${175 + i * 10}`, .7); for (let i = 0; i < 12; i++) o += dot(rnd(195, 5), rnd(1) < .5 ? rnd(140, 40) : rnd(370, 260), rnd(1.8, .9)); return o },
  };
  const ZONE = [['parsley', 'butterfly', 'branch', 'parsley', 'shell'], ['fern', 'feather', 'mushroom', 'branch', 'feather', 'helix'], ['moon', 'feather', 'stars', 'planet', 'parsley', 'stars'], ['branch', 'feather', 'shell', 'parsley', 'helix']];
  const TINT = ['#340f1a', '#1e2723', '#141a31', '#33210f'];
  let made = '', last = '';
  function draw(box, path) {                  // box = 整頁，path = 中間的路。畫面寬度或長度改變才重畫
    const W = box.clientWidth, H = path.offsetTop + path.offsetHeight; if (!W || !H) return; const tops = [...path.querySelectorAll('section')].map(s => s.offsetTop), key = [W, H, ...tops].join(); if (key === last) return; last = key;
    defs();
    seed = 11; const wide = W > 900, size = wide ? 1.05 : .8, col = Math.max(74, Math.min(330, (W - 400) / 2)); let back = '', front = '';
    const zone = y => Math.max(0, tops.findLastIndex(t => y >= t - 60)), n = [0, 0, 0, 0];
    for (const side of [0, 1]) for (let y = side ? 150 : 30, i = 0; y < H - 120; y += 330 * size, i++) {
      const z = zone(y + 150), k = ZONE[z][n[z]++ % ZONE[z].length], x = side ? W - col * rnd(.62, .5) : col * rnd(.62, .5), a = rnd(9, -9), m = side ? -1 : 1;
      front += `<use href="#fl-${k}" transform="translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${f(m * size * 10) / 10} ${size}) translate(-100 0)"/>`;
      const b = ['parsley', 'fern', 'stars', 'branch'][z]; back += `<use href="#fl-${b}" transform="translate(${f(side ? W - col * rnd(.95, .1) : col * rnd(.95, .1))} ${f(y + 120)}) rotate(${f(rnd(16, -16))}) scale(${f(-m * size * 14) / 10} ${size * 1.4}) translate(-100 0)"/>`;
    }
    let e = document.getElementById('flora'); if (!e) { e = document.createElement('div'); e.id = 'flora'; e.setAttribute('aria-hidden', 'true'); box.prepend(e) }
    const g = tops.map((t, i) => i ? `${TINT[i - 1]} ${t - 420}px,${TINT[i]} ${t + 260}px` : `${TINT[0]} 0`).join(',') + `,${TINT[tops.length - 1]} ${H - 260}px,#340f1a ${H}px`;
    e.style.background = `linear-gradient(${g})`; e.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g class="bk">${back}</g><g class="fr">${front}</g></svg>`;
  }
  // 圖案的定義整頁共用一份
  function defs() { if (made) return; made = Object.entries(DRAW).map(([k, d]) => `<g id="fl-${k}">${d()}</g>`).join(''); const s = document.createElement('div'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; s.innerHTML = `<svg width="0" height="0"><defs>${made}</defs></svg>`; document.body.append(s) }
  const KIND = { game: ['feather', 'parsley', 'fern', 'butterfly', 'feather', 'branch', 'shell'], duel: ['feather', 'branch', 'parsley', 'fern', 'feather', 'planet'] }, seen = {};
  // 一般頁面的背景：從 after 那個區塊的下緣開始，越往下越明顯
  function strip(host, after, kind) {
    const W = document.documentElement.clientWidth, top = after ? after.offsetTop - host.offsetTop * (after.offsetParent !== host) + after.offsetHeight : 0, foot = [...document.querySelectorAll('footer')].pop(), gap = foot ? Math.max(0, Math.round(foot.getBoundingClientRect().top - host.getBoundingClientRect().bottom)) : 0, H = host.offsetHeight - top + gap; if (!W || H < 80) return;
    const h = Math.ceil(H / 120) * 120, key = [W, h].join(); let e = host.querySelector(':scope>.flo'); if (!e) { e = document.createElement('div'); e.className = 'flo'; e.setAttribute('aria-hidden', 'true'); host.prepend(e) }
    e.style.width = W + 'px'; e.style.height = H + 'px'; e.style.bottom = -gap + 'px'; if (seen[kind] === key) return; seen[kind] = key; defs(); seed = 23;
    const size = W > 900 ? 1 : .78, col = Math.max(70, Math.min(420, (W - 560) / 2)), K = KIND[kind], fade = Math.min(420, h * .5); let back = '', front = '', n = 0;
    for (const side of [0, 1]) for (let y = side ? 110 : 10; y < h - 40; y += 320 * size) {
      const m = side ? -1 : 1, p = v => side ? W - v : v, xs = col > 260 ? [col * .22, col * .72] : [col * .55];
      xs.forEach((x, i) => { front += `<use href="#fl-${K[n++ % K.length]}" transform="translate(${f(p(x))} ${f(y + i * 130)}) rotate(${f(rnd(12, -12))}) scale(${f(m * size * 10) / 10} ${size}) translate(-100 0)"/>` });
      back += `<use href="#fl-${n % 2 ? 'fern' : 'parsley'}" transform="translate(${f(p(col * rnd(.9, .1)))} ${f(y + 60)}) rotate(${f(rnd(16, -16))}) scale(${f(-m * size * 14) / 10} ${size * 1.4}) translate(-100 0)"/>`;
    }
    const g = after ? `linear-gradient(#0000,#000 ${fade}px)` : `linear-gradient(#0006,#000 ${fade}px)`; e.style.maskImage = e.style.webkitMaskImage = g; e.innerHTML = `<svg width="${W}" height="${h}" viewBox="0 0 ${W} ${h}"><g class="bk">${back}</g><g class="fr">${front}</g></svg>`;
  }
  return { draw, strip };
})();
