// 翹課故事：Lex 假扮學生。付錢後播 1、2（溜進教室、老師起疑），玩完小活動回來播 3（瘋狂答題），再開始打開拼圖。可以點一下換下一張，或整段跳過。
const Sneak = (() => {
  const S = { 1: ['Nobody will notice. I look just like a student!', 2900], 2: ['“Hmm… are you new here?”', 3000], 3: ['Write! Write! Write! Almost done!', 2800] };
  let d = null, t = 0, run = null;
  function play(list, then, still) {
    d = document.getElementById('sneak'); const box = d.querySelector('.sn-p'), say = document.getElementById('sn-t'); let i = -1, over = false;
    const end = () => { if (over) return; over = true; clearTimeout(t); run = null; d.onclose = null; if (d.open) d.close(); box.replaceChildren(); then?.() };
    const next = () => { clearTimeout(t); if (++i >= list.length) return end(); const k = list[i], im = new Image(); im.alt = ''; im.src = `ui/sneak${k}.webp`; im.className = 'sn' + k; box.replaceChildren(im);
      if (k === 2) { const e = document.createElement('i'); e.className = 'glint'; box.append(e) } if (k === 3) for (let j = 0; j < 12; j++) { const e = document.createElement('i'); e.className = j % 3 ? 'sn-pen' : 'sn-pap'; e.style.cssText = `--a:${j * 30 + 8}deg;--d:${(j * .13).toFixed(2)}s`; box.append(e) }
      say.textContent = S[k][0]; if (!still) t = setTimeout(next, S[k][1]) };
    run = next; d.onclose = end; d.onclick = e => { if (e.target.id === 'sn-x') end(); else run?.() }; d.showModal(); next(); document.getElementById('sn-n').focus({ preventScroll: true });
  }
  return { play };
})();
