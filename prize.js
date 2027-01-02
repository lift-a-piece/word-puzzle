// 獎勵：畫面全部變暗，只有獎品又大又亮。每日寶箱也在這裡：點幾下、震幾下才會打開。
// 答對一題的 +1 不跳出來（一張圖有 12 次），5 枚以上才算一次獎勵。
const Prize = (() => {
  const $ = i => document.getElementById(i), COIN = 'ui/coin.webp', OVER = '#arc,#bagd,#wg,#wa,#rest,#hlp', TAPS = 4, SAY = ['Tap the chest to open it!', 'It moved! Tap again!', 'Something is shining inside!', 'One more time!'];
  let h = {}, sum = 0, t = 0, line = Promise.resolve(), close = null;
  const free = () => !document.hidden && !h.busy() && ![...document.querySelectorAll('dialog[open]')].some(d => !d.matches(OVER)) && !document.querySelector('.esc, .gx');
  const spark = (e, n) => { if (h.still()) return; e.replaceChildren(...Array.from({ length: n }, (_, i) => { const s = document.createElement('i'), a = Math.random() * 6.283, l = 110 + Math.random() * 190; s.style.cssText = `--x:${(Math.cos(a) * l).toFixed()}px;--y:${(Math.sin(a) * l).toFixed()}px;--t:${(Math.random() * .9).toFixed(2)}s;--z:${(.5 + Math.random()).toFixed(2)}`; if (i % 3 === 0) s.className = 'st'; return s })) };
  // 馬上顯示一個獎勵；自己關掉，或點一下就關
  const show = o => line = line.then(() => new Promise(done => {
    const d = $('pz'); $('pz-i').src = o.img || COIN; d.className = o.img ? 'it' : ''; $('pz-n').textContent = o.n ? '+' + o.n : ''; $('pz-t').textContent = o.t || (o.n ? `You got ${o.n} coins!` : ''); spark($('pz-s'), 34);
    let c = 0; const end = () => { clearTimeout(c); if (d.open) d.close() }; d.onclose = () => { clearTimeout(c); $('pz-s').replaceChildren(); close = null; done() }; d.onclick = end; close = end;
    try { d.showModal() } catch { return done() } h.sound(); c = setTimeout(end, o.img ? 3400 : 2600);
  }));
  // 排隊：等故事、動畫或題目結束才出現，同時來的金幣加在一起
  function add(n) { sum += n; clearTimeout(t); let k = 0; const go = () => { if (!sum) return; if (!free()) { if (++k > 900) sum = 0; else t = setTimeout(go, 500); return } const n = sum; sum = 0; show({ n }) }; t = setTimeout(go, 350) }

  /* 每日寶箱 */
  function daily(o) {                          // o: {h 標題, t 說明, n 幾枚, take() 領取並回傳一句話}
    const d = $('daily'), b = $('da-b'), ok = $('da-ok'); let k = 0; d.className = ''; d.style.setProperty('--k', 0); $('da-h').textContent = o.h; $('da-t').textContent = `${o.t} ${SAY[0]}`; $('da-n').textContent = ''; $('da-s').replaceChildren(); ok.hidden = true; b.disabled = false; b.setAttribute('aria-label', 'The chest. Tap it to open it.');
    b.onclick = () => {
      if (k >= TAPS) return; k++; d.style.setProperty('--k', k); h.tick(); if (!h.still()) { b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); navigator.vibrate?.(25 * k) }
      if (k < TAPS) { $('da-t').textContent = SAY[k]; return }
      b.disabled = true; const say = o.take(); setTimeout(() => { if (!d.open) return; d.className = 'got'; $('da-h').textContent = 'You got a gift!'; $('da-n').textContent = '+' + o.n; $('da-t').textContent = say; spark($('da-s'), 44); h.sound(); ok.hidden = false; ok.textContent = 'Thank you, Lex!'; ok.focus({ preventScroll: true }) }, h.still() ? 0 : 420);
    };
    ok.onclick = () => d.close(); d.showModal(); b.focus({ preventScroll: true });
  }
  return { init: x => { h = x }, add, show, daily, stop: () => { clearTimeout(t); sum = 0; close?.() }, TAPS };
})();
