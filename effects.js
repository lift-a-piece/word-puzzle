// 特效：答對一塊碎成金粉、完成整張噴彩帶，以及可以開關的鈴聲和稱讚（預設開啟）
const Effects = (() => {
  const KEY = 'word-puzzle-sound', GOLD = ['#f4e3bd', '#e6c98a', '#d3a955', '#fff6de'], PARTY = ['#a3182f', '#d3a955', '#f4e3bd', '#fbf7f3', '#d9a5a0', '#6b1a30'];
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), R = (a, b) => a + Math.random() * (b - a), any = a => a[Math.random() * a.length | 0];
  // 商店的外框：碎片改成花瓣、藍色火花、小星星
  const SKIN = { fsakura: ['#ffb7cf', '#ff8fb3', '#ffe3ec', '#f26d9a'], fstorm: ['#bff0ff', '#6fd0ff', '#ffffff', '#fff3a8'], fstars: ['#ffd970', '#ffffff', '#c9b3ff', '#ffe9a8'] }; let skin = '';
  let cv = null, cx, bits = [], raf = 0, last = 0, sy = 0;

  function clear() { cancelAnimationFrame(raf); raf = 0; bits = []; cv?.remove(); cv = null }
  function run() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true');
    const d = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; cx = cv.getContext('2d'); cx.scale(d, d);
    (document.querySelector('#star[open]') || document.body).append(cv); last = performance.now(); sy = scrollY; raf = requestAnimationFrame(frame);
  }
  function frame(t) {
    const s = Math.min((t - last) / 1000, .05); last = t; const dy = sy - scrollY; sy = scrollY;
    cx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => {
      if (b.wait > 0) { b.wait -= s; b.y += dy; if (b.wait > 0 && !b.show) return true }
      else { b.age += s; b.vy += b.g * s; const k = Math.exp(-b.drag * s); b.vx *= k; b.vy *= k; b.x += b.vx * s; b.y += b.vy * s + dy; b.a += b.spin * s }
      if (b.age >= b.life || b.y > innerHeight + 40 && b.vy > 0) return false;
      cx.globalAlpha = Math.min(1, (b.life - b.age) / (b.life * .45)); cx.fillStyle = b.c;
      if (b.to) { const q = b.age / b.life, u = q * q * (3 - 2 * q), v = 1 - u; b.x = v * v * b.x0 + 2 * v * u * b.cx + u * u * b.to[0]; b.y = v * v * b.y0 + 2 * v * u * b.cy + u * u * b.to[1]; cx.globalAlpha = q > .9 ? (1 - q) * 10 : 1; cx.beginPath(); cx.arc(b.x, b.y, b.r * 2.4, 0, 7); cx.globalAlpha *= .25; cx.fill(); cx.globalAlpha *= 4; cx.beginPath(); cx.arc(b.x, b.y, b.r, 0, 7); cx.fill() }
      else if (b.k) { cx.save(); cx.translate(b.x, b.y); cx.rotate(b.a); cx.beginPath(); const r = b.r; if (b.k === 'fsakura') { cx.scale(1, .45 + .55 * Math.abs(Math.cos(b.a))); cx.ellipse(0, 0, r, r * .6, 0, 0, 7) } else if (b.k === 'fstars') for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .45 : r; cx.lineTo(q * Math.sin(i * .6283), -q * Math.cos(i * .6283)) } else { cx.moveTo(-r * .3, -r * 1.3); cx.lineTo(r * .6, -r * .2); cx.lineTo(0, 0); cx.lineTo(r * .3, r * 1.3); cx.lineTo(-r * .6, r * .2); cx.lineTo(0, 0) } cx.fill(); cx.restore() }
      else if (b.w) { cx.save(); cx.translate(b.x + Math.sin(b.a) * 6, b.y); cx.rotate(b.a * .6); cx.scale(1, Math.cos(b.a * 1.7)); cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); cx.restore() }
      else { cx.beginPath(); cx.arc(b.x, b.y, b.r, 0, 7); cx.fill() }
      return true;
    });
    if (bits.length) raf = requestAnimationFrame(frame); else clear();
  }
  // 在拼圖片的形狀裡取點，由左到右散開
  function dust(path) {
    if (calm.matches || !path?.getScreenCTM) return; const m = path.getScreenCTM(); if (!m) return; run();
    const q = path.getBBox(), p = path.ownerSVGElement.createSVGPoint(), own = path.getAttribute('fill');
    for (let i = 0, n = 0; i < 700 && n < (skin ? 110 : 260); i++) {
      p.x = R(q.x, q.x + q.width); p.y = R(q.y, q.y + q.height); if (path.isPointInFill && !path.isPointInFill(p)) continue; n++;
      const o = p.matrixTransform(m), f = (p.x - q.x) / q.width;
      if (skin) { bits.push({ k: skin, x: o.x, y: o.y, vx: R(-50, 70), vy: R(-120, 10), g: skin === 'fstorm' ? 190 : 75, drag: 1.1, r: R(4, 8.5), c: any(SKIN[skin]), a: R(0, 6), spin: R(-5, 5), age: 0, life: R(.8, 1.5), wait: f * .25 }); continue }
      bits.push({ x: o.x, y: o.y, vx: R(-14, 46), vy: R(-62, 6), g: 58, drag: 1.1, r: R(.7, 2.5), c: Math.random() < .22 ? own : any(GOLD), a: 0, spin: 0, age: 0, life: R(.5, 1.05), wait: f * .28, show: true });
    }
  }
  function party() {
    if (calm.matches) return; run(); const w = innerWidth, h = innerHeight, n = w < 700 ? 75 : 120;
    for (const side of [0, 1]) for (let i = 0; i < n; i++) {
      const up = R(.75, 1.35) * Math.sqrt(h) * 46, long = Math.random() < .3;
      bits.push({ x: side ? w + 8 : -8, y: h * R(.62, .78), vx: (side ? -1 : 1) * R(.15, 1.25) * Math.min(w, 1100), vy: -up, g: 760, drag: 1.25, w: long ? R(4, 6) : R(7, 11), h: long ? R(18, 28) : R(7, 12), c: any(PARTY), a: R(0, 6), spin: R(-8, 8), age: 0, life: R(2.6, 4), wait: R(0, .45) });
    }
  }

  // 光粒沿著弧線飛進進度條
  function fly(path, goal) {
    if (calm.matches || !path?.getBoundingClientRect || !goal) return; const a = path.getBoundingClientRect(), b = goal.getBoundingClientRect(); if (b.bottom < 0 || !b.width) return; run();
    for (let i = 0; i < 16; i++) { const x = a.left + a.width * R(.25, .75), y = a.top + a.height * R(.25, .75); bits.push({ x, y, x0: x, y0: y, to: [b.left + b.width * R(.1, .9), b.top + b.height / 2], cx: x + R(-130, 130), cy: y - R(30, 170), r: R(2, 4), c: any(i % 3 ? GOLD : ['#8be8be', '#d9ffee']), vx: 0, vy: 0, g: 0, drag: 0, a: 0, spin: 0, age: 0, life: R(.55, .8), wait: R(.18, .34) }) }
    setTimeout(() => { goal.classList.add('hit'); setTimeout(() => goal.classList.remove('hit'), 600) }, 760);
  }

  // 超級彩蛋：彩帶加上連續的金色煙火
  function fireworks() {
    if (calm.matches) return; run(); const w = innerWidth, h = innerHeight, small = w < 700;
    for (let k = 0; k < (small ? 9 : 13); k++) {
      const x = R(.08, .92) * w, y = R(.08, .5) * h, wait = .2 + k * .55, power = R(170, small ? 300 : 430), c = [GOLD, PARTY][k % 2];
      for (let i = 0, n = small ? 46 : 70; i < n; i++) { const a = R(0, 6.283), v = power * Math.sqrt(R(.15, 1)); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 120, drag: 1.5, r: R(1.2, 3), c: any(c), a: 0, spin: 0, age: 0, life: R(1.1, 2), wait }) }
    }
  }
  let ac = null, on = true; try { on = localStorage.getItem(KEY) !== '0' } catch {}
  function notes(list) {
    if (!on) return;
    try {
      ac ??= new (self.AudioContext || self.webkitAudioContext)(); if (ac.state !== 'running') ac.resume();
      for (const [f, at, len, vol] of list) for (const [k, v] of [[1, 1], [2.76, .22]]) {      // 2.76 倍的泛音讓聲音像小鈴
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + .02 + at; o.frequency.value = f * k;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len / k ** .5);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .05);
      }
    } catch {}
  }
  /* 語音和按鈕聲：先解碼放在記憶體，用 Web Audio 播，可以和背景音樂（<audio>）同時出聲，也不會慢半拍 */
  const buf = {}, busy = {}; let list = [], plain = null, until = 0;
  const load = f => busy[f] ??= fetch(`voice/${f}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).then(b => ac.decodeAudioData(b)).then(b => { buf[f] = b }).catch(() => { setTimeout(() => { delete busy[f] }, 9e3) });
  const ready = l => { list = l; if (ac && on) list.forEach(load) };
  // 手機要在點畫面的當下叫醒聲音
  function unlock() { if (!on) return; try { ac ??= new (self.AudioContext || self.webkitAudioContext)(); if (ac.state !== 'running') ac.resume()?.catch?.(() => {}); list.forEach(load) } catch {} }
  function sample(f) {
    if (!on) return; const b = buf[f];
    if (b && ac?.state === 'running') { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = .9; s.connect(g).connect(ac.destination); s.start(); until = performance.now() + b.duration * 1000; return s }
    plain ??= new Audio(); plain.src = `voice/${f}.mp3`; plain.play().catch(() => {}); until = performance.now() + 2200;      // 還沒載好時的備案
  }
  const talking = () => on && performance.now() < until;
  // 按鈕聲：很短的「啵」
  function tap() {
    if (!on || ac?.state !== 'running') return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(980, t + .05); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.2, t + .005); g.gain.exponentialRampToValueAtTime(.0005, t + .1); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .12); taps++;
  }
  let taps = 0;
  for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, unlock, { capture: true, passive: true });
  addEventListener('click', e => { const b = e.target.closest?.('button,a[href],summary,select,[role=button],[role=tab],label.file,input[type=checkbox]'); if (b && !b.disabled && !b.closest('.gw,#ar-s')) ac?.state === 'running' ? tap() : ac?.resume?.().then(tap, () => {}) }, { capture: true, passive: true });      // 小遊戲的畫面有自己的聲音
  const ding = () => notes([[1047, 0, .5, .11], [1568, .09, .7, .09]]);
  const fanfare = () => notes([[784, 0, .5, .1], [1047, .12, .5, .1], [1319, .24, .6, .1], [1568, .38, 1.5, .11], [1047, .38, 1.5, .06]]);
  const grand = () => notes([[523, 0, .6, .09], [659, .14, .6, .09], [784, .28, .6, .1], [1047, .42, 1, .11], [784, .95, .5, .08], [1047, 1.1, .5, .1], [1319, 1.25, .6, .1], [1568, 1.4, .8, .1], [2093, 1.6, 2.2, .1], [1047, 1.6, 2.2, .07], [1319, 1.6, 2.2, .06]]);
  function button(b) {
    const draw = () => { b.textContent = 'Sound: ' + (on ? 'on' : 'off'); b.classList.toggle('mute', !on); b.title = b.textContent }; draw();
    b.onclick = () => { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0') } catch {} draw(); if (on) ding(); else { ac?.close(); ac = null } };
  }
  /* 信裡的笑聲：用程式合成的「哈哈哈」，每次換一種聲音。和鈴聲分開開關，預設開啟 */
  const LAUGH = 'word-puzzle-laugh'; let fun = true, turn = Math.random() * 3 | 0; try { fun = localStorage.getItem(LAUGH) !== '0' } catch {}
  function ha(x, out, t, f0, len, vol, size) {      // 一聲「哈」：氣音，再加上嘴型共鳴的聲帶音
    const g = x.createGain(), o = x.createOscillator(), n = x.createBufferSource(), ng = x.createGain(), b = x.createBuffer(1, x.sampleRate * .09 | 0, x.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 1.18, t); o.frequency.exponentialRampToValueAtTime(f0 * .82, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .025); g.gain.setValueAtTime(vol, t + len * .45); g.gain.exponentialRampToValueAtTime(.0005, t + len);
    n.buffer = b; ng.gain.setValueAtTime(vol * .5, t - .04); ng.gain.linearRampToValueAtTime(.0001, t + .05);
    for (const [f, q, v] of [[820, 5, 1], [1250, 7, .7], [2700, 9, .28]]) { const p = x.createBiquadFilter(), pg = x.createGain(); p.type = 'bandpass'; p.frequency.value = f * size; p.Q.value = q; pg.gain.value = v * 2.4; g.connect(p); ng.connect(p); p.connect(pg).connect(out) }
    o.connect(g); n.connect(ng); o.start(t); o.stop(t + len + .02); n.start(t - .04);
  }
  function chuckle(x, at, kind) {
    const out = x.createGain(), c = x.createDynamicsCompressor(); out.gain.value = .5; out.connect(c).connect(x.destination);
    const o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(180, at); o.frequency.exponentialRampToValueAtTime(900, at + .13); g.gain.setValueAtTime(.22, at); g.gain.exponentialRampToValueAtTime(.0005, at + .16); o.connect(g).connect(out); o.start(at); o.stop(at + .18);      // 「啵」一聲跳出來
    const who = [[[210, 1, .15, 7, 0], [330, 1.16, .135, 8, .1], [150, .9, .17, 6, .16]], [[520, 1.35, .1, 11, 0], [610, 1.45, .095, 10, .22]], [[118, .82, .21, 5, 0], [290, 1.1, .14, 7, .3]]][kind % 3];
    for (const [f, size, gap, n, late] of who) for (let i = 0; i < n; i++) ha(x, out, at + .15 + late + i * gap * R(.95, 1.05), f * (1 + .16 * Math.sin(Math.min(i, 3) * .8)) * (1 - i * .035) * R(.97, 1.03), gap * .8, .5 * (1 - i / n * .55) / who.length ** .5, size);
  }
  function wake() { if (!fun) return; try { ac ??= new (self.AudioContext || self.webkitAudioContext)(); if (ac.state !== 'running') ac.resume() } catch {} }
  function laugh() { if (!fun) return; try { wake(); if (ac.state === 'running') chuckle(ac, ac.currentTime + .01, turn++) } catch {} }
  function laughs(b) { const draw = () => { b.textContent = 'Laughs: ' + (fun ? 'on' : 'off') }; draw(); b.onclick = () => { fun = !fun; try { localStorage.setItem(LAUGH, fun ? '1' : '0') } catch {} draw(); if (!fun) { ac?.close(); ac = null } else laugh() }; return b }
  addEventListener('resize', clear);
  const beep = k => notes(k === 'bad' ? [[196, 0, .25, .1], [147, .1, .35, .1]] : k === 'good' ? [[1319, 0, .25, .08]] : [[523, 0, .12, .07]]);      // 小遊戲的短音
  return { on: () => on, sample, ready, talking, taps: () => taps, beep, skin: k => { skin = SKIN[k] ? k : '' }, fly, laugh, laughs, wake, chuckle, piece(path) { dust(path); ding() }, done(path) { dust(path); party(); fanfare() }, grand() { party(); fireworks(); grand() }, clear, button };
})();
