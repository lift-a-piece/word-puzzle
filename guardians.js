// 六位失蹤的守護者：每個世界封印一位，整個世界恢復到 100% 才救得出來。
// 還沒救出來的人一律不載入照片，改放那個世界的風景（seal），長按或看原始圖片都看不到是誰。
// S.fr = 已經救出的（永久），S.fq = 還沒播放救援畫面的，S.six = 看過六位到齊的故事
const Guards = (() => {
  const L = [
    { k: 's', name: 'Guardian of Life', c: '#7fdc74', line: 'The forest is breathing again. So am I.' },
    { k: 'c', name: 'Guardian of Forces', c: '#62d2ee', line: 'I was asleep and awake at the same time.' },
    { k: 't', name: 'Guardian of Stories', c: '#ffa9cb', line: 'I slept for a thousand years. Did I miss the test?' },
    { k: 'o', name: 'Guardian of Numbers', c: '#f6bd55', line: 'Six guardians, one fox, and you. The numbers are on our side.' },
    { k: 'd', name: 'Guardian of Elements', c: '#d3efff', line: 'Nobody panic. That explosion was planned.' },
    { k: 'p', name: 'Creator', c: '#b995ff', line: 'I drew this world. Thank you for saving it.' }];
  const $ = i => document.getElementById(i), el = (t, c, h = '') => { const e = document.createElement(t); if (c) e.className = c; e.innerHTML = h; return e };
  const url = (i, big) => new URL(`guardians/${L[i].k}${big ? '' : '-s'}.webp`, document.baseURI).href, at = k => L.findIndex(g => g.k === k), full = i => 'The ' + L[i].name;
  const seal = i => new URL(`world/w${i}.webp`, document.baseURI).href;
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.classList.contains('still');
  let h, asked = false;
  /* 守護者徽章：中間是校徽，六顆寶石圍著它。on = 亮起的那幾顆 */
  function badge(on, mid) {
    const U = n => new URL(`ui/${n}.webp`, document.baseURI).href, cone = L.map((_, i) => `${on.includes(i) ? '#000' : '#0000'} ${i * 60}deg ${i * 60 + 60}deg`).join(), m = `conic-gradient(from -30deg,${cone})`;
    return `<i class="gd-b${mid ? ' all' : ''}" aria-hidden="true"><img src="${U('crest-off')}" alt="" width="360" height="360"><img src="${U('crest')}" alt="" width="360" height="360" style="-webkit-mask-image:${m};mask-image:${m}"></i>`;
  }
  const restored = (s, i) => { const w = h.world(s, 4 + (i >> 1)); return w.i > i || w.i === i && w.pct >= 100 };
  /* 更新名單。第一次執行時，已經收集過的直接算救出來，不播放畫面 */
  function update(s) {
    const old = new Set([...(s.path || []), ...Object.values(s.tr || {}).flatMap(t => t.path || [])].map(x => x.k)), first = !s.fr; s.fr ||= [];
    for (let i = 0; i < 6; i++) if (!s.fr.includes(i) && (restored(s, i) || first && (s.rare?.[L[i].k] || old.has(L[i].k)))) { s.fr.push(i); if (!first) (s.fq ??= []).push(i) }
    return s.fr;
  }
  const cap = t => t[0].toUpperCase() + t.slice(1);
  function grid(ul, s, pick) {
    const fr = update(s);
    ul.classList.add('gd'); ul.replaceChildren(...L.map((g, i) => {
      const on = fr.includes(i), w = h.world(s, 4 + (i >> 1)), pct = w.i === i ? w.pct : 0, n = s.rare?.[g.k] || 0, li = el('li', (on ? 'on' : 'off') + (n ? ' gold' : '')), b = el('button'); li.style.setProperty('--g', g.c);
      b.type = 'button'; b.disabled = !on; b.dataset.k = g.k; b.innerHTML = `<i><img src="${on ? url(i) : seal(i)}" alt="" width="374" height="467" loading="lazy">${on ? '' : '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#ffe9b0" stroke-width="2.4"/><rect x="4.5" y="10.5" width="15" height="11" rx="2.5" fill="#e9b04a" stroke="#7a4309"/></svg>'}</i><b>${on ? full(i) : 'Sealed'}</b><small>${on ? h.names[i] : `Restore all of ${h.names[i]} to free this guardian.`}</small>` + (on ? n ? `<em>Golden portrait${n > 1 ? ' × ' + n : ''}</em>` : '' : `<span class="pb" role="img" aria-label="${pct}% restored"><i style="width:${pct}%"></i></span>`);
      b.onclick = () => pick(i); li.append(b); return li;
    })); return fr;
  }
  const count = s => `${update(s).length} of 6 guardians are free. ` + (s.fr.length < 6 ? 'One is sealed in each world. Restore the whole world to free its guardian. After that, you may find a golden portrait of them while you play.' : 'The badge is complete!');
  /* 守護者的卡片：台詞、重玩畫像 */
  function card(i, s) {
    const d = $('gc'); d.style.setProperty('--g', L[i].c); $('gc-i').src = url(i, true); $('gc-i').alt = full(i); $('gc-h').textContent = full(i); $('gc-w').textContent = h.names[i]; $('gc-q').textContent = `“${L[i].line}”`;
    $('gc-p').hidden = !h.can(); $('gc-p').onclick = () => { d.close(); $('gd').open && $('gd').close(); h.play(L[i].k) }; d.showModal(); d.scrollTop = 0;
  }
  function open(s) { const d = $('gd'), fr = grid($('gd-l'), s, i => card(i, s)); $('gd-t').textContent = count(s); $('gd-s').innerHTML = badge(fr, fr.length === 6); $('gd-e').hidden = fr.length < 6; d.showModal(); d.scrollTop = 0 }
  /* 全螢幕畫面共用：resolve 於關閉時 */
  function stage(label, go, build) {
    return new Promise(f => {
      const box = el('div', 'gx' + (calm() ? ' calm' : '')), b = el('button', 'w-go', go), back = document.activeElement, T = []; let over = false;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', label); b.type = 'button';
      const close = () => { if (over) return; over = true; T.forEach(clearTimeout); document.removeEventListener('keydown', key, true); box.classList.add('bye'); setTimeout(() => box.remove(), calm() ? 0 : 450); if (back?.isConnected) back.focus({ preventScroll: true }); f() };
      let step = () => {}; const key = e => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (e.key === 'Tab') { e.preventDefault(); (b.hidden ? box : b).focus() } else if (['ArrowRight', 'Enter', ' '].includes(e.key) && b.hidden) { e.preventDefault(); step() } };
      box.tabIndex = -1; step = build(box, b, T) || step; box.onclick = e => { if (!e.target.closest('button')) step() }; b.onclick = close; document.addEventListener('keydown', key, true); document.body.append(box); box.focus({ preventScroll: true });
    });
  }
  /* 救援：封印的畫像裂開，守護者醒來 */
  async function rescue(i, n) {
    const im = new Image(); im.src = url(i, true); await Promise.race([im.decode().catch(() => {}), new Promise(f => setTimeout(f, 5000))]);
    const gold = h.pay?.(i) || 0; return stage(`${full(i)} is free`, 'Welcome back!', (box, b, T) => {
      box.style.setProperty('--g', L[i].c); const fr = el('div', 'gx-f', `<svg class="ck" viewBox="0 0 80 100" aria-hidden="true"><path d="M40 52L30 34L34 20L22 0M40 52L58 40L62 22L80 12M40 52L62 62L80 60M40 52L46 74L38 100M40 52L20 60L0 52M20 60L12 82L0 90M58 40L80 42M46 74L66 88L70 100M30 34L0 24"/></svg><i class="fl"></i>`), t = el('div', 'gx-t', `<small>${h.names[i]} is fully restored</small><h2>${full(i)}</h2><p>“${L[i].line}”</p><span>${badge(h.fr(), n === 6)}<b>${n} of 6 guardians free</b></span>${gold ? `<em class="gx-c"><img src="ui/pile.webp" alt="">+${gold} coins</em>` : ''}`);
      im.alt = ''; fr.prepend(im); t.append(b); t.setAttribute('role', 'status'); b.hidden = true; box.append(el('div', 'gx-g'), fr, t); let up = false;
      const free = () => { if (up) return; up = true; T.forEach(clearTimeout); box.classList.add('free'); b.hidden = false; setTimeout(() => b.focus({ preventScroll: true }), 60) };
      T.push(setTimeout(() => box.classList.add('crack'), 500), setTimeout(free, calm() ? 400 : 2300)); return free;
    });
  }
  /* 六位到齊：天空島的故事 */
  function ending() {
    const P = f => new URL(`world/${f}.webp`, document.baseURI).href, TXT = ['Six guardians are free. Together, they open the gates of Sky Island.', 'There were always seven chairs here. One has been empty since the beginning.', 'It was waiting for you, the Guardian of Words. Chien Kuo High School is awake again!', 'But far away, something is hungry for words…'];
    return stage('The story of the six guardians', 'To be continued', (box, b, T) => {
      box.classList.add('end'); b.hidden = true; const S = [['sky', 1], ['sky', 0], ['wake', 0], ['eater', 0]].map(([u, six], j) => { const s = el('div', 'gx-s n' + j); s.innerHTML = `<i class="bg" style="background-image:url(${P(u)})"></i>`; if (six) { const r = el('div', 'gx-r'); L.forEach((g, i) => { const x = el('img'); x.src = url(i); x.alt = ''; x.style.cssText = `--n:${i};--g:${g.c}`; r.append(x) }); s.append(r) } if (j === 1 || j === 2) s.append(el('div', 'gx-m', badge([0, 1, 2, 3, 4, 5], j === 2))); return s });
      const c = el('p', 'cap'), tap = el('small', 'tap', 'Tap to continue'); c.setAttribute('aria-live', 'polite'); box.append(...S, c, tap, b); let n = -1;
      const show = () => { if (n >= 3) return; n++; T.forEach(clearTimeout); S.forEach((s, j) => s.classList.toggle('on', j === n)); c.textContent = TXT[n]; c.classList.remove('ch'); void c.offsetWidth; c.classList.add('ch'); if (n === 3) { tap.hidden = true; b.hidden = false; setTimeout(() => b.focus({ preventScroll: true }), 60) } else T.push(setTimeout(show, 5600)) };
      show(); return show;
    });
  }
  /* 拼完一張圖後，播放還沒看過的救援 */
  let busy = false;
  async function wake() {
    const s = h.state(); if (busy || !s || !(s.fq?.length || s.fr?.length === 6 && !s.six)) return; busy = true;
    try { while (h.state() === s && s.fq?.length) { const i = s.fq[0], n = s.fr.length - s.fq.length + 1; await rescue(i, n); s.fq.shift(); if (h.state() === s) h.save() } if (h.state() === s && s.fr.length === 6 && !s.six) { s.six = 1; h.save(); await ending() } } finally { busy = false }
  }
  function init(x) { h = x; $('gd-e').onclick = () => ending(); for (const i of ['gd', 'gc']) { const d = $(i); d.querySelector('.x').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close() } } }
  return { init, L, url, seal, at, full, grid, count, card, open, wake, update, badge, ending, rescue };
})();
