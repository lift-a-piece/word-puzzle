// 照片猜字（Use a word to describe …）和經驗值。答案和 XP 都由資料庫判斷，這裡只負責畫面。
const Guess = (() => {
  const { rpc, el } = Community, $ = i => document.getElementById(i);
  const TEXT = { Q_WORD: 'Please type one English word, with no spaces.', OWN: 'This is your own question.', SIGN_IN: 'Please sign in first.', GONE: 'This question is not available anymore.' };
  let on = false, code = null, gone = 0, n = 12, I = null, v = 0, ending = false, draft = '', X = null, timer, h = {};
  const say = e => TEXT[e.message] || Community.message(e), me = () => !!Community.name();

  /* ---------- 猜字 ---------- */
  function show(c, g, total) {                // 每次畫面更新都會呼叫
    const box = $('quiz'); gone = g; n = total;
    if (!on || !c) { code = null; I = null; v++; box.hidden = true; return box.replaceChildren() }
    if (c === code) { if (I) { end(); paint() } return }
    code = c; I = null; draft = ''; ending = false; box.hidden = true; const k = ++v;
    rpc('quiz_info', { p_code: c }).then(r => { if (k !== v) return; I = r; if (!I) return; end(); paint() }).catch(() => {});
  }
  function end() {
    if (gone < n || I.done || I.own || !me() || ending) return; ending = true; const k = v;
    rpc('quiz_end', { p_code: code }).then(r => { if (k !== v || !r) return; I = r; paint(true); xp() }).catch(() => { ending = false });
  }
  function paint(fresh) {
    const box = $('quiz'), won = gone >= n, out = [el('p', { className: 'qz-q' }, 'Use a word to describe ', el('b', { textContent: I.topic }), '.')], p = (t, c) => out.push(el('p', { className: c || '', textContent: t }));
    const typing = box.contains(document.activeElement) && document.activeElement.id === 'qz-in';
    box.hidden = false;
    if (I.own) { p(`Your secret word is “${I.word}”.`); p(I.n ? `${I.hits} of ${I.n} ${I.n === 1 ? 'player' : 'players'} guessed it.` : 'No one has finished with a guess yet.', 'hint') }
    else if (I.done) {
      if (I.right) p(`You got it! The word is “${I.word}”. +${I.worth} XP`, 'y'); else p(I.guess ? `You said “${I.guess}”. The word is “${I.word}”.` : `The word is “${I.word}”.`);
      if (I.n) p(`${I.hits} of ${I.n} ${I.n === 1 ? 'player' : 'players'} guessed it.`, 'hint');
    } else if (I.guess) p(`Your guess is “${I.guess}”. Finish the puzzle to see if you are right!`);
    else if (!me()) p(won ? 'Sign in to see the answer next time, and to earn XP for a right guess.' : 'Sign in before you finish this picture to make a guess and earn XP.', 'hint');
    else if (won) p('Checking the answer…', 'hint');
    else {
      const inp = el('input', { id: 'qz-in', maxLength: 20, autocomplete: 'off', spellcheck: false, autocapitalize: 'none', value: draft }), err = el('p', { className: 'err' }), go = el('button', { type: 'submit', className: 'main', textContent: 'Guess' }), f = el('form', { noValidate: true }, inp, go);
      inp.setAttribute('aria-label', 'Your word'); inp.setAttribute('aria-describedby', 'qz-h'); err.setAttribute('role', 'alert'); inp.oninput = () => { draft = inp.value };
      f.onsubmit = async e => {
        e.preventDefault(); err.textContent = ''; if (!/^[a-z]+(['’-][a-z]+)?$/i.test(inp.value.trim()) || inp.value.trim().length < 2) { err.textContent = TEXT.Q_WORD; return inp.focus() }
        go.disabled = true; const k = v; try { const r = await rpc('quiz_guess', { p_code: code, p_word: inp.value.trim(), p_gone: gone, p_total: n }); if (k === v) { I = r; paint(); end() } } catch (x) { go.disabled = false; err.textContent = say(x) }
      };
      out.push(el('p', { id: 'qz-h', className: 'hint', textContent: `It has ${I.letters} letters${gone >= n / 2 ? ` and starts with “${I.first}”` : ''}. You have one guess. Right now it is worth ${30 + Math.round(120 * (n - gone) / n)} XP, and less after each piece.` }), f, err);
    }
    box.replaceChildren(...out); box.classList.toggle('pop', !!fresh && !!I.right); if (typing) { const i = $('qz-in'); i?.focus({ preventScroll: true }); i?.setSelectionRange(99, 99) }
  }

  /* ---------- 經驗值 ---------- */
  function draw(up) {
    const b = $('xp'); b.hidden = !X; if (!X) return; const a = X.xp - X.from, z = X.next - X.from;
    b.replaceChildren(el('p', {}, el('b', { textContent: `Level ${X.level}` }), ` ${X.xp} XP`), el('div', { className: 'bar' }, el('i', { style: `width:${a / z * 100}%` })), el('span', { textContent: up ? `Level up! You are now level ${X.level}.` : `${X.next - X.xp} XP to level ${X.level + 1}` }));
  }
  const take = (r, who) => { if (who !== Community.name()) return; const up = X && r.level > X.level; X = r; draw(up) };
  function xp() { if (!on || !me()) { X = null; return draw() } const w = Community.name(); rpc('xp_mine').then(r => take(r, w)).catch(() => {}) }
  const soon = () => { clearTimeout(timer); timer = setTimeout(xp, 2500) };      // 等學會的字先送出
  const map = k => { if (!on || !me()) return; const w = Community.name(); rpc('xp_map', { p_key: k }).then(r => take(r, w)).catch(() => {}) };
  /* 名字旁邊的等級。list = [[名字, 元素], …] */
  function tag(list) {
    list = list.filter(x => x[0] && x[1]); if (!on || !list.length) return;
    rpc('xp_names', { p_names: [...new Set(list.map(x => x[0].toLowerCase()))].slice(0, 100) }).then(r => { for (const [w, e] of list) { const l = r[w.toLowerCase()]; if (l && !e.querySelector('.lv')) { const s = el('span', { className: 'lv', textContent: `Lv ${l}` }); s.setAttribute('aria-label', `Level ${l}`); e.append(' ', s) } } }).catch(() => {});
  }
  function account() { X = null; draw(); if (!on) return; xp(); if (code) { const c = code; code = null; show(c, gone, n) } }
  function init() {
    if (!Community.on) return; rpc('xp_mine').then(() => true, e => /permission denied|SIGN_IN/.test(e.message)).then(y => { on = y; $('m-quiz').hidden = !y; if (y) { xp(); h.ready?.() } });
  }
  return { init: o => { h = o; init() }, show, map, soon, tag, account, xp: () => X?.xp ?? null, total: async () => { const w = Community.name(); await new Promise(r => setTimeout(r, 1800)); try { const r = await rpc('xp_mine'); take(r, w); return r.xp } catch { return 0 } }, rows: () => X ? [['Level', X.level], ['XP', X.xp]] : [] };
})();
