// 鬧鬼校園：My path 的地圖。每完成一張拼圖（重玩也算）就趕走一隻鬼；12 隻趕完拿徽章，第二輪換成厲鬼，再趕完 12 隻就永遠天亮。
// 進度由完成的張數算出來，這裡只另外記「看過哪些動畫和徽章」
const Campus = (() => {
  const W = 1404, H = 1120, N = 12, url = n => `world/${n}.webp`;
  // [亮起來的範圍, 圓圈 x, y, 名字, [鬼 x, y, 大小], 哪一隻鬼, 左右翻]
  const P = [['104,838 272,838 276,1040 100,1040', 292, 965, 'The Night Library', [188, 885, 84], 1, 0], ['20,552 98,552 98,632 277,632 277,832 20,832', 300, 790, 'The Whispering Rooms', [155, 690, 92], 0, 0], ['140,498 276,498 276,626 140,626', 215, 640, 'The Silent Studio', [205, 545, 78], 2, 1], ['104,150 264,150 240,285 235,490 100,490', 168, 440, 'The Lost Courts', [180, 235, 86], 0, 1], ['286,122 344,122 344,270 330,500 245,500 245,270', 357, 350, 'The Echo Wing', [298, 330, 78], 4, 0], ['384,340 497,340 497,580 380,580', 438, 455, 'The Blue Nets', [436, 548, 82], 3, 1], ['378,210 760,210 760,305 378,305', 510, 262, 'Midnight Hoops', [690, 258, 80], 3, 0], ['375,66 804,66 804,208 375,208', 660, 207, 'The Lattice House', [500, 130, 88], 2, 0], ['832,56 1218,56 1218,285 832,285', 1026, 292, 'The Ghost Theatre', [1000, 140, 112], 0, 1], ['488,304 1212,304 1212,636 488,636', 850, 465, 'The Phantom Track', [1000, 440, 120], 4, 0], ['1222,238 1300,238 1380,545 1378,705 1290,705', 1215, 450, 'The Long Corridor', [1300, 385, 92], 2, 1], ['398,620 1220,620 1220,890 1085,972 530,972 398,890', 807, 985, 'The Red Hall', [807, 748, 200], 5, 0]];
  const WAY = [[], [[296, 880]], [[303, 690], [270, 645]], [[128, 605], [118, 520]], [[225, 490], [335, 500], [357, 430]], [[372, 420]], [[487, 440], [490, 340]], [[512, 214]], [[775, 205], [800, 292]], [[930, 370]], [[1040, 520]], [[1222, 640], [1236, 800], [1190, 945], [1000, 1010]]];
  const ALL = P.flatMap((p, k) => [...WAY[k], [p[1], p[2], k]]);
  const seg = i => { const e = ALL.findIndex(p => p[2] === i), s = ALL.findIndex(p => p[2] === i - 1); let d = `M${ALL[s][0]} ${ALL[s][1]}`; for (let k = s; k < e; k++) { const a = ALL[k - 1] || ALL[k], b = ALL[k], c = ALL[k + 1], f = ALL[k + 2] || c, r = v => Math.round(v * 10) / 10; d += `C${r(b[0] + (c[0] - a[0]) / 6)} ${r(b[1] + (c[1] - a[1]) / 6)} ${r(c[0] - (f[0] - b[0]) / 6)} ${r(c[1] - (f[1] - b[1]) / 6)} ${c[0]} ${c[1]}` } return d };
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e };
  const at = (e, x, y) => { e.style.left = x / W * 100 + '%'; e.style.top = y / H * 100 + '%'; return e };
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.classList.contains('still');
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) || {} } catch { return {} } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
  const NAME = ['', 'Campus Guardian', 'Dawn Keeper'];
  let uid = 0, busy = Promise.resolve();
  const nap = ms => new Promise(f => setTimeout(f, ms)), GEM = '<svg viewBox="-4 -4 32 32" aria-hidden="true"><path d="M2 6h6.200a3.200 3.200 0 1 1 5.600 0H20v6.200a3.200 3.200 0 1 1 0 5.600V22H2z" fill="#ffe08a" stroke="#fff7d8" stroke-width="1.500"/></svg>';
  const SIDE = i => P[i][1] < 130 || [0, 1, 5].includes(i) ? 1 : -1, spot = i => [P[i][1], P[i][2] + 4], OFF = 62, by = (e, v) => { e.style.marginLeft = v * OFF + 'px'; return e };
  const badge = (n, l) => { const u = 'cb' + ++uid, a = n > 1, leaf = a ? '#ffb39c' : '#dce6d5'; return `<svg viewBox="0 0 120 120" role="img" aria-label="${NAME[n]} badge, ${l + 1}000 words"><defs><clipPath id="${u}"><circle cx="60" cy="60" r="41"/></clipPath><linearGradient id="${u}g" x2="1" y2="1"><stop stop-color="${a ? '#ffe9a8' : '#f1d999'}"/><stop offset=".5" stop-color="${a ? '#d9a441' : '#ad9464'}"/><stop offset="1" stop-color="#6d5426"/></linearGradient></defs><circle cx="60" cy="60" r="57" fill="${a ? '#3a0d10' : '#254438'}" stroke="url(#${u}g)" stroke-width="5"/>${[...Array(20)].map((_, i) => a ? `<path d="M60 5.500 62.600 15.500H57.400z" fill="${leaf}" transform="rotate(${i * 18} 60 60)"/>` : `<ellipse cx="60" cy="10.500" rx="2" ry="4.500" fill="${leaf}" transform="rotate(${i * 18} 60 60) rotate(${i < 10 ? 28 : -28} 60 10.500)"/>`).join('')}<circle cx="60" cy="60" r="44" fill="url(#${u}g)"/><image href="${url('campus-day')}" x="-58" y="-62" width="240" height="191" clip-path="url(#${u})"/>${a ? `<image href="${url('fury5')}" x="27" y="22" width="66" height="66" clip-path="url(#${u})"/>` : ''}</svg>` };
  // o: l 級數, key 記錄用的名字, total 完成張數, pic(i) 第 i 次完成的按鈕, go 開始按鈕, lock() 鎖住的圓圈, world 一行字, done, pics() 全部照片, again() 重畫
  function section(o) {
    const k = o.key, m = get(k), seen = m.n ?? o.total, b = m.b || 0, t = o.total;
    const wait = t >= N && b < 1 ? 1 : t >= N * 2 && b < 2 ? 2 : 0, over = !wait && t >= N * 2, day = wait || over, red = wait ? wait > 1 : t >= N;
    const base = red ? N : 0, n = day ? N : t - base, was = Math.max(0, Math.min(n, seen - base)), c = el('section', 'cp' + (red && !(day && was === n) ? ' red' : '') + (red ? ' two' : '') + (day ? ' day' : ''));
    const tell = (day, n) => `<h2>${day ? 'The campus is awake!' : red ? 'Night of Vengeance' : 'The Haunted Campus'}</h2><p>${over && day ? 'Every ghost is gone. Morning is here to stay.' : day ? 'You sent all 12 ghosts away.' : n ? `${n} of 12 restored. Next: ${P[n][3]}` : red ? 'They came back, and they are angry.' : 'Learn words to send the ghosts away.'}</p>`;
    const ban = el('div', 'ban', `<div><div class="cp-t">${tell(was === n && day, was)}</div><p class="wn">${o.world}</p></div><div class="cp-b">${[1, 2].filter(i => b >= i).map(i => badge(i, o.l)).join('')}<b>${o.done} done</b></div>`);
    const v = el('div', 'cp-v'), map = el('div', 'cp-m'), u = 'cm' + o.l;
    const line = (a, z) => { let d = ''; for (let i = a; i <= z; i++) d += seg(i); return d }, lit = line(1, Math.min(n, N - 1)), dim = line(n + 1, N - 1);
    map.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><filter id="${u}b"><feGaussianBlur stdDeviation="13"/></filter><mask id="${u}"><g filter="url(#${u}b)">${P.slice(0, n).map((p, i) => `<polygon points="${p[0]}" fill="#fff"${i >= was ? ' class="off"' : ''}/>`).join('')}</g></mask></defs>${day && was === n ? `<image href="${url('campus-day')}" width="${W}" height="${H}"/>` : `${day ? `<image href="${url('campus-day')}" width="${W}" height="${H}"/>` : ''}<image class="dark" href="${url(red ? 'campus-red' : 'campus-night')}" width="${W}" height="${H}"/>${n ? `<image href="${url('campus-day')}" width="${W}" height="${H}" mask="url(#${u})"/>` : ''}<circle class="moon" cx="1322" cy="66" r="44"/>`}${dim ? `<path class="dim" d="${dim}"/>` : ''}${lit ? `<path class="g1" d="${lit}"/><path class="lit" d="${lit}"/>` : ''}</svg>`;
    P.forEach(([, , , , [x, y, s], g, f], i) => { if (i < was) return; const e = at(el('span', 'gh'), x, y), im = new Image(); im.alt = ''; im.decoding = 'async'; im.draggable = false; im.src = url((red ? 'fury' : 'ghost') + g); e.style.width = s * (red ? 1.5 : 1) / W * 100 + '%'; e.style.setProperty('--d', `-${i * 1.7}s`); if (f) im.style.transform = 'scaleX(-1)'; const r = el('span'); r.append(im); e.append(r); map.append(e) });
    P.forEach(([, x, y, name], i) => { let q; if (day ? i === N - 1 : i === n) { q = o.go; q.title = name; q.classList.toggle('low', y < 300) } else if (i < n) q = o.pic(base + i); else q = o.lock(); map.append(at(q, x, y)) });
    // Piko 站在目前的地點旁邊
    const pk = at(el('span', 'cp-k'), ...spot(day ? N - 1 : was < n ? n - 1 : n)); by(pk, SIDE(day ? N - 1 : was < n ? n - 1 : n)); { const k = World.piko(); k.setAttribute('aria-hidden', 'true'); pk.append(k); pk.rig = k.rig; pk.style.setProperty('--f', SIDE(day ? N - 1 : was < n ? n - 1 : n) < 0 ? 1 : -1) } map.append(pk);
    v.append(map); v.tabIndex = -1;
    const box = el('div', 'cp-f'), ar = [-1, 1].map(d => { const a = el('button', 'cp-a ' + (d < 0 ? 'l' : 'r'), d < 0 ? '‹' : '›'); a.type = 'button'; a.setAttribute('aria-label', d < 0 ? 'Slide left' : 'Slide right'); a.onclick = () => v.scrollBy({ left: d * v.clientWidth * .7, behavior: calm() ? 'auto' : 'smooth' }); return a });
    box.append(v, ...ar);
    const row = el('div', 'row cp-r'), whole = el('button', 'cp-w', 'See the whole map'); whole.type = 'button';
    const tip = () => { const e = v.scrollWidth - v.clientWidth; ar[0].hidden = v.scrollLeft < 5; ar[1].hidden = v.scrollLeft > e - 5; whole.hidden = e < 5 && !box.classList.contains('all') }, mid = () => { const e = o.go; v.scrollLeft = e.offsetLeft - v.clientWidth / 2 };
    const flip = on => { box.classList.toggle('all', on); whole.textContent = on ? 'Zoom in' : 'See the whole map'; if (!on) mid(); tip(); box.scrollIntoView({ block: 'nearest' }) };
    whole.onclick = () => flip(!box.classList.contains('all')); v.addEventListener('click', e => { if (box.classList.contains('all')) { e.stopPropagation(); e.preventDefault(); flip(false) } }, true); v.onscroll = tip;
    { let x = null, s, mv = 0; v.onpointerdown = e => { mv = 0; if (e.pointerType === 'mouse' && e.button === 0) { x = e.clientX; s = v.scrollLeft } }; v.onpointermove = e => { if (x === null) return; if (!(e.buttons & 1)) { x = null; return } if (Math.abs(e.clientX - x) > 6) mv = 1; v.scrollLeft = s - (e.clientX - x) }; addEventListener('pointerup', () => { x = null }, { passive: true }); v.addEventListener('click', e => { if (mv) { mv = 0; e.stopPropagation(); e.preventDefault() } }, true) }
    row.append(whole); if (o.done) { const a = el('button', 'cp-g', `My pictures (${o.done})`); a.type = 'button'; a.onclick = () => gallery(o); row.append(a) }
    c.append(ban, box, row);
    c.show = keep => { if (keep != null) v.scrollLeft = keep; else mid(); tip(); new ResizeObserver(tip).observe(v);
      const end = () => { if (wait && c.isConnected && !document.querySelector('dialog[open]')) party(wait, o, k) };
      const fin = () => { ban.querySelector('.cp-t').innerHTML = tell(day, n); c.classList.toggle('red', red && !day); c.querySelectorAll('polygon.off').forEach(e => e.classList.remove('off')); if (day) map.classList.add('dawn') };
      if (was === n) { if (m.n == null) set(k, { b, n: t }); if (wait) setTimeout(end, calm() ? 200 : 900); return }
      set(k, { b, n: t }); const gs = [...map.querySelectorAll('.gh')].slice(0, n - was), last = gs.pop(); gs.forEach(e => e.remove());
      if (calm()) { last.remove(); pk.remove(); map.append(by(at(pk, ...spot(day ? N - 1 : n)), SIDE(day ? N - 1 : n))); fin(); return setTimeout(end, 200) }
      const go = o.go; go.classList.add('wait'); v.scrollLeft = P[n - 1][1] / W * map.offsetWidth - v.clientWidth / 2;
      busy = hunt(map, pk, last, n - 1, red).then(async () => { fin(); await nap(900); if (!day) await walk(map, v, pk, n); go.classList.remove('wait'); tip(); if (wait) { await nap(1400); end() } }).catch(() => go.classList.remove('wait')) };
    c.at = () => v.scrollLeft; return c;
  }
  // Piko 胸口的拼圖飛出去打中鬼，鬼碎成金粉。厲鬼會先撲過來，要打兩下；厲鬼王要打三下
  async function hunt(map, pk, g, i, red) {
    const [gx, gy] = P[i][4], [x, y] = spot(i), px = map.offsetWidth / W, dx = (x - gx) * px + SIDE(i) * OFF, dy = (y - gy) * px, d = Math.hypot(dx, dy) || 1, hits = red ? i === N - 1 ? 3 : 2 : 1;
    await nap(800); if (red) { g.style.setProperty('--x', dx / d * Math.min(60, d * (i === N - 1 ? .12 : .5)) + 'px'); g.style.setProperty('--y', dy / d * Math.min(60, d * (i === N - 1 ? .12 : .5)) + 'px'); g.classList.add('mad'); await nap(950) }
    for (let h = 1; h <= hits; h++) {
      pk.rig?.react(); await nap(red && h > 1 ? 180 : 420); const s = by(at(el('span', 'cp-s', GEM), x, y), SIDE(i)); map.append(s);
      await s.animate([{ transform: 'translate(-50%,-50%) scale(.3) rotate(0)' }, { transform: `translate(calc(-50% - ${dx * .5}px),calc(-50% - ${dy * .5 + 34}px)) scale(1.3) rotate(300deg)`, offset: .5 }, { transform: `translate(calc(-50% - ${dx}px),calc(-50% - ${dy}px)) scale(1) rotate(560deg)` }], { duration: 620, easing: 'ease-in' }).finished; s.remove();
      burst(map, gx, gy, h === hits ? 26 : 9, h === hits); if (h < hits) { g.classList.remove('hit'); void g.offsetWidth; g.classList.add('hit'); await nap(380) }
    }
    g.classList.remove('hit', 'mad'); g.classList.add('gone'); await nap(500); setTimeout(() => g.remove(), 900);
  }
  function burst(map, x, y, n, big) {
    const r = at(el('span', 'cp-o' + (big ? ' big' : '')), x, y); map.append(r); setTimeout(() => r.remove(), 900);
    for (let i = 0; i < n; i++) { const p = at(el('span', 'cp-x'), x, y), a = Math.random() * 6.28, l = (big ? 40 : 22) + Math.random() * (big ? 70 : 26); map.append(p); p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * l}px,${Math.sin(a) * l}px) scale(.9)`, opacity: 1, offset: .5 }, { transform: `translate(${Math.cos(a) * l * 1.2}px,${Math.sin(a) * l + 46}px) scale(.1)`, opacity: 0 }], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.15,.7,.4,1)' }).finished.then(() => p.remove(), () => p.remove()) }
  }
  // 沿著剛亮起來的路走到下一站，畫面跟著 Piko
  function walk(map, v, pk, i) {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'); l.setAttribute('d', seg(i)); const L = l.getTotalLength(), p0 = P[i - 1], T = Math.min(2600, Math.max(1100, L * 5)); let t0 = null, lx = p0[1];
    return new Promise(done => { const f = now => { if (!map.isConnected) return done(); t0 ??= now; const q = Math.min(1, (now - t0) / T), e = q * q * (3 - 2 * q), c = l.getPointAtLength(L * e), side = SIDE(i - 1) * (1 - e) + SIDE(i) * e; by(at(pk, c.x, c.y + 4 - Math.abs(Math.sin(q * T / 130)) * 5), side); if (Math.abs(c.x - lx) > 1.5) { pk.style.setProperty('--f', c.x > lx ? 1 : -1); lx = c.x } const w = c.x / W * map.offsetWidth - v.clientWidth / 2; v.scrollLeft += (w - v.scrollLeft) * .12; if (q < 1) requestAnimationFrame(f); else { pk.style.setProperty('--f', SIDE(i) < 0 ? 1 : -1); done() } }; requestAnimationFrame(f) });
  }
  function party(n, o, k) { const d = el('dialog', 'cp-d' + (n > 1 ? ' two' : ''), `${badge(n, o.l)}<h2>${NAME[n]}</h2><p>${n > 1 ? 'You faced all 12 vengeful ghosts. The campus will stay bright from now on. This rare badge is yours forever.' : 'You sent all 12 ghosts away. This badge is yours forever.'}</p><button type="button">${n > 1 ? 'Welcome the morning' : 'Night falls again…'}</button>`); d.setAttribute('aria-label', NAME[n] + ' badge'); document.body.append(d); d.onclose = () => { d.remove(); set(k, { b: n, n: get(k).n }); o.again() }; d.querySelector('button').onclick = () => d.close(); d.showModal() }
  function gallery(o) { const d = el('dialog', 'cp-d pics', `<h2>My pictures</h2><p>Tap a picture to play it again.</p><div class="cp-l"></div><button type="button" class="cl">Close</button>`); d.setAttribute('aria-label', 'My pictures'); d.querySelector('.cp-l').append(...o.pics(() => d.close())); document.body.append(d); d.onclose = () => d.remove(); d.querySelector('.cl').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close() }; d.showModal() }
  return { section, idle: () => busy };
})();
