// 答對一題：畫面變暗，中間亮起超大金幣和一句稱讚，金幣再縮小飛進上面的金幣框。不擋點擊，玩家可以直接按下一步。
// 每個音檔裡有女生的稱讚，第 1.5 秒是金幣進框的叮一聲（要和動畫對上）。
// 聲音跟著「音效」按鈕開關；每次隨機選一句，不會連續兩次一樣。
const Cheer = (() => {
  const SAY = ['Excellent!', 'Amazing!', 'Wonderful!', 'Fantastic!', 'Brilliant!', 'Awesome!', 'Great job!', 'Well done!', 'Way to go!', 'You did it!', 'Superb!', 'Keep it up!'];
  let h = {}, last = -1, au = null, box = null, T = [], bag = [];
  const el = (t, c, x = '') => { const e = document.createElement(t); e.className = c; e.innerHTML = x; return e };
  const end = () => { T.forEach(clearTimeout); T = []; box?.remove(); box = null };
  const talking = () => !!au && !au.paused && !au.ended;
  function pick() { if (!bag.length) { bag = SAY.map((_, i) => i).sort(() => Math.random() - .5); if (bag[0] === last) bag.push(bag.shift()) } return last = bag.shift() }
  // 答錯：一句話加上好笑的喇叭聲（音檔裡已經混好）。n0 Oh no、n1 You're wrong、n2 Six seven、n3 Oops、n4 Not quite、n5 Nope、n6 So close、n7 Almost、n8 Try again、n9 Whoops
  const NO = 10; let oops = [], was = -1;
  const voice = f => { if (!h.sound()) return; au ??= new Audio(); au.src = `voice/${f}.mp3`; au.play().catch(() => {}) };
  function miss() { end(); if (!oops.length) { oops = Array.from({ length: NO }, (_, i) => i).sort(() => Math.random() - .5); if (oops[0] === was) oops.push(oops.shift()) } voice('n' + (was = oops.shift())) }
  // 先載好聲音，第一次答對才不會慢半拍
  function warm() { if (h.sound()) for (const f of [...SAY.map((_, i) => 'y' + i), ...Array.from({ length: NO }, (_, i) => 'n' + i)]) fetch(`voice/${f}.mp3`).catch(() => {}); new Image().src = 'ui/coin-big.webp' }
  // from、to = 金幣數字（進框之前、之後）
  function coin(from, to) {
    end(); const i = pick(), still = h.still(), goal = document.getElementById('h-coin'), r = goal.getBoundingClientRect(), seen = r.width && r.top >= 0 && r.bottom < innerHeight * .6;
    voice('y' + i);
    box = el('div', 'chr' + (still ? ' chr-still' : '')); box.setAttribute('aria-hidden', 'true');
    const purse = el('div', 'chr-p' + (seen ? '' : ' chr-top'), `<img src="ui/bag0.webp" alt=""><i class="coin"></i><b>${from}</b>`), ray = el('div', 'chr-r'), c = el('div', 'chr-c', '<img src="ui/coin-big.webp" alt=""><em>+' + (to - from) + '</em>'), w = el('p', 'chr-w', SAY[i]);
    if (seen) purse.style.cssText = `left:${r.left}px;top:${r.top}px;min-width:${r.width}px;height:${r.height}px`;
    box.append(el('div', 'chr-d'), ray, w, c, purse); document.body.append(box);
    const land = () => { purse.querySelector('b').textContent = to; purse.classList.add('chr-h') };
    if (still) { land(); T.push(setTimeout(end, 1100)); return }
    T.push(setTimeout(() => {
      const a = c.getBoundingClientRect(), b = purse.querySelector('.coin').getBoundingClientRect(); box.classList.add('chr-go');
      const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2, s = b.width / a.width;
      // 先往下沉一點再衝上去，越來越小、越來越快
      const me = box, f = c.animate([{ transform: 'none', easing: 'ease-out' }, { transform: `translate(${-x * .05}px,${Math.max(14, -y * .05)}px) scale(1.07)`, offset: .2, easing: 'cubic-bezier(.55,0,.9,.5)' }, { transform: `translate(${x}px,${y}px) scale(${s}) rotate(360deg)` }], { duration: 620, fill: 'forwards' });
      f.onfinish = () => { if (box !== me) return; c.style.visibility = 'hidden'; land(); T.push(setTimeout(() => me.classList.add('chr-bye'), 280), setTimeout(end, 580)) };
    }, 850), setTimeout(end, 4000));
  }
  addEventListener('resize', end);
  return { init: x => { h = x }, coin, miss, warm, end, talking, SAY };
})();
