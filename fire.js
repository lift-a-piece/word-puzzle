// 紅樓大火：每個世界的第 10 關。進關時全螢幕失火，拼圖時上方的橫幅火勢隨著答對的題數變小，恢復整個世界時火熄、天亮。
// 兩張圖的建築物完全重疊，所以只要把「失火」那張從上往下遮掉就好：天空先亮，再來是窗戶裡的鬼，最後才是地上的火。
const Fire = (() => {
  const $ = id => document.getElementById(id), url = n => new URL(`world/redhouse-${n}.webp`, document.baseURI).href;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e };
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.classList.contains('still');
  let h, strip, busy = false;
  const img = (c, n) => { const i = new Image(); i.alt = ''; i.className = c; i.decoding = 'async'; i.draggable = false; i.src = url(n); return i };
  function view() {
    const v = el('div', 'rh'); v.append(img('rh-s', 'safe'), img('rh-f', 'fire'), img('rh-f rh-g', 'fire'));
    const k = el('div', 'rh-e'); for (let i = 0; i < 16; i++) { const s = el('i'); s.style.cssText = `left:${(i * 61 + 7) % 100}%;--t:${2.4 + i % 5 * .5}s;--w:${-(i * .47).toFixed(2)}s;--x:${(i % 2 ? 1 : -1) * (10 + i * 3 % 26)}px`; k.append(s) } v.append(k); return v;
  }
  const set = (v, x) => { v.style.setProperty('--x', Math.min(1, Math.max(0, x)).toFixed(3)); v.classList.toggle('out', x >= 1) };
  /* 全螢幕。end = 已經救完 */
  function scene(end, name) {
    return new Promise(f => {
      const d = el('dialog', 'rh-d'), v = view(), t = el('div', 'rh-t'), a = el('h2', '', end ? 'You saved the Red House!' : 'The Red House is on fire!'), p = el('p', '', end ? `The last ghost of ${name} is gone, and the sun is coming up.` : 'This is the last place. Every right answer makes the fire smaller.'), b = el('button', 'w-go', end ? 'Good morning!' : 'Put out the fire');
      b.type = 'button'; b.onclick = () => d.close(); t.append(a, p, b); d.append(v, t); d.setAttribute('aria-label', a.textContent); set(v, end && calm() ? 1 : 0);
      Spook.fire(!end || !calm()); Spook.play(end ? 'hit' : 'boom'); if (!end) setTimeout(() => d.isConnected && Spook.play('wail', .8), 900); else setTimeout(() => { Spook.fire(false); Spook.play('gone'); setTimeout(() => Spook.play('dawn'), 1100) }, calm() ? 0 : 1700);
      d.onclose = () => { Spook.fire(false); d.remove(); busy = false; f() }; document.body.append(d); busy = true; d.showModal(); b.focus({ preventScroll: true });
      if (end && !calm()) { d.classList.add('ending'); const t0 = performance.now() + 700, go = now => { if (!d.isConnected) return; const q = Math.min(1, Math.max(0, (now - t0) / 3200)); set(v, q); if (q < 1) requestAnimationFrame(go); else d.classList.remove('ending') }; requestAnimationFrame(go) }
    });
  }
  /* 每次畫面更新時叫一次：不在第 10 關就收起來 */
  function tick() {
    const s = h.state(), box = $('rh-box'); if (!s) { if (box) box.hidden = true; return }
    if (!strip) { strip = view(); box.append(strip, el('p')) }
    box.hidden = false; set(strip, s.x); const n = Math.round((1 - s.x) * 100); box.lastChild.textContent = n ? `Red House fire: ${n}% left` : 'The Red House is safe!';
    if (!s.seen && !busy && s.calm()) { busy = true; setTimeout(() => { const z = h.state(); if (!z || z.seen || !z.calm()) { busy = false; return } z.mark(); scene(false, z.name) }, 500) }
  }
  return { init: o => { h = o }, tick, end: name => scene(true, name), on: () => busy };
})();
