// 題目面板裡慢慢旋轉的水晶（真的 3D，用 canvas 畫），以及設定裡的動畫開關
const Magic = (() => {
  const KEY = 'word-puzzle-motion', calm = matchMedia('(prefers-reduced-motion:reduce)');
  let off = false; try { off = localStorage.getItem(KEY) === '0' } catch {}
  const live = () => !off && !calm.matches, root = document.documentElement, mark = () => root.classList.toggle('still', !live());
  calm.addEventListener?.('change', mark); mark();
  const motion = v => { if (v === undefined) return !off; off = !v; try { localStorage.setItem(KEY, v ? '1' : '0') } catch {} mark() };
  const RAMP = [['#06281f', '#17795a', '#7fe0b4', '#f2fff8'], ['#062436', '#157793', '#86e0e8', '#f4ffff'], ['#3a0f28', '#a73f70', '#f7b3cb', '#fff6fa'], ['#36170a', '#a3561d', '#f0bd72', '#fff7e6'], ['#0f2547', '#3d77b0', '#b8ddf5', '#fbfeff'], ['#1a0f45', '#5c41b0', '#c0a8f7', '#fbf8ff'], ['#2c0a17', '#8a3350', '#e6b0b6', '#fff6f3']].map(a => a.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))));
  const mix = (r, t) => { t = Math.max(0, Math.min(.999, t)) * 3; const i = t | 0, f = t - i; return r[i].map((v, k) => Math.round(v + (r[i + 1][k] - v) * f)) };
  function crystal(cv) {
    const x = cv.getContext('2d'), N = 6, V = [[0, -1.62, 0], [0, 1.72, 0]], F = []; let tone = 0, run = 0, t = .4, last = 0;
    for (const [y, r] of [[-.78, .78], [.5, .86]]) for (let i = 0; i < N; i++) { const a = i / N * 6.2832; V.push([Math.cos(a) * r, y, Math.sin(a) * r]) }
    for (let i = 0; i < N; i++) { const a = 2 + i, b = 2 + (i + 1) % N, c = a + N, d = b + N; F.push([0, a, b], [a, c, d, b], [1, d, c]) }
    const size = () => { const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (w && cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) } return d };
    function draw() {
      const d = size(), w = cv.width / d, h = cv.height / d, s = h * .215, cy = h * .5 + Math.sin(t * 1.3) * h * .028, a = t * .55, C = Math.cos(a), S = Math.sin(a), tl = .16; if (!w) return;
      x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
      const [r, g, b] = RAMP[tone][2], halo = x.createRadialGradient(w / 2, cy, 0, w / 2, cy, h * .5), k = .5 + .12 * Math.sin(t * 1.9); halo.addColorStop(0, `rgba(${r},${g},${b},${k})`); halo.addColorStop(.45, `rgba(${r},${g},${b},${k * .38})`); halo.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = halo; x.fillRect(0, 0, w, h);
      x.fillStyle = `rgba(40,24,8,${.2 - .04 * Math.sin(t * 1.3)})`; x.beginPath(); x.ellipse(w / 2, h * .955, h * .15, h * .022, 0, 0, 7); x.fill();
      const P = V.map(([X, Y, Z]) => { const u = X * C + Z * S, v = Z * C - X * S, y = Y * Math.cos(tl) - v * Math.sin(tl), z = v * Math.cos(tl) + Y * Math.sin(tl), p = 1 / (1 - z * .09); return [w / 2 + u * s * p, cy + y * s * p, z, u, y] });
      const fs = F.map(f => { const q = f.map(i => P[i]), A = q[0], B = q[1], D = q[2], n = [(B[4] - A[4]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[4] - A[4]), (B[2] - A[2]) * (D[3] - A[3]) - (B[3] - A[3]) * (D[2] - A[2]), (B[3] - A[3]) * (D[4] - A[4]) - (B[4] - A[4]) * (D[3] - A[3])], l = Math.hypot(...n); let m = n.map(v => v / l); const c = q.reduce((o, p) => [o[0] + p[3], o[1] + p[4], o[2] + p[2]], [0, 0, 0]); if (m[0] * c[0] + m[1] * (c[1]) * .4 + m[2] * c[2] < 0) m = m.map(v => -v); return { q, m } });
      for (const front of [false, true]) for (const { q, m } of fs) {
        if (m[2] > 0 !== front) continue; const lit = m[0] * -.5 + m[1] * -.55 + m[2] * .62, sp = Math.max(0, lit) ** 9, L = front ? .34 + .36 * lit + .5 * sp : .16 + .5 * Math.abs(lit), ys = q.map(p => p[1]), G = x.createLinearGradient(q[0][0], Math.min(...ys), q[2][0], Math.max(...ys)), o = front ? .8 : 1;
        G.addColorStop(0, `rgba(${mix(RAMP[tone], L + .2)},${o})`); G.addColorStop(.55, `rgba(${mix(RAMP[tone], L)},${o})`); G.addColorStop(1, `rgba(${mix(RAMP[tone], L - .13)},${o})`);
        x.beginPath(); q.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.fillStyle = G; x.fill(); x.lineJoin = 'round'; x.lineWidth = front ? 1.6 : .8; x.strokeStyle = front ? `rgba(255,255,255,${.45 + sp * .5})` : 'rgba(255,255,255,.22)'; x.stroke();
      }
      for (let i = 0; i < 16; i++) { const q = (t * (.07 + i % 4 * .022) + i * .618) % 1, an = i * 2.4 + t * (.35 + i % 3 * .12), R = h * (.2 + i % 5 * .05), X = w / 2 + Math.cos(an) * R, Y = h * (.92 - q * .8) + Math.sin(an) * 7, o = Math.sin(q * Math.PI) * (.55 + .45 * Math.sin(t * 3 + i)), z = 2 + i % 3; if (o <= .02) continue; const gg = x.createRadialGradient(X, Y, 0, X, Y, z * 2.6); gg.addColorStop(0, `rgba(255,248,205,${o})`); gg.addColorStop(.35, `rgba(240,184,72,${o * .85})`); gg.addColorStop(1, 'rgba(233,170,60,0)'); x.fillStyle = gg; x.beginPath(); x.arc(X, Y, z * 2.6, 0, 7); x.fill() }
    }
    const tick = n => { run = 0; if (!cv.clientWidth) return; t += Math.min(.05, (n - last) / 1000); last = n; draw(); if (live()) run = requestAnimationFrame(tick) };
    const go = () => { if (!run && cv.clientWidth) { last = performance.now(); run = requestAnimationFrame(tick) } };
    new ResizeObserver(go).observe(cv); return { tone: i => { tone = RAMP[i] ? i : 0; go() }, go };
  }
  return { crystal, motion, live };
})();
