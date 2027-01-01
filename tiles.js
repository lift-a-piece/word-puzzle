// 魔法水晶拼圖片：每個世界有自己的水晶材質（ui/crystal-*.webp），選取中的那片換成琥珀水晶
const Tiles = (() => {
  // [碎片的顏色, 側邊, 字的陰影]
  const T = [['#4fd3a0', '#0a3a2c', '#03251b'], ['#5cc9dc', '#0b3f55', '#04283a'], ['#f08db2', '#5e1c3f', '#3d0c27'], ['#eeb25c', '#5c2c10', '#3b1905'], ['#a5d2f2', '#1f4673', '#0c2748'], ['#b296f2', '#322075', '#190d47'], ['#d99aa4', '#4d1829', '#2c0a17']];
  const IMG = k => new URL(`ui/crystal-${k}.webp`, document.baseURI).href, set = i => T[i] || T[0], NS = 'http://www.w3.org/2000/svg';
  let n = 0;
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="tl-g" x1=".1" y1="0" x2=".7" y2="1"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".28" stop-color="#fff" stop-opacity=".1"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#00130c" stop-opacity=".42"/></linearGradient>
<linearGradient id="tl-au" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff3c0"/><stop offset=".35" stop-color="#e9bc62"/><stop offset=".62" stop-color="#9a6420"/><stop offset="1" stop-color="#f3d080"/></linearGradient></defs></svg>`);
  // 一片的內容。第一個 path 一定是面，碎片特效和測試都靠它
  function face(p, no, i) {
    const t = set(i), k = `tl${++n}`, dx = no * 137 % 380 - 190, dy = no * 211 % 640 - 320, big = Math.min(p.w, p.h) < 170 ? 46 : 74;
    return `<clipPath id="${k}"><path d="${p.d}"/></clipPath><pattern id="${k}p" patternUnits="userSpaceOnUse" x="${p.x - 480 + dx}" y="${p.y - 600 + dy}" width="960" height="1200"><image href="${IMG(T[i] ? i : 0)}" width="960" height="1200"/></pattern><path class="fc" d="${p.d}" fill="${t[0]}"/><g clip-path="url(#${k})" class="bv">`
      + `<path class="cr" d="${p.d}" style="fill:url(#${k}p)"/><path class="gl" d="${p.d}"/>`
      + `<path class="lo" d="${p.d}" transform="translate(-4 -6)" stroke="${t[1]}"/><path class="hi" d="${p.d}" transform="translate(4 6)"/><path class="au" d="${p.d}"/><path class="er" d="${p.d}"/></g>`
      + `<text x="${p.x}" y="${p.y}" style="font-size:${big}px;stroke:${t[2]}">${no}</text>`;
  }
  // 放在所有拼圖片底下的厚度和影子
  const base = (p, id, i) => `<g id="${id}"><path d="${p.d}" transform="translate(5 26)" fill="#020b08" opacity=".4"/><path d="${p.d}" transform="translate(0 13)" fill="${set(i)[1]}"/><path d="${p.d}" transform="translate(0 4)" fill="#8a5a1c"/></g>`;
  // 選取中：換成琥珀水晶，加上幾顆慢慢升起的光點
  function light(g, on) {
    if (!g) return; const im = g.querySelector('image'), was = g.querySelector('.sp'); g.classList.toggle('on', on); was?.remove(); if (!im) return;
    im.dataset.h ??= im.getAttribute('href'); im.setAttribute('href', on ? IMG('on') : im.dataset.h); if (!on) return;
    const b = g.querySelector('.fc').getBBox(), s = document.createElementNS(NS, 'g'); s.setAttribute('class', 'sp');
    s.innerHTML = [.18, .36, .55, .72, .86].map((x, k) => `<circle cx="${b.x + b.width * x}" cy="${b.y + b.height * (.9 - k % 3 * .2)}" r="${5 + k % 3 * 2}" style="--n:${k}"/>`).join(''); g.append(s);
  }
  new Image().src = IMG('on');
  return { face, base, light, color: i => set(i)[0] };
})();
