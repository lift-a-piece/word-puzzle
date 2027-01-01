// 拼圖片：整面拼圖是一幅連續的畫（每個世界一張），用細古銅線分成一片一片；選取中的那片變琥珀色，消失時由 effects.js 散成金粉
const Tiles = (() => {
  // 碎片特效混在金粉裡的顏色
  const C = ['#6fa56c', '#3f93a6', '#c0708f', '#b0763c', '#7fa9cc', '#8870c8', '#b0686f'];
  const IMG = k => new URL(`ui/board-${k}.webp`, document.baseURI).href;
  const art = (id, k, h) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="960" height="${h}"><image href="${IMG(k)}" width="960" height="${h}" preserveAspectRatio="xMidYMid slice"/></pattern>`;
  // 放在拼圖片前面：這一局的畫，和選取用的琥珀色。id 是 tw（單人）或 tc（對戰）
  const defs = (id, i, h) => `<defs>${art(id, C[i] ? i : 0, h)}${art(id + 'on', 'on', h)}</defs>`;
  // 第一個 path 一定是面，金粉特效和測試都靠它
  const face = (p, i) => `<path class="fc" d="${p.d}" fill="${C[i] || C[0]}"/><path class="ld" d="${p.d}"/><path class="ln" d="${p.d}"/>`;
  const light = (g, on) => g?.classList.toggle('on', on);
  return { defs, face, light };
})();
