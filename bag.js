// 玩家的建中書包：金幣、守護者、徽章，還有 Lex 的衣櫃。
// 金幣和衣服先記在這台裝置（S），登入的人再和帳號同步。S.cd = 還沒送出的增減，S.wq = 送到一半的那一筆（同一個 id 重送只算一次），
// S.wu = 已經和哪個帳號同步過，S.own = 買過的衣服，S.wear = 現在穿的
const Bag = (() => {
  const $ = i => document.getElementById(i), el = (t, c, h = '') => { const e = document.createElement(t); if (c) e.className = c; e.innerHTML = h; return e };
  const SET = [['', 'Lex’s own look', 0], ['sport', 'PE uniform', 100], ['bag', 'Green school bag', 150], ['khaki', 'School uniform', 200], ['hoodie', 'Chien Kuo hoodie', 300], ['cap', 'Chien Kuo cap', 250]];
  const fit = w => w.split(' ').find(x => x && x !== 'cap' && !Shop.EXTRA.includes(x)) || '', bare = w => mix(fit(w || ''), hat(w || '')), extra = w => (w || '').split(' ').filter(x => Shop.EXTRA.includes(x)), hat = w => w.split(' ').includes('cap'), mix = (f, c) => [f, c && 'cap'].filter(Boolean).join(' ');   // 帽子可以和任何一套一起戴
  const COIN = '<i class="coin" aria-hidden="true"></i>', n$ = n => n + (n === 1 ? ' coin' : ' coins');
  const TABS = ['bag', 'lex', 'shop', 'play', 'help'];
  let h = {}, tab = 'bag', trial = '', rig = null, timer, busy = null;
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.classList.contains('still');

  /* 帳號同步 */
  async function push() {
    const s = h.state(); if (!s || !h.on()) return;
    let ses = null; try { ses = await h.session() } catch {} const u = ses?.user.id; if (!u || s !== h.state()) return;
    h.coins();
    if (s.wu && s.wu !== u) { s.wu = u; s.cd = 0; s.own = []; s.wear = ''; s.wr = []; s.gd = ''; delete s.wq; delete s.wc }   // 換了帳號登入：用新帳號自己的
    if (s.wq && s.wq.u !== u) delete s.wq;
    if (!s.wq) { const first = !s.wu; s.wq = { id: crypto.randomUUID?.() || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)), u, d: first ? s.coin : s.cd || 0, first, own: s.own || [], wear: first ? s.wear || null : s.wc ? s.wear || '' : null, fr: s.wr || [], gd: s.gd || null }; s.cd = 0; delete s.wc; h.save() }
    const q = s.wq, r = await h.rpc('wallet_sync', { p_id: q.id, p_delta: q.d, p_first: q.first, p_own: q.own, p_wear: q.wear, p_gift: q.gd, p_freed: q.fr });
    if (s.wq !== q) return;
    delete s.wq; s.wu = u; s.coin = Math.max(0, r.coins + (s.cd || 0)); s.own = [...new Set([...r.own, ...s.own || []])]; s.wr = [...new Set([...r.freed, ...s.wr || []])];
    if (!s.wc) s.wear = r.wear; const num = d => (d || '').split('-').reduce((a, x) => a * 100 + +x, 0); if (num(r.gift) > num(s.gd)) s.gd = r.gift;
    h.save(); if (s === h.state()) { h.shown(); dress(); if ($('bagd').open) draw() }
  }
  const sync = () => busy ||= push().catch(() => {}).finally(() => { busy = null });
  const soon = (ms = 2500) => { clearTimeout(timer); timer = setTimeout(async () => { await busy; sync() }, ms) };

  /* Lex 的衣服：畫面上每一隻 Lex 都換 */
  const look = () => { const s = h.state?.() || h.guest?.(); return bare(s?.wear) };
  // 固定的 Lex 圖片：有穿衣服時，用身體零件重新畫一張一樣打扮的。face 頭像、body 全身、tired 沒力、up 恢復
  const FIX = { face: 'ui/c-lex.webp', body: 'world/lex-c2.webp', tired: 'ui/tired0.webp', up: 'ui/tired1.webp' }, art = new Map(), img = u => { const i = new Image(); i.src = u; return i.decode().then(() => i) };
  async function paint(w, kind) {
    const t = w.split(' '), suit = t.find(x => PikoRig.sets.includes(x)), part = (...a) => Promise.all(a.map(n => n && img(`piko/${n}.webp`))), nap = kind === 'tired';
    const [tail, legs, neck, body, el, er, head, eyes, cap, cloth, bg] = await Promise.all([...await part('tail', 'legs', 'neck', 'body', 'ear-l', 'ear-r', 'head', nap && 'blink', t.includes('cap') && 'w-cap', suit && 'w-' + suit), nap || kind === 'up' ? img('ui/tired-bg.webp') : null]);
    const c = document.createElement('canvas'), x = c.getContext('2d'), W = 622, H = 900, put = i => i && x.drawImage(i, 0, 0, W, H);
    const fig = () => { put(tail); if (suit) put(cloth); else { put(legs); put(neck) } put(el); put(er); put(head); put(eyes); if (suit) { x.save(); x.beginPath(); for (const [a, b] of [...PikoRig.line(suit), [100, 100], [0, 100]]) x.lineTo(a * W / 100, b * H / 100); x.clip(); put(cloth); x.restore() } else put(body); put(cap) };
    if (kind === 'face') { c.width = c.height = 240; x.scale(.5, .5); x.translate(-8, 0); fig() }
    else if (kind === 'body') { c.width = W; c.height = H; fig() }
    else { c.width = 840; c.height = 974; x.drawImage(bg, 0, 0); x.fillStyle = '#1a0d06'; x.filter = 'blur(14px)'; x.globalAlpha = .55; x.beginPath(); x.ellipse(265, 868, 200, 24, 0, 0, 7); x.fill(); x.filter = 'none'; x.globalAlpha = 1; x.translate(40, nap ? 196 : 170); if (nap) { x.translate(240, 670); x.rotate(-.1); x.translate(-240, -670) } x.scale(.78, .78); fig();
      if (nap) { x.fillStyle = '#d9f2ff'; x.strokeStyle = '#6fb0d6'; x.lineWidth = 3; for (const [a, b, r] of [[96, 190, 13], [78, 238, 10], [392, 176, 13], [412, 226, 10]]) { x.beginPath(); x.moveTo(a, b - r * 2); x.quadraticCurveTo(a + r * 1.5, b, a, b + r); x.quadraticCurveTo(a - r * 1.5, b, a, b - r * 2); x.fill(); x.stroke() } } }
    return c.toDataURL(bg ? 'image/jpeg' : 'image/png', .9);
  }
  const pic = k => art.get(look() + '|' + k) || FIX[k];
  const redraw = () => { const w = look(), L = [...document.querySelectorAll('img[data-lex]')]; if (w && window.PikoRig) for (const k of new Set(['face', ...L.map(i => i.dataset.lex)])) { const id = w + '|' + k; if (!art.has(id)) { art.set(id, ''); paint(w, k).then(u => { art.set(id, u); redraw() }, () => art.delete(id)) } } for (const i of L) { const u = pic(i.dataset.lex); if (i.getAttribute('src') !== u) i.src = u } };
  const fig = () => { if (!look() || !window.PikoRig) return null; const p = h.piko(); p.rig?.dress(look()); p.setAttribute('aria-hidden', 'true'); return p };
  const dress = () => { redraw(); for (const p of document.querySelectorAll('.piko')) if (!p.closest('#bagd,#plc')) p.rig?.dress(look()); Shop.apply() };

  /* 金幣飛進書包 */
  function drop(n = 5) {
    const b = el('span', 'bg', '<img class="g0" src="ui/bag0.webp" alt=""><img class="g1" src="ui/bag1.webp" alt="">' + '<i class="coin"></i>'.repeat(n) + '<img class="g1 g2" src="ui/bag1.webp" alt="">');
    b.setAttribute('aria-hidden', 'true'); [...b.querySelectorAll('.coin')].forEach((c, i) => c.style.setProperty('--i', i)); return b;
  }

  /* 書包畫面 */
  function draw() {
    const s = h.state(); if (!s) return; const c = h.coins();
    $('bg-c').innerHTML = COIN + `<b>${n$(c)}</b>`;
    for (const t of TABS) { $('bt-' + t).setAttribute('aria-selected', tab === t); $('bt-' + t).tabIndex = tab === t ? 0 : -1; $('bp-' + t).hidden = tab !== t }
    if (tab === 'bag') {
      const fr = h.freed(), g = $('bg-g'); g.replaceChildren(...h.guards().map((x, i) => { const on = fr.includes(i), e = el('li', on ? '' : 'no', `<img src="${x.src}" alt="" loading="lazy"><span></span>`); e.lastChild.textContent = on ? x.name : 'Sealed'; return e }));
      $('bg-gn').textContent = `${fr.length} of 6`;
      const b = h.badges(); $('bg-bn').textContent = `${b.length} of 6`; $('bg-b').innerHTML = b.map(x => `<li>${x}</li>`).join(''); $('bg-b0').hidden = b.length > 0;
      $('bg-w').textContent = s.wu && s.wu === h.uid?.() ? 'Your coins and clothes are saved to your account.' : 'Your coins and clothes are saved on this device. Sign in to keep them on every device.';
    } else if (tab === 'lex') closet(s, c); else if (tab === 'shop') Shop.fill(); else if (tab === 'play') Arcade.fill();
    else { h.help(); const why = h.why(), b = $('sk-go'); b.innerHTML = `Skip ${h.cost() > 120 ? 'again' : 'class'} for ${COIN}${h.cost()}`; const cap = !(s.own || []).includes('cap'); b.disabled = !!why && !cap; $('sk-t').textContent = why; if (cap) b.textContent = 'See the cap'; b.onclick = () => { if (!(h.state().own || []).includes('cap')) { $('bt-lex').click(); trial = mix(fit(trial), true); draw(); $('cl-l').querySelector('[data-k="cap"]').focus(); return } if (h.why()) return draw(); $('bagd').close(); h.skip() } }
  }
  function closet(s, c) {
    if (!rig && window.PikoRig) { const p = h.piko(); p.setAttribute('aria-hidden', 'true'); rig = p.rig; $('cl-x').prepend(p) }
    rig?.dress(trial);
    const own = k => !k || (s.own || []).includes(k), W = bare(s.wear);
    const on = k => k === 'cap' ? hat(W) : k === fit(W), sel = k => k === 'cap' ? hat(trial) : k === fit(trial);
    $('cl-l').replaceChildren(...SET.map(([k, name, cost]) => {
      const b = el('button', own(k) ? 'own' : '', `<span><img src="ui/c-${k || 'lex'}.webp" alt="" loading="lazy"></span><b></b><small>${on(k) ? 'Wearing' : own(k) ? 'Yours' : COIN + cost}</small>`);
      b.type = 'button'; b.querySelector('b').textContent = name; b.setAttribute('aria-pressed', sel(k)); b.setAttribute('aria-label', `${name}, ${on(k) ? 'wearing now' : own(k) ? 'yours' : n$(cost)}`); b.dataset.k = k;
      b.onclick = () => { trial = k === 'cap' ? mix(fit(trial), !hat(trial)) : mix(k, hat(trial)); draw(); rig?.react(); $('cl-l').querySelector(`[data-k="${k}"]`).focus({ preventScroll: true }) }; return b }));
    const part = SET.filter(([k]) => sel(k)), buy = part.filter(([k]) => !own(k)), cost = buy.reduce((a, x) => a + x[2], 0), go = $('cl-go'), same = trial === W;
    $('cl-n').textContent = part.filter(x => x[0] || part.length < 2).map(x => x[1]).join(' + ');
    go.disabled = same || c < cost; go.innerHTML = same ? 'Wearing now' : buy.length ? `Buy for ${COIN}${cost}` : 'Wear it';
    $('cl-t').textContent = c < cost ? `You need ${n$(cost - c)} more. Each finished map gives you about 17.` : buy.length ? 'Lex is trying it on. Buy it once and it is yours forever.' : '';
    go.onclick = () => { if (trial === bare(s.wear) || h.coins() < cost) return; if (cost) { h.spend(cost); s.own = [...new Set([...s.own || [], ...buy.map(x => x[0])])] } s.wear = [trial, ...extra(s.wear)].filter(Boolean).join(' '); s.wc = 1; h.save(); dress(); soon(600); draw(); rig?.react(); $('cl-t').textContent = cost ? 'It looks great. Thank you!' : '' };
  }
  function open(t = 'bag') { if (!h.state()) return; tab = t; trial = bare(h.state().wear); draw(); $('bagd').showModal(); $('bagd').scrollTop = 0; $('bt-' + t).focus({ preventScroll: true }); sync() }
  function init(x) {
    h = x; for (const t of TABS) { $('bt-' + t).onclick = () => { tab = t; if (t === 'lex') trial = bare(h.state().wear); draw() }; $('bt-' + t).onkeydown = e => { if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); const o = TABS[(TABS.indexOf(t) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]; $('bt-' + o).click(); $('bt-' + o).focus() } } }
    $('bagd').querySelector('.x').onclick = () => $('bagd').close(); document.addEventListener('visibilitychange', () => { if (document.hidden && h.state()?.cd) sync() });
  }
  return { init, open, draw, clothes: () => SET.map(x => x[0]).filter(Boolean), name: k => SET.find(x => x[0] === k)?.[1], sync, soon, dress, look, pic, fig, redraw, drop, still };
})();
