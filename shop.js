// 商店：金色名字、拼圖外框（連同碎裂特效）、留言和貼圖的價錢、置頂自己的照片、神祕寶箱。
// 買過的東西和 Lex 的衣服一起記在 S.own／S.wear（看 bag.js）。S.cm = 哪一天用掉免費留言，S.stk = 免費貼圖還剩幾張，S.bx = {d 日期, n 今天開了幾個寶箱}
const Shop = (() => {
  const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  const COIN = '<i class="coin" aria-hidden="true"></i>', SAY = 3, STICK = 5, PIN = 80, BOX = 60, BOXES = 3;
  const GOODS = [['ngold', 'Golden name', 150, 'Your name shines in the ranking and in comments.'], ['fsakura', 'Cherry blossom frame', 100, 'Pieces break into pink petals.'], ['fstorm', 'Lightning frame', 100, 'Pieces break into blue sparks.'], ['fstars', 'Starry sky frame', 100, 'Pieces break into little stars.']];
  const EXTRA = GOODS.map(x => x[0]), FR = EXTRA.slice(1);
  // 貼圖就是固定的一句留言，舊版網頁看到的是文字
  const STK = [['🎆 Fireworks for you!', 'Fireworks', 'st-fw'], ['👑 A crown for you!', 'Crown', 'st-cr'], ['🦊 Lex is dancing for you!', 'Dancing Lex', 'st-lx']];
  const petal = '<path d="M0 0C-9-8-7-19 0-22 7-19 9-8 0 0Z"/>', flower = (c, d) => `<g fill="${c}">${[0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a})">${petal}</g>`).join('')}</g><circle r="4.5" fill="${d}"/>`, star = 'M0-20 5-6 20-6 8 3 12 18 0 9-12 18-8 3-20-6-5-6Z';
  const CORNER = {
    fsakura: `<g transform="translate(34 34)">${flower('#ffb7cf', '#c2416f')}</g><g transform="translate(74 22) scale(.62)">${flower('#ffd9e5', '#d9638c')}</g><g transform="translate(20 76) scale(.68)">${flower('#ff9dbd', '#a92d59')}</g>`,
    fstorm: '<path d="M44 4 14 44h18L16 84l42-50H38L62 4Z" fill="#9fe3ff" stroke="#1c5d93" stroke-width="4" stroke-linejoin="round"/><path d="M84 8 70 30h9l-8 20 22-26H82L94 8Z" fill="#fff3a8" stroke="#1c5d93" stroke-width="3" stroke-linejoin="round"/>',
    fstars: `<path d="${star}" transform="translate(32 32) scale(1.25)" fill="#ffd970" stroke="#4b2f86" stroke-width="3" stroke-linejoin="round"/><path d="${star}" transform="translate(76 20) scale(.6)" fill="#fff" stroke="#4b2f86" stroke-width="4"/><path d="${star}" transform="translate(18 78) scale(.7)" fill="#c9b3ff" stroke="#4b2f86" stroke-width="4"/>`,
  };
  const pic = k => `<svg viewBox="0 0 100 100" aria-hidden="true">${CORNER[k]}</svg>`;
  let h = {}, live = false, pins = [], gold = false, busy = false, gold0 = '';
  const has = k => (h.state()?.own || []).includes(k), on = k => (h.state()?.wear || '').split(' ').includes(k), n$ = n => n + (n === 1 ? ' coin' : ' coins');
  const frame = () => FR.find(on) || '';

  /* 外框和金色名字 */
  function apply() {
    const f = h.state?.() ? frame() : '', b = $('bf'); let d = b.querySelector('.fr-d'); document.body.dataset.skin = f; Effects.skin(f);
    if (!f) { d?.remove(); return } if (!d) { d = el('div', 'fr-d'); d.setAttribute('aria-hidden', 'true'); b.append(d) } if (d.dataset.k !== f) { d.dataset.k = f; d.innerHTML = pic(f).repeat(4) }
  }
  function tag(list) {
    list = list.filter(x => x[0] && x[1]); Friends.tag(list); if (!live || !list.length) return;
    h.rpc('name_styles', { p_names: [...new Set(list.map(x => x[0].toLowerCase()))].slice(0, 100) }).then(r => { for (const [w, e] of list) if (r.includes(w.toLowerCase())) e.classList.add('gn') }).catch(() => {});
  }

  /* 留言：每天第一則免費。貼圖先用送的，再付錢。送出成功才扣 */
  const isStick = t => STK.some(x => x[0] === t);
  function fee(t) { const s = h.state(); if (!s) return 0; return isStick(t) ? (s.stk > 0 ? 0 : STICK) : s.cm === h.today() ? SAY : 0 }
  const short = t => { const f = fee(t); return f > h.coins() ? `This costs ${n$(f)}, and you have ${h.coins()}. Play a map to earn more.` : '' };
  function paid(t) { const s = h.state(), f = fee(t); if (!s) return; if (isStick(t) && s.stk > 0) s.stk--; else if (!isStick(t)) s.cm = h.today(); if (f) h.spend(f); h.save() }
  const price = t => { const f = fee(t); return f ? COIN + f : 'free' };
  const plan = () => { const s = h.state(); return !s ? '' : (s.cm === h.today() ? `Each comment costs ${n$(SAY)}.` : 'Your first comment today is free.') + (s.stk > 0 ? ` You have ${s.stk} free ${s.stk === 1 ? 'sticker' : 'stickers'}.` : '') };
  function stick(t) {
    const x = STK.find(x => x[0] === t); if (!x) return null; const e = el('span', 'stk ' + x[2]); e.setAttribute('role', 'img'); e.setAttribute('aria-label', x[1]);
    e.innerHTML = x[2] === 'st-lx' ? `<img data-lex="face" src="${Bag.pic('face')}" alt="">` : x[2] === 'st-cr' ? '<svg viewBox="0 0 64 52"><path d="M6 44 3 12l16 13L32 4l13 21 16-13-3 32Z" fill="#ffcf4d" stroke="#8a5310" stroke-width="3" stroke-linejoin="round"/><path d="M7 44h50" stroke="#8a5310" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="31" r="5" fill="#c2274b"/><circle cx="17" cy="34" r="3.5" fill="#2c8f8a"/><circle cx="47" cy="34" r="3.5" fill="#2c8f8a"/></svg>' : `<svg viewBox="-34 -34 68 68">${[0, 1, 2].map(i => `<g class="b${i}" fill="none" stroke="${['#e0365f', '#f0a92c', '#2c8f8a'][i]}" stroke-width="4" stroke-linecap="round">${Array.from({ length: 8 }, (_, j) => `<path d="M0-${8 + i * 8}V-${13 + i * 8}" transform="rotate(${j * 45 + i * 22})"/>`).join('')}</g>`).join('')}<circle r="4" fill="#ffcf4d"/></svg>`;
    return e;
  }
  function stickers(send) { return STK.map(([t, name]) => { const b = el('button', 'sb'); b.type = 'button'; b.append(stick(t)); const p = el('small'); p.innerHTML = price(t); b.append(p); b.setAttribute('aria-label', `Send a sticker: ${name}, ${fee(t) ? n$(fee(t)) : 'free'}`); b.onclick = () => send(t); return b }) }

  /* 商店頁 */
  const say = (t, good) => { $('sh-t').textContent = t; $('sh-t').className = good ? 'good' : '' };
  const put = (k, yes) => { const s = h.state(); let w = (s.wear || '').split(' ').filter(x => x && x !== k); if (yes) { if (FR.includes(k)) w = w.filter(x => !FR.includes(x)); w.push(k) } s.wear = w.join(' '); s.wc = 1; h.save(); h.soon(); apply() };
  function fill() {
    const s = h.state(), c = h.coins(), used = s.bx?.d === h.today() ? s.bx.n : 0, left = BOXES - used;
    $('sh-l').replaceChildren(...GOODS.map(([k, name, cost, t]) => {
      const e = el('li'), own = has(k), use = on(k), b = el('button'); e.innerHTML = `<span class="ic">${k === 'ngold' ? '<b class="gn">Abc</b>' : pic(k)}</span>`; const d = el('div'); d.append(el('b', '', name), el('small', '', t)); e.append(d); b.type = 'button'; b.dataset.k = k;
      b.innerHTML = use ? 'Take off' : own ? 'Use it' : `Buy ${COIN}${cost}`; b.disabled = !own && c < cost; b.setAttribute('aria-label', `${use ? 'Take off' : own ? 'Use' : `Buy for ${n$(cost)}`}: ${name}`);
      b.onclick = () => { if (!has(k)) { if (h.coins() < cost) return; h.spend(cost); s.own = [...new Set([...s.own || [], k])]; put(k, true); say(`${name} is yours forever!`, 1) } else put(k, !on(k)); h.draw(); $('sh-l').querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true }) }; e.append(b); return e;
    }));
    const x = $('bx-go'); x.innerHTML = `Open for ${COIN}${BOX}`; x.disabled = left < 1 || c < BOX || busy; $('bx-t').textContent = left < 1 ? 'You opened 3 chests today. Come back tomorrow!' : c < BOX ? `You need ${n$(BOX - c)} more.` : `You can open ${left} more today.`; x.onclick = chest;
    $('sh-s').textContent = `${plan()} A sticker costs ${n$(STICK)}. Find them under each player’s picture.`; drawPins();
  }
  /* 神祕寶箱：只用遊戲金幣，機率寫在畫面上，不會開到已經有的東西 */
  function chest() {
    const s = h.state(), t = h.today(), used = s.bx?.d === t ? s.bx.n : 0; if (busy || used >= BOXES || h.coins() < BOX) return; h.spend(BOX); s.bx = { d: t, n: used + 1 };
    const r = Math.random(), any = a => a[Math.floor(Math.random() * a.length)]; let k = r < .6 ? '' : r < .85 ? any(FR.filter(k => !has(k))) : any([...h.clothes(), 'ngold'].filter(k => !has(k))), txt;
    if (r < .6 || !k) { const n = r < .6 ? 3 : 5; s.stk = (s.stk || 0) + n; txt = `You found ${n} free stickers!` } else { s.own = [...new Set([...s.own || [], k])]; txt = `You found: ${h.name(k) || GOODS.find(x => x[0] === k)[1]}! ${EXTRA.includes(k) ? 'Use it below.' : 'It is in the Closet.'}`; h.soon() }
    h.save(); busy = true; const c = $('bx'); c.className = 'go'; $('bx-r').textContent = ''; h.draw(); const end = () => { busy = false; c.className = 'open'; $('bx-r').textContent = txt; if ($('bagd').open) Prize.show({ img: 'ui/chest1.webp', t: txt }); if ($('bagd').open) h.draw() }; h.still() ? end() : setTimeout(end, 1300);
  }
  /* 置頂：一天內，還沒玩過的人會先抽到 */
  const mine = () => h.mine().filter(m => m.code);
  function drawPins() {
    const m = mine(), q = $('pn-s'), v = q.value, can = live && h.signed(); q.hidden = $('pn-go').hidden = !can || !m.length; $('pn-go').innerHTML = `Pin it ${COIN}${PIN}`; $('pn-go').disabled = h.coins() < PIN || busy;
    q.replaceChildren(...m.map(x => { const o = el('option', '', x.title || x.code); o.value = x.code; return o })); if (m.some(x => x.code === v)) q.value = v; $('pn-t').textContent = !live ? 'This will open soon.' : !h.signed() ? 'Sign in first to pin your picture.' : !m.length ? 'Make your own puzzle first. Then you can pin it here.' : h.coins() < PIN ? `You need ${n$(PIN - h.coins())} more.` : 'For one day, other players get your picture first.';
  }
  async function pin() {
    if (busy || h.coins() < PIN) return; busy = true; drawPins(); let t, ok; try { await h.rpc('pin_level', { p_code: $('pn-s').value }); h.spend(PIN); h.save(); t = 'Your picture is pinned for one day!'; ok = 1; load() } catch (e) { t = { PINNED: 'You already have a pinned picture today.', NOT_PUBLIC: 'Only a picture that you shared with everyone can be pinned.', NOT_YOURS: 'You can only pin a picture that you made with this account.' }[e.message] || h.message(e) } busy = false; h.draw(); say(t, ok);
  }
  async function load() { if (!h.online) return; try { pins = await h.rpc('pinned_levels') || []; live = true } catch { live = false; pins = [] } if ($('bagd').open) drawPins() }
  const first = list => { const a = pins.filter(c => list.includes(c)); return a.length ? a[Math.floor(Math.random() * a.length)] : '' };
  function init(x) { h = x; $('pn-go').onclick = pin; load() }
  return { init, apply, tag, fee, short, paid, price, plan, stick, stickers, fill, first, load, EXTRA, hi: () => on('ngold') };
})();
