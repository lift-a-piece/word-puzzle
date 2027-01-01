// 翹課去哪裡：圖書館秘籍（2 句片語）、Wordle、找單字、填字遊戲。
// S.sa = 今天這一次 {d 日期, k 去哪裡, ok 完成了, …題目和進度}，關掉網頁也能接著玩；S.ph = 秘籍裡已經學過的片語（PH 的編號，所以 PH 只能往後加）
const Wander = (() => {
  const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  const WIN = 10, rnd = n => Math.floor(Math.random() * n), mix = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = rnd(i--); [a[i], a[j]] = [a[j], a[i]] } return a };
  const PH = [
    ['burn the midnight oil', 'to study or work until very late at night', '挑燈夜戰', 'With the final exam only two days away, she burned the midnight oil in the library.'],
    ['leave no stone unturned', 'to try every possible way to find or do something', '想盡一切辦法', 'The police left no stone unturned in their search for the missing boy.'],
    ['a blessing in disguise', 'something that seems bad at first but turns out to be good', '因禍得福', 'Missing the bus was a blessing in disguise, because I met my best friend on the next one.'],
    ['take something with a grain of salt', 'to not believe something completely', '對……半信半疑', 'You should take online reviews with a grain of salt.'],
    ['bite off more than you can chew', 'to try to do more than you are able to do', '貪多嚼不爛', 'He joined five clubs and soon realized he had bitten off more than he could chew.'],
    ['turn a blind eye to', 'to know about something wrong but do nothing about it', '對……視而不見', 'We cannot turn a blind eye to bullying at school.'],
    ['on the verge of', 'very close to doing something, or to something happening', '瀕臨、即將', 'Many species are on the verge of extinction.'],
    ['be at odds with', 'to disagree with someone, or to not match something', '與……不一致', 'His actions are at odds with his words.'],
    ['come to terms with', 'to slowly accept a sad or difficult situation', '接受、面對（困境）', 'It took her years to come to terms with the loss of her father.'],
    ['give someone the benefit of the doubt', 'to believe someone when you are not sure they are telling the truth', '姑且相信某人', 'I did not see what happened, so I gave him the benefit of the doubt.'],
    ['go the extra mile', 'to do more than you are expected to do', '付出額外的努力', 'Good teachers often go the extra mile to help their students.'],
    ['in the long run', 'after a long time; in the end', '從長遠來看', 'Learning a few words every day will help you more in the long run.'],
    ['a double-edged sword', 'something that has both good and bad effects', '雙面刃', 'Social media is a double-edged sword for young people.'],
    ['pave the way for', 'to make it possible for something to happen later', '為……鋪路', 'Her discovery paved the way for a new kind of medicine.'],
    ['take a toll on', 'to harm someone or something slowly over time', '對……造成損害', 'Staying up late every night will take a toll on your health.'],
    ['beat around the bush', 'to avoid saying directly what you mean', '拐彎抹角', 'Stop beating around the bush and tell me what you want.'],
    ['think outside the box', 'to think in a new and creative way', '跳脫框架思考', 'To solve this puzzle, you have to think outside the box.'],
    ['strike a balance between', 'to give the right amount of attention to two different things', '在……之間取得平衡', 'Students need to strike a balance between work and play.'],
    ['a drop in the ocean', 'a very small amount compared with what is needed', '杯水車薪', 'My donation was only a drop in the ocean, but every bit helps.'],
    ['get to the bottom of', 'to find the real cause of something', '查明真相', 'The reporter was determined to get to the bottom of the story.'],
    ['once in a blue moon', 'very rarely', '千載難逢、極少', 'My brother lives abroad and comes home only once in a blue moon.'],
    ['the tip of the iceberg', 'a small part of a much bigger problem', '冰山一角', 'The trash on this beach is just the tip of the iceberg.'],
    ['rise to the occasion', 'to show that you can deal with a difficult situation', '成功應付難關', 'Our captain was hurt, but the other players rose to the occasion.'],
    ['in the nick of time', 'just before it is too late', '在最後一刻', 'The doctor arrived in the nick of time and saved his life.'],
    ['sit on the fence', 'to avoid choosing between two sides', '保持中立、觀望', 'You cannot sit on the fence forever. Which plan do you support?'],
    ['cut corners', 'to do something in a cheaper or easier way, often badly', '偷工減料', 'The bridge fell because the builders had cut corners.'],
    ['miss the boat', 'to be too late to take a good chance', '錯失良機', 'Tickets sell out fast, so buy one today or you will miss the boat.'],
    ['hit the nail on the head', 'to say exactly the right thing', '一針見血', 'When you said I was afraid of failing, you hit the nail on the head.'],
    ['be in the same boat', 'to be in the same difficult situation as others', '處境相同', 'Nobody understood the math problem, so we were all in the same boat.'],
    ['spill the beans', 'to tell a secret, often by accident', '洩漏祕密', 'We planned a surprise party, but Tom spilled the beans.'],
    ['take something for granted', 'to forget how lucky you are to have something', '把……視為理所當然', 'We often take clean water for granted.'],
    ['against all odds', 'even though it seemed almost impossible', '儘管困難重重', 'Against all odds, the smallest team won the championship.'],
    ['keep a low profile', 'to avoid attracting attention', '保持低調', 'After skipping class, he tried to keep a low profile.'],
    ['learn the ropes', 'to learn how to do a job or activity', '學會訣竅', 'It took me two weeks to learn the ropes at my new job.'],
    ['jump to conclusions', 'to decide something too quickly, without all the facts', '太早下定論', 'Do not jump to conclusions before you hear both sides.'],
    ['speak volumes about', 'to show something very clearly without words', '充分說明', 'The way he treats waiters speaks volumes about his character.'],
    ['a far cry from', 'very different from something', '與……大不相同', 'This quiet town is a far cry from the busy city where I grew up.'],
    ['play it by ear', 'to decide what to do as things happen, without a plan', '見機行事', 'We have no plan for Sunday, so let us just play it by ear.'],
    ['bridge the gap between', 'to make the difference between two things smaller', '縮小……之間的差距', 'The program helps bridge the gap between rich and poor students.'],
    ['stand the test of time', 'to stay good or popular for a very long time', '經得起時間考驗', 'Great stories stand the test of time.'],
  ];
  const svg = p => `<svg viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`, sq = (x, y, f, t = '') => `<rect x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${f}" stroke="#5a3a12" stroke-width="1.5"/>${t && `<text x="${x + 6}" y="${y + 9.6}" text-anchor="middle" font-size="10" font-weight="700" fill="#3a2208">${t}</text>`}`;
  const GO = [
    ['lib', 'The library', 'Find a secret book and learn 2 difficult phrases.', svg('<path d="M24 12C19 8 12 7 5 8v29c7-1 14 0 19 4 5-4 12-5 19-4V8c-7-1-14 0-19 4z" fill="#8a2335" stroke="#5a3a12" stroke-width="1.5"/><path d="M24 14c-4-3-10-4-16-3.500v23c6-.5 12 .5 16 3.5 4-3 10-4 16-3.500v-23C34 10 28 11 24 14z" fill="#fff6dc"/><path d="M24 14v23M12 17c3 0 6 .5 8 2M12 23c3 0 6 .5 8 2M36 17c-3 0-6 .5-8 2M36 23c-3 0-6 .5-8 2" fill="none" stroke="#b98a3c" stroke-width="1.7"/>')],
    ['wordle', 'Wordle', 'Guess a secret word of 5 letters in 6 tries.', svg(sq(4, 11, '#6fae6a', 'W') + sq(18, 11, '#f0c04a', 'O') + sq(32, 11, '#cfc5ae', 'R') + sq(4, 25, '#6fae6a', 'W') + sq(18, 25, '#6fae6a', 'I') + sq(32, 25, '#6fae6a', 'N'))],
    ['find', 'Word search', 'Find 8 hidden words in a box of letters.', svg('<rect x="5" y="5" width="32" height="32" rx="5" fill="#fff6dc" stroke="#5a3a12" stroke-width="1.5"/><g font-size="9" font-weight="700" fill="#3a2208" text-anchor="middle"><text x="12" y="15">C</text><text x="21" y="15">K</text><text x="30" y="15">E</text><text x="12" y="25">R</text><text x="21" y="25">A</text><text x="30" y="25">S</text><text x="12" y="35">O</text><text x="21" y="35">N</text><text x="30" y="35">T</text></g><circle cx="29" cy="29" r="10" fill="#8ed0e055" stroke="#b9802a" stroke-width="3"/><path d="m36.5 36.5 7 7" stroke="#8a4a1a" stroke-width="4.5" stroke-linecap="round"/>')],
    ['cross', 'Crossword', 'Read the clues and fill in the crossing words.', svg(sq(4, 18, '#f6c9b8') + sq(18, 18, '#e7d9f0', 'A') + sq(32, 18, '#f6c9b8') + sq(18, 4, '#e7d9f0') + sq(18, 32, '#e7d9f0'))],
  ];
  const DIR = [[0, 1], [1, 0], [1, 1], [-1, 1]];
  let h = {}, a = null, after = null, cur = null;
  const save = () => h.save();
  const words = (lo, hi) => { const s = h.state(), seen = new Set(s.met || []), w = h.words().filter(x => /^[a-z]+$/.test(x.w) && x.w.length >= lo && x.w.length <= hi); return [...mix(w.filter(x => seen.has(x.w))).slice(0, 5), ...mix(w)].filter((x, i, l) => l.indexOf(x) === i) };   // 先用幾個玩家看過的字，當作複習

  /* 出題 */
  function makeFind() {
    for (;;) {
      const N = 10, g = Array.from({ length: N }, () => Array(N).fill('')), L = [];
      for (const { w } of words(4, 8)) {
        if (L.length === 8) break; if (L.some(x => x.w.includes(w) || w.includes(x.w))) continue;
        for (let t = 0; t < 60; t++) {
          const [dr, dc] = DIR[rnd(4)], r = rnd(N), c = rnd(N), er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
          if (er < 0 || er >= N || ec >= N || [...w].some((ch, i) => g[r + dr * i][c + dc * i] && g[r + dr * i][c + dc * i] !== ch)) continue;
          [...w].forEach((ch, i) => { g[r + dr * i][c + dc * i] = ch }); L.push({ w, r, c, dr, dc }); break;
        }
      }
      if (L.length === 8) return { g: g.map(r => r.map(x => x || 'abcdefghiklmnoprstuwy'[rnd(21)]).join('')), L, f: [] };
    }
  }
  function makeCross() {
    let best = null;
    for (let t = 0; t < 60; t++) {
      const pool = words(3, 8), m = new Map(), L = [], at = (r, c) => m.get(r + ',' + c);
      const put = (w, r, c, d) => { [...w].forEach((x, i) => m.set(d ? `${r + i},${c}` : `${r},${c + i}`, x)); L.push({ w, r, c, d }) };
      put(pool.find(x => x.w.length > 5)?.w || pool[0].w, 0, 0, 0);
      for (const { w } of pool) {
        if (L.length === 6) break; if (L.some(x => x.w === w)) continue; const O = [];
        for (const p of L) [...p.w].forEach((ch, i) => [...w].forEach((x, j) => {
          if (x !== ch) return; const d = 1 - p.d, R = p.d ? p.r + i : p.r - j, C = p.d ? p.c - j : p.c + i, q = i => d ? [R + i, C] : [R, C + i];
          if (at(...q(-1)) || at(...q(w.length))) return;
          for (let k = 0; k < w.length; k++) { const [r, c] = q(k), y = at(r, c); if (y ? y !== w[k] : d ? at(r, c - 1) || at(r, c + 1) : at(r - 1, c) || at(r + 1, c)) return }
          const rs = [...L, { w, r: R, c: C, d }], r0 = Math.min(...rs.map(x => x.r)), c0 = Math.min(...rs.map(x => x.c)), r1 = Math.max(...rs.map(x => x.r + (x.d ? x.w.length : 1))), c1 = Math.max(...rs.map(x => x.c + (x.d ? 1 : x.w.length)));
          if (r1 - r0 <= 10 && c1 - c0 <= 9) O.push([R, C, d]);
        }));
        if (O.length) put(w, ...O[rnd(O.length)]);
      }
      if (!best || L.length > best.length) best = L; if (L.length === 6) break;
    }
    const r0 = Math.min(...best.map(x => x.r)), c0 = Math.min(...best.map(x => x.c)); best.forEach(x => { x.r -= r0; x.c -= c0 }); best.sort((x, y) => x.r - y.r || x.c - y.c);
    const f = {}, cells = x => [...x.w].map((ch, i) => [x.d ? x.r + i : x.r, x.d ? x.c : x.c + i, ch]), giv = [];
    for (const x of best) { const [r, c, ch] = cells(x)[rnd(x.w.length)]; f[r + ',' + c] = ch; giv.push(r + ',' + c) }   // 每個字先給一個字母
    return { L: best, f, giv };
  }
  function make(k) {
    const s = h.state(); if (k === 'wordle') return { w: words(5, 5)[0].w, t: [] }; if (k === 'find') return makeFind(); if (k === 'cross') return makeCross();
    const had = s.ph ??= []; let n = PH.map((_, i) => i).filter(i => !had.includes(i)); if (n.length < 2) n = mix(PH.map((_, i) => i)); n = n.slice(0, 2); s.ph = [...new Set([...had, ...n])]; return { n, ok: 1 };
  }

  /* 畫面 */
  const note = (t, good) => { const n = $('wa-n'); n.textContent = t; n.className = good ? 'good' : '' };
  const def = w => h.word(w)?.e || '';
  function won(t) { if (a.ok) return; a.ok = 1; h.earn(WIN); save(); note(`${t} You get ${WIN} coins.`, 1); foot(); $('wa-go').focus({ preventScroll: true }) }
  function foot() { const b = $('wa-go'); b.textContent = a.ok ? 'Go back to school' : 'Go back (you can play later today)'; b.className = a.ok ? 'main' : '' }
  function keys(press, color = {}) {
    const k = el('div', 'kb'); for (const r of ['qwertyuiop', 'asdfghjkl', '>zxcvbnm<']) { const d = el('div'); for (const c of r) { const b = el('button', c === '>' || c === '<' ? 'w' : color[c] || '', c === '>' ? 'Enter' : c === '<' ? '⌫' : c); b.type = 'button'; if (c === '<') b.setAttribute('aria-label', 'Delete'); if (color[c]) b.setAttribute('aria-label', `${c}, ${WHY[color[c]]}`); b.onclick = () => press(c); d.append(b) } k.append(d) } return k;
  }
  const WHY = { y: 'right place', m: 'wrong place', n: 'not in the word' };
  const mark = (g, w) => { const o = Array(5).fill('n'), l = [...w]; [...g].forEach((c, i) => { if (c === w[i]) { o[i] = 'y'; l[i] = '' } }); [...g].forEach((c, i) => { const j = l.indexOf(c); if (o[i] === 'n' && j >= 0) { o[i] = 'm'; l[j] = '' } }); return o };
  const VIEW = {
    lib(x) {
      const b = el('div', 'bk'); b.append(el('p', 'bk-t', 'The Secret Book of Phrases'));
      for (const i of a.n) { const [p, e, z, s] = PH[i], d = el('section'); d.append(el('h3', '', p), el('p', 'bk-e', e)); const c = el('p', 'bk-z', z); c.lang = 'zh-Hant'; d.append(c, el('p', 'bk-s', s)); const l = el('button', '', 'Listen'); l.type = 'button'; l.onclick = () => h.say(`${p}. ${s}`); d.append(l); b.append(d) }
      x.append(b); const n = (h.state().ph || []).length; note(`Your secret book now has ${n} of ${PH.length} phrases. You can read it again in My Backpack.`, 1);
    },
    wordle(x) {
      let buf = ''; const end = () => a.t.includes(a.w) || a.t.length > 5;
      const g = el('div', 'wl'), draw = live => {
        g.replaceChildren(...Array.from({ length: 6 }, (_, r) => { const t = a.t[r], m = t && mark(t, a.w), d = el('div', live && r === a.t.length - 1 ? 'new' : ''); d.setAttribute('role', 'img'); d.setAttribute('aria-label', t ? [...t].map((c, i) => `${c}, ${WHY[m[i]]}`).join('; ') : `Try ${r + 1}, empty`); for (let i = 0; i < 5; i++) { const c = el('i', m ? m[i] : '', t ? t[i] : r === a.t.length ? buf[i] || '' : ''); c.style.setProperty('--i', i); d.append(c) } return d }));
        const col = {}; for (const t of a.t) mark(t, a.w).forEach((m, i) => { if (!(col[t[i]] === 'y' || col[t[i]] === 'm' && m === 'n')) col[t[i]] = m }); const k = keys(press, col); x.querySelector('.kb')?.replaceWith(k); return k;
      };
      const say = () => { if (a.t.includes(a.w)) return a.ok ? note(`You found it! ${a.w}: ${def(a.w)}`, 1) : won(`You found it! ${a.w}: ${def(a.w)}.`); if (end()) { a.ok = 1; save(); foot(); return note(`The word was “${a.w}”: ${def(a.w)}. Now you know it!`) } note(a.t.length > 2 ? `Clue: ${def(a.w)}` : a.t.length ? `${6 - a.t.length} tries left. You get a clue after 3 tries.` : 'Green: right place. Yellow: wrong place. Grey: not in the word.') };
      const press = c => { if (end()) return; if (c === '<') buf = buf.slice(0, -1); else if (c === '>') { if (buf.length < 5) return note('You need 5 letters.'); a.t.push(buf); buf = ''; save(); draw(1); return say() } else if (buf.length < 5) buf += c; draw() };
      x.append(g, el('div', 'kb')); draw(); say(); return press;
    },
    find(x) {
      const N = a.g.length, g = el('div', 'wsr'), l = el('ul', 'wsr-l'), B = []; let from = null;
      const line = (p, q) => { const dr = q[0] - p[0], dc = q[1] - p[1], n = Math.max(Math.abs(dr), Math.abs(dc)); return dr && dc && Math.abs(dr) !== Math.abs(dc) ? [p] : Array.from({ length: n + 1 }, (_, i) => [p[0] + Math.sign(dr) * i, p[1] + Math.sign(dc) * i]) };
      const lit = L => B.forEach((b, i) => b.classList.toggle('on', L.some(([r, c]) => r * N + c === i)));
      const draw = () => { a.L.forEach((w, k) => { if (a.f.includes(w.w)) [...w.w].forEach((_, i) => { const b = B[(w.r + w.dr * i) * N + w.c + w.dc * i]; b.style.setProperty('--h', k * 47 % 360); b.classList.add('got') }) }); l.replaceChildren(...a.L.map(w => { const on = a.f.includes(w.w), e = el('li', on ? 'got' : ''); e.append(el('b', '', w.w), el('small', '', def(w.w))); return e })); if (a.f.length === a.L.length) a.ok ? note('You found all the words!', 1) : won('You found all the words!'); else note(`${a.f.length} of ${a.L.length} words found. Drag across a word, or tap its first and last letters.`) };
      const tryLine = (p, q) => { const L = line(p, q), t = L.map(([r, c]) => a.g[r][c]).join(''), u = [...t].reverse().join(''), w = a.L.find(w => !a.f.includes(w.w) && (w.w === t || w.w === u)); if (!w) return false; const o = a.L.indexOf(w); if (w.w === t) [w.r, w.c, w.dr, w.dc] = [L[0][0], L[0][1], Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])]; else [w.r, w.c, w.dr, w.dc] = [q[0], q[1], Math.sign(p[0] - q[0]), Math.sign(p[1] - q[1])]; a.L[o] = w; a.f.push(w.w); save(); draw(); return true };
      g.style.setProperty('--n', N);
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const b = el('button', '', a.g[r][c]); b.type = 'button'; b.setAttribute('aria-label', `${a.g[r][c]}, row ${r + 1}, column ${c + 1}`); b.tabIndex = r + c ? -1 : 0; b.onkeydown = e => { const d = { ArrowUp: -N, ArrowDown: N, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); const t = B[r * N + c + d]; if (t && !(Math.abs(d) === 1 && (c + d < 0 || c + d >= N))) { b.tabIndex = -1; t.tabIndex = 0; t.focus() } } }; b.onclick = e => { if (!e.detail) tap([r, c]) }; B.push(b); g.append(b) }
      const tap = p => { if (!from) { from = p; return lit([p]) } const f = from; from = null; if (f[0] === p[0] && f[1] === p[1]) return lit([]); if (tryLine(f, p)) lit([]); else { from = p; lit([p]) } };
      let drag = null, last = null; const cell = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.wsr button'), i = B.indexOf(b); return i < 0 ? null : [Math.floor(i / N), i % N] };
      g.onpointerdown = e => { const p = cell(e); if (!p) return; g.setPointerCapture(e.pointerId); drag = last = p; if (!from) lit([p]) };
      g.onpointermove = e => { if (!drag) return; const p = cell(e); if (p && (p[0] !== last[0] || p[1] !== last[1])) { last = p; lit(line(drag, p)) } };
      g.onpointerup = () => { if (!drag) return; const d = drag, p = last; drag = null; if (d[0] === p[0] && d[1] === p[1]) return tap(p); from = null; tryLine(d, p); lit([]) };
      g.onpointercancel = () => { drag = null; lit([]) };
      x.append(g, l); draw();
    },
    cross(x) {
      const cells = w => [...w.w].map((_, i) => w.d ? `${w.r + i},${w.c}` : `${w.r},${w.c + i}`), R = Math.max(...a.L.map(w => w.r + (w.d ? w.w.length : 1))), C = Math.max(...a.L.map(w => w.c + (w.d ? 1 : w.w.length)));
      const ans = {}; a.L.forEach(w => cells(w).forEach((k, i) => { ans[k] = w.w[i] })); const num = {}; let n = 0; for (const w of a.L) num[`${w.r},${w.c}`] ??= ++n;
      const g = el('div', 'cw'), l = el('ol', 'cw-l'), B = {}; g.style.setProperty('--c', C); let w = a.L[0], at = null;
      const right = w => cells(w).every(k => a.f[k] === ans[k]), free = w => cells(w).find(k => !a.f[k]) || cells(w).find(k => a.f[k] !== ans[k]) || cells(w)[0];
      const clue = w => `${num[`${w.r},${w.c}`]} ${w.d ? 'Down' : 'Across'}`;
      const pick = (v, k) => { w = v; at = k || free(v); draw() };
      const draw = () => {
        for (const k in B) { const full = a.L.filter(w => cells(w).includes(k)), ok = full.some(right); B[k].lastChild.textContent = a.f[k] || ''; B[k].className = [ok && 'ok', a.giv.includes(k) && 'giv', !a.ok && cells(w).includes(k) && 'sel', !a.ok && k === at && 'at', !ok && a.f[k] && full.some(w => cells(w).every(k => a.f[k])) && a.f[k] !== ans[k] && 'bad'].filter(Boolean).join(' '); B[k].setAttribute('aria-label', `${full.map(clue).join(', ')}: ${a.f[k] || 'empty'}`) }
        l.replaceChildren(...a.L.map(v => { const e = el('li', right(v) ? 'ok' : v === w && !a.ok ? 'sel' : ''), b = el('button'); b.type = 'button'; b.append(el('b', '', clue(v)), el('span', '', `${def(v.w)} (${v.w.length} letters)`)); b.onclick = () => pick(v); e.append(b); return e }));
        if (a.L.every(right)) a.ok ? note('You solved the crossword!', 1) : (a.ok = 0, won('You solved the crossword!')); else note(`${clue(w)}: ${def(w.w)}`);
      };
      const press = c => { if (a.ok || c === '>') return; const S = cells(w), i = S.indexOf(at), lock = k => a.giv.includes(k) || a.L.some(v => cells(v).includes(k) && right(v)); if (c === '<') { if (a.f[at] && !lock(at)) delete a.f[at]; else if (i > 0) { at = S[i - 1]; if (!lock(at)) delete a.f[at] } } else { if (!lock(at)) a.f[at] = c; if (right(w)) { const v = a.L.find(v => !right(v)); if (v) { w = v; at = free(v) } } else at = S.slice(i + 1).find(k => !lock(k)) || at } save(); draw() };
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const k = `${r},${c}`; if (!ans[k]) { g.append(el('span')); continue } const b = el('button'); b.type = 'button'; b.append(el('small', '', num[k] || ''), el('b')); b.onclick = () => { const v = a.L.filter(w => cells(w).includes(k)); pick(at === k && v.length > 1 ? v.find(x => x !== w) : v.includes(w) ? w : v[0], k) }; B[k] = b; g.append(b) }
      x.append(g, keys(press), l); at = free(w); draw(); return press;
    },
  };
  function show() {
    const k = a.k, x = $('wa-x'); x.replaceChildren(); $('wa-h').textContent = GO.find(z => z[0] === k)[1]; $('wa-n').textContent = ''; $('wa').dataset.k = k; foot(); cur = VIEW[k](x) || null; foot(); if (!$('wa').open) $('wa').showModal(); $('wa').scrollTop = 0; $('wa-h').focus({ preventScroll: true });
  }
  /* 選地方：選了才付錢 */
  function choose() {
    const d = $('wg'); $('wg-l').replaceChildren(...GO.map(([k, t, s, i]) => { const b = el('button'); b.type = 'button'; b.innerHTML = i; const q = el('span'); q.append(el('b', '', t), el('small', '', s)); b.append(q); b.onclick = () => { if (h.why()) return d.close(); d.close(); start(k) }; return b })); $('wg-c').innerHTML = `<i class="coin" aria-hidden="true"></i>${h.cost()}`; d.showModal(); d.scrollTop = 0;
  }
  function start(k) { const run = h.pay(); if (!run) return; const s = h.state(); a = s.sa = { d: h.today(), k, ok: 0, ...make(k) }; save(); after = () => Sneak.play([3], run, h.still()); Sneak.play([1, 2], show, h.still()) }
  const mine = () => { const x = h.state()?.sa; return x && x.d === h.today() ? x : null };
  function again() { a = mine(); if (a) show() }
  /* 書包 Help 頁：今天去的地方，和秘籍裡的片語 */
  function fill() {
    const m = mine(), b = $('sk-b'), p = h.state()?.ph || []; b.hidden = !m; if (m) b.textContent = m.k === 'lib' ? 'Read today’s phrases' : m.ok ? `See your ${GO.find(z => z[0] === m.k)[1]}` : `Keep playing ${GO.find(z => z[0] === m.k)[1]}`;
    b.onclick = () => { $('bagd').close(); again() }; $('ph-n').textContent = `${p.length} of ${PH.length}`; $('ph-0').hidden = p.length > 0;
    $('ph-l').replaceChildren(...p.filter(i => PH[i]).map(i => { const d = el('details'), s = el('summary', '', PH[i][0]), z = el('p', 'bk-z', PH[i][2]); z.lang = 'zh-Hant'; d.append(s, el('p', '', PH[i][1]), z, el('p', 'bk-s', PH[i][3])); return d }));
  }
  function init(x) {
    h = x; const w = $('wa'); w.querySelector('.x').onclick = $('wa-go').onclick = () => w.close(); $('wg').querySelector('.x').onclick = () => $('wg').close();
    w.onclose = () => { cur = null; speechSynthesis?.cancel?.(); const f = after; after = null; f?.() };
    w.addEventListener('keydown', e => { if (!cur || e.ctrlKey || e.metaKey || e.altKey) return; if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); cur(e.key.toLowerCase()) } else if (e.key === 'Backspace') { e.preventDefault(); cur('<') } else if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); cur('>') } });
  }
  return { init, choose, again, fill, PH };
})();
