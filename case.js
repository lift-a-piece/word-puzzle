// 辦案地圖：在 5000 單第一個世界，每學會 25 個字（一張拼圖）找到一條線索，十個地點各兩條。S.cs = 看過幾條，沒有這一格 = 還沒看過開場。
// 地點照建中真正的位置（看 campus.js 的 P）。故事是虛構的，{n} 會換成玩家的名字。
const Case = (() => {
  const $ = i => document.getElementById(i), EACH = 25;
  // [地點, 圖片上的中心 x, y]
  const AT = [['Art Gallery', 188, 950], ['Library', 160, 700], ['Tennis Courts', 185, 320], ['Ziqiang Building', 300, 320], ['Basketball Courts', 570, 255], ['Music Building', 590, 150], ['Great Hall', 1026, 180], ['Running Track', 850, 465], ['Mingdao Building', 1300, 480], ['Red House', 808, 800]];
  const INTRO = [
    ['The case map', 'Lex opened an old map of the school. “This is our case map,” Lex said. “The Word Eater turned off every light in the school. Then he sent ten ghosts to guard ten parts of the school.”', -1],
    ['The forest', '“The Word Eater hung six huge paintings in the Red House,” Lex said. “The Guardian of Life is locked in the first painting. A forest grew out of that painting and covered the whole school.”', 9],
    ['Our first stop', 'Lex pointed at the Art Gallery, at the bottom left of the map. “We will start in the Art Gallery. Each time you finish a puzzle, we will find one clue about the Word Eater.”', 0],
    ['Turn on the lights', '“After two puzzles, the ghost in the Art Gallery will run away, and the lights in the Art Gallery will come back on. Then we will go to the Library. The Red House is our last stop. There, we will save the Guardian of Life.”', 1]];
  // [房間或細節, 內容]
  const CLUES = [
    ['The gallery', 'You and Lex entered the art gallery. Yesterday, the paintings on the walls showed flowers and mountains. Tonight, every painting showed a student. “Those were real students,” Lex said. “If the Word Eater touches you, you turn into a painting.”'],
    ['The English classroom', 'In the English classroom, a small piece of paper lay on the teacher’s desk. Five words were written on the paper in red ink: “I am on your side.” There was no name at the bottom of the note. Lex named the writer Red Pen.'],
    ['The reading room', 'In the library, every book still had its words. “The Word Eater attacked the whole school, but he did not attack the library,” Lex said. “Why?” You wrote Lex’s question in your notebook.'],
    ['The archive room', 'Upstairs, in the archive room, a long sheet of paper lay on the floor. The names of all the students were printed on the paper in black. You picked it up. In the middle of the page, one name had a thick red circle around it. It was your name: {n}.'],
    ['The baseball field', 'Rain had turned the baseball field beside the tennis courts to mud. Huge claw marks crossed the field, and each one was longer than your arm. The Word Eater had walked toward the tennis courts.'],
    ['The gate of the tennis courts', 'You followed the claw marks across the mud. Just before the tennis courts, the claw marks stopped. After that, the only marks in the mud were a man’s shoe prints.'],
    ['An empty hallway', 'A flashlight was shining on the floor of an empty hallway. Beside the flashlight lay the night guard’s notebook. The last page said: “11:30. I know who the Word Eater is. His name is” After that, there was only a long line of ink, running off the page.'],
    ['The hallway wall', 'You picked up the flashlight and pointed it at the wall. A new painting hung there. It showed the night guard, holding out his hand for his notebook. The Word Eater had touched the guard before he could write the name.'],
    ['Midnight', 'At midnight, you heard a ball on the basketball court. Bounce. Bounce. Nobody was playing. The ball rolled out of the dark and stopped at your feet.'],
    ['A note on the ball', 'A note from Red Pen was taped to the ball: “Don’t look at the top floor of the Music Building.” You and Lex looked up at the Music Building. On the top floor, a light was on in the music room.'],
    ['The music room', 'From the stairs of the Music Building, you heard the school song on the piano. You opened the door of the music room, and the music stopped. Nobody was sitting at the piano, but the piano chair was still warm.'],
    ['The art room', 'One floor below the music room, in the art room, the brushes were still wet with paint. An empty picture frame stood in the middle of the room. On the card under the frame was your name: {n}.'],
    ['The door of the hall', 'Red Pen had left a note on the door of the Great Hall: “The Word Eater is coming up the stairs. Hide behind the stage curtain!” You and Lex ran to the stage.'],
    ['Behind the curtain', 'The Word Eater walked onto the stage. One of his claws touched the curtain, just in front of your face. Then he turned and left. Did the Word Eater know you were behind the curtain?'],
    ['Steps in the fog', 'You and Lex crossed the running track in the fog. Behind you, somebody was walking too. When you ran, the steps ran. When you stopped, the steps stopped.'],
    ['Something on the ground', 'You turned around and pointed the flashlight at the track. Nobody was there. Then something on the ground shone in the light. It was a key. A paper label was tied to the key, and it said: “All doors.”'],
    ['The long hallway', 'You sat down in the long hallway and opened your notebook. On a clean page, you wrote: “Suspect 1: the night guard. He carries keys.” Then you stopped writing. The night guard was a painting now. He could not drop a key.'],
    ['The last classroom', 'In the last classroom, the blackboard was clean. You looked down to close your notebook. When you looked up, big white letters covered the whole blackboard: “WELCOME, {n}.” Chalk dust was still falling.'],
    ['The fire', 'The Red House was on fire! You ran upstairs, past the principal’s office. Through the smoke, you saw a painting of the principal on the wall. His mouth was open in a scream. “The principal is a victim too!” Lex cried.'],
    ['The second painting', 'You carried the Guardian of Life out of the fire. “The night guard is innocent,” said the Guardian. “His key opens only the front gate.” Outside, the forest disappeared. Then you heard a crack behind you. A painting of the sea hung on the wall of the Red House. The painting broke in two, and real sea water rushed out.']];
  // [從第幾條開始認識, 名字, 介紹]
  const WHO = [[0, 'You', 'The Unsealer. You are looking for the Word Eater.'], [0, 'Lex', 'A fox with owl wings. He is your guide.'], [0, 'The Word Eater', 'A monster. He ate the words of the school. Nobody knows who he is.'], [0, 'The Guardian of Life', 'One of the six guardians. Locked in a painting in the Red House.', 'One of the six guardians. You saved this guardian from the Red House.'], [2, 'Red Pen', 'Somebody who writes notes to help you, always in red ink. You have never seen Red Pen.'], [7, 'The night guard', 'He learned the Word Eater’s name. Then the Word Eater turned him into a painting.', 'He is innocent. His key opens only the front gate. The Word Eater turned him into a painting.'], [19, 'The principal', 'You found a painting of him in the Red House. He is a victim too.']];
  let h = {}, T = 0;
  const S = () => h.state(), have = (s = S()) => s ? Math.min(CLUES.length, Math.floor(h.count(s) / EACH)) : 0, fill = t => t.replaceAll('{n}', h.name());
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  // 地點的圖：第一條線索時還是黑的，第二條燈就亮了；紅樓用失火和天亮的圖
  const pic = (e, p, lit) => { if (p < 0) { e.style.cssText = 'background:url(world/campus-w0-night.webp) 50% 60%/cover'; return } const red = p === 9 && lit !== null, z = 3.2; if (red) { e.style.cssText = `background:url(world/redhouse-${lit ? 'safe' : 'fire'}.webp) 50% 40%/cover`; return }
    const put = () => { const w = e.clientWidth, H = e.clientHeight; if (!w) return; const [, x, y] = AT[p], a = (c, m, b) => Math.max(0, Math.min(100, (c / m * b - m0(b, m, w, H)) / (b - 2 * m0(b, m, w, H)) * 100)); e.style.backgroundPosition = `${a(x, 1404, w * z)}% ${a(y, 1120, w * z * 1120 / 1404)}%` }, m0 = (b, m, w, H) => (m === 1404 ? w : H) / 2;
    e.style.cssText = `background:url(world/campus-w0-${lit ? 'day' : 'night'}.webp) 50% 50%/${z * 100}% auto`; requestAnimationFrame(put) };
  // 一頁一頁看：list = [{p 地點, lit, top 小字, h 標題, t 內容}]，看完回傳
  const show = (list, last) => new Promise(done => {
    const d = $('csd'); let i = 0; const quiet = () => { if (h.voice) speechSynthesis.cancel() };
    const draw = () => { const x = list[i], more = i < list.length - 1; quiet(); pic($('cs-p'), x.p, x.lit); $('cs-k').textContent = x.top; $('cs-h').textContent = x.h; $('cs-t').textContent = fill(x.t); $('cs-go').textContent = more ? 'Next' : last; d.scrollTop = 0; if (!h.still()) $('cs-b').animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'ease-out' }) };
    $('cs-say').hidden = !h.voice; $('cs-say').onclick = () => h.say(fill(list[i].t)); $('cs-go').onclick = () => { if (++i < list.length) draw(); else d.close() }; d.querySelector('.x').onclick = () => d.close();
    d.onclose = () => { quiet(); done() }; draw(); try { d.showModal(); $('cs-go').focus({ preventScroll: true }) } catch { done() }
  });
  const clue = n => { const p = (n - 1) >> 1; return { p, lit: n % 2 === 0, top: `Clue ${n} of ${CLUES.length} · ${AT[p][0]}`, h: CLUES[n - 1][0], t: CLUES[n - 1][1] } };
  const open = () => h.on && h.level() === 4;
  async function intro() { const s = S(), n = have(s); await show(INTRO.map(([a, t, p], i) => ({ p, lit: p === 9 ? null : false, top: `Case map · ${i + 1} of ${INTRO.length}`, h: a, t })), n ? 'Start the case' : 'Go to the Art Gallery'); if (s !== S() || s.cs != null) return; s.cs = n; h.save(); if (n) await book() }
  // 第一次玩 5000 單時，等畫面空下來才講開場
  function begin(k = 0) { clearTimeout(T); if (!open() || !S() || S().cs != null || k > 200) return; if (!h.free()) { T = setTimeout(() => begin(k + 1), 1500); return } intro() }
  // 拼完一張：把新找到的線索拿出來看
  async function found() { const s = S(); if (!open() || !s || document.querySelector('dialog[open]')) return; if (s.cs == null) { s.cs = Math.max(0, have(s) - 1) } const n = have(s); if (n <= s.cs) return; const a = s.cs; s.cs = n; h.save(); h.sound(); await show(Array.from({ length: n - a }, (_, i) => clue(a + i + 1)), 'Write it in my notebook') }
  // 線索筆記本：全部找到的線索，照地點排，還有人物表
  const book = () => new Promise(done => {
    const d = $('csn'), n = have(), box = $('cn-l'), who = el('ul', 'cn-w'); $('cn-n').textContent = `${n} of ${CLUES.length} clues`; box.replaceChildren();
    for (const [a, b, x, y] of WHO) if (n >= a) { const t = y && n >= CLUES.length ? y : x; const li = el('li'); li.append(el('b', '', b), el('span', '', t)); who.append(li) }
    AT.forEach(([name], p) => { const c = el('section', n > p * 2 ? '' : 'no'), i = el('div', 'cn-p'); pic(i, p, n > p * 2 + 1); if (n > p * 2) c.append(i); c.append(el('h3', '', `${p + 1}. ${name}`)); for (const k of [1, 2]) if (n >= p * 2 + k) c.append(el('h4', '', CLUES[p * 2 + k - 1][0]), el('p', '', fill(CLUES[p * 2 + k - 1][1]))); if (n < p * 2 + 2) c.append(el('p', 'cn-q', n > p * 2 ? 'One more clue is hidden here. Finish 1 more puzzle.' : 'No clues yet.')); box.append(c) });
    if (S().cn !== n) { S().cn = n; h.save() } $('cn-who').replaceChildren(who); d.querySelector('.x').onclick = $('cn-x').onclick = () => d.close(); d.onclose = () => done(); d.showModal(); d.scrollTop = 0
  });
  // 筆記本的圖：皮革封面、書籤和放大鏡。S.cn = 上次打開筆記本時有幾條線索，多出來的就亮紅點
  const ART = '<svg class="cs-art" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="csA" x2="1" y2="1"><stop stop-color="#b5432f"/><stop offset="1" stop-color="#6d1a22"/></linearGradient><linearGradient id="csB" x2="0" y2="1"><stop stop-color="#ffe9a6"/><stop offset="1" stop-color="#d28a22"/></linearGradient><radialGradient id="csC" cx=".35" cy=".3"><stop stop-color="#fff"/><stop offset="1" stop-color="#8fd0e6"/></radialGradient></defs><g stroke="#3d0d12" stroke-width="2" stroke-linejoin="round"><path d="M15 9h33a3 3 0 0 1 3 3v42H18a5 5 0 0 1-5-5V11z" fill="#fff3d2"/><path d="M12 6h32a4 4 0 0 1 4 4v38a3 3 0 0 1-3 3H14a4 4 0 0 1-4-4V8a2 2 0 0 1 2-2z" fill="url(#csA)"/><path d="M10 8a2 2 0 0 1 2-2h5v45h-3a4 4 0 0 1-4-4z" fill="#8a2430"/></g><path d="M37 6h6v17l-3-3-3 3z" fill="#f6c552" stroke="#7a4308" stroke-width="1.300"/><path d="M28 15c4 0 6.500 2.300 6.500 5.500 0 4.300-5 4.300-5 8h-3.500c0-5 4.700-5.200 4.700-7.700 0-1.300-1-2.300-2.700-2.300-1.800 0-2.800 1.100-3 2.800l-3.600-.6C21.800 17.300 24 15 28 15z" fill="url(#csB)"/><circle cx="27.800" cy="33" r="2.300" fill="url(#csB)"/><path d="m50 51 9 9" stroke="#5a2c0c" stroke-width="7" stroke-linecap="round"/><path d="m50 51 9 9" stroke="#c98a35" stroke-width="3.500" stroke-linecap="round"/><circle cx="43" cy="43" r="11" fill="url(#csC)" fill-opacity=".92" stroke="#7a4308" stroke-width="5.500"/><circle cx="43" cy="43" r="11" fill="none" stroke="#ffd66b" stroke-width="3"/><path d="M37.500 41a6 6 0 0 1 4.500-4" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>';
  const fresh = (s = S()) => s ? s.cs == null ? 1 : Math.max(0, have(s) - (s.cn || 0)) : 0;
  const notes = async () => { const s = S(); if (!s) return; if (s.cs == null) await intro(); else await book(); h.shown?.() };
  return { init: x => { h = x }, begin, found, notes, art: ART, fresh, have, places: AT.map(x => x[0]), total: CLUES.length };
})();
