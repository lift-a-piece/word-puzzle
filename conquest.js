// Word Conquest：雙人即時對戰。規則由資料庫判定（supabase 的 duel_ 開頭功能），這裡負責畫面、出題和同步。
const Conquest = (() => {
  const $ = i => document.getElementById(i), KEEP = 'word-puzzle-duel', N = 5, WAIT = 3000;
  const { rpc, el, twice } = Community;
  const NAME = { b: 'Blue', r: 'Red' };
  const TEXT = {
    NO_ROOM: 'We cannot find this room. Check the code with your friend.',
    ROOM_FULL: 'This room already has two players.',
    IN_GAME: 'You are still in another match. Finish it or leave it first.',
    MANY_ROOMS: 'You have made many rooms. Please try again in an hour.',
    SIGN_IN: 'Please sign in first.',
  };
  const say = e => TEXT[e.message] || 'We cannot reach the match right now. Please check your connection and try again.';
  let h = {}, D = null, Q = null;            // D = 伺服器給的房間狀態，Q = 自己這邊的題目（存在瀏覽器，重新整理後接著答）
  let ready = false, view = false, timer = 0, tick = 0, fails = 0, ch = null, live = false, pic = null, drawn = '', busy = false, startAt = 0, goneAt = 0, code = '', shown = '', checking = false, seq = 0, ended = '', leaving = null;

  const keep = () => { try { Q ? localStorage.setItem(KEEP, JSON.stringify(Q)) : localStorage.removeItem(KEEP) } catch {} };
  const stored = () => { try { return JSON.parse(localStorage.getItem(KEEP)) } catch { return null } };
  const foe = () => D && (D.me === 'b' ? 'r' : 'b');
  const inMatch = () => !!D && (D.state === 'play' || D.state === 'done');
  const count = s => [...D.board].filter(c => c === s).length;
  const started = () => D?.state === 'play' && Date.now() >= startAt;

  /* ---------- 同步：即時頻道只通知「有變化」，內容一律向資料庫拿。頻道斷線時靠定時同步 ---------- */
  async function listen() {
    if (ch?.id === D?.id) return;
    hush(); if (!D) return; const me = ch = { id: D.id };
    try {
      const c = (await Community.client()).channel('conquest-' + D.id, { config: { broadcast: { self: false } } });
      if (ch !== me) return c.unsubscribe();
      me.c = c; c.on('broadcast', { event: 'p' }, () => sync()).subscribe(s => { if (ch === me) { live = s === 'SUBSCRIBED'; if (live) sync() } });
    } catch {}
  }
  function hush() { const c = ch?.c; ch = null; live = false; if (c) c.unsubscribe().catch(() => {}) }
  const poke = () => { if (live) ch.c.send({ type: 'broadcast', event: 'p', payload: {} }).catch(() => {}) };
  const later = () => { clearTimeout(timer); if (view && D && D.state !== 'closed') timer = setTimeout(sync, fails ? 1500 : live ? 2500 : 1000) };
  let running = null, again = false;
  function sync() {                          // 同一時間只送一個；期間又有通知的話，結束後再拿一次
    if (running) { again = true; return running }
    if (!D || !view) return Promise.resolve();
    clearTimeout(timer); const id = D.id;
    return running = rpc('duel_state', { p_id: id }, 6000).then(d => { fails = 0; if (D?.id === id) apply(d) }, e => {
      if (D?.id !== id) return;
      if (e.message === 'NO_ROOM') { drop(); home('This room is closed.') }
      else if (/SIGN_IN|permission denied/.test(e.message)) { drop(true); enter() }
      else { fails++; score() }
    }).finally(() => { running = null; if (again) { again = false; sync() } else later() });
  }
  function apply(d) {
    if (!d || D && D.id === d.id && (d.round < D.round || d.round === D.round && d.v < D.v)) return;
    const was = D; D = d;
    if (d.state === 'play') startAt = Date.now() + d.starts_in; goneAt = d.gone_in == null ? 0 : Date.now() + d.gone_in * 1000;
    if (Q?.id !== d.id || Q.round !== d.round) { Q = { id: d.id, round: d.round, level: d.level, queue: [], q: null, armed: false }; keep() }
    // 送出占領後沒收到回覆，但同步發現已經是自己的，就算成功
    if (Q.armed && Q.tried != null && d.board[Q.tried] === d.me && was?.board[Q.tried] !== d.me) landed();
    listen(); paint(was);
  }
  function drop(keepQ) { clearTimeout(timer); clearInterval(tick); hush(); D = null; pic = null; drawn = shown = ended = ''; busy = false; fails = 0; if (!keepQ) { Q = null; keep() } h.bar() }

  /* ---------- 畫面 ---------- */
  const only = id => { for (const i of ['cq-sign', 'cq-home', 'cq-lobby', 'cq-play']) $(i).hidden = i !== id; $('conquest').classList.toggle('on', id === 'cq-play') };
  async function enter(c) {                  // 打開對戰頁：沒登入先登入；有沒結束的對戰就接回去
    if (c) code = c; view = true; if (h.view() !== 'duel') h.go('duel');
    if (D) { paint(); return sync() }
    const me = ++seq; $('cq-err').textContent = ''; let s = null; try { s = await Community.session() } catch {}
    if (me !== seq || !view) return;
    if (!s) { only('cq-sign'); return h.bar() }
    only('cq-home'); $('cq-rec').textContent = ''; checking = true; levels(); buttons(); if (code) $('cq-code').value = code;
    try {
      await leaving;                         // 剛離開一場的話，先等伺服器處理完，才不會又被帶回去
      const m = await rpc('duel_mine', {}, 8000); if (me !== seq || !view) return;
      const n = m.won + m.lost; $('cq-rec').textContent = n ? `You have won ${m.won} of ${n} ${n === 1 ? 'match' : 'matches'}.` : '';
      if (m.duel) { Q = stored(); checking = false; return apply(m.duel), later() }
    } catch (e) { if (me === seq && view) $('cq-err').textContent = /permission denied/.test(e.message) ? TEXT.SIGN_IN : say(e) }
    finally { if (me === seq) { checking = false; buttons() } }
  }
  const levels = () => document.querySelectorAll('#cq-lv button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === h.level()));
  const buttons = () => { $('cq-make').disabled = $('cq-join').disabled = checking };
  const home = t => { only('cq-home'); levels(); buttons(); h.bar(); $('cq-err').textContent = t || '' };
  async function room(b, text, f) {
    if (b.disabled) return; const t = b.textContent, me = ++seq; checking = true; buttons(); b.textContent = text; $('cq-err').textContent = '';
    try { const d = await f(); if (me !== seq) return; code = ''; $('cq-code').value = ''; Q = stored(); if (view) { apply(d); poke(); later() } }
    catch (e) { if (me === seq) { $('cq-err').textContent = say(e); if (e.message === 'IN_GAME') enter() } }
    finally { b.textContent = t; if (me === seq) { checking = false; buttons() } }
  }
  function paint(was) {
    if (!view || !D) return;
    if (D.state === 'closed') { drop(); return home('Your friend closed the room.') }
    if (D.state === 'lobby') { only('cq-lobby'); lobby() } else { only('cq-play'); board(was); score(); panel() }
    h.bar(); clearInterval(tick); if (D.state === 'play') tick = setInterval(beat, 200);
  }
  function beat() { if (!D || !view) return; score(); const n = Math.ceil((startAt - Date.now()) / 1000); $('cq-go').hidden = n <= 0; const t = '' + Math.min(3, n); if (n > 0 && $('cq-go').textContent !== t) $('cq-go').textContent = t; panel() }
  function card(s) {
    const p = D[s], me = s === D.me, c = el('li', { className: 'cq-' + s }, el('b', { textContent: p ? p.name : 'Waiting for a friend…' }), el('span', { textContent: NAME[s] + (me ? ' · You' : '') }));
    c.append(el('em', { textContent: !p ? '' : !p.on && !me ? 'Not connected' : p.ready ? 'Ready' : 'Not ready yet' })); return c;
  }
  function lobby() {
    $('cq-room').textContent = D.code; $('cq-two').replaceChildren(card('b'), card('r'));
    const p = D[D.me], o = D[foe()], b = $('cq-ready'); b.textContent = p.ready ? 'Not ready' : 'I am ready'; b.classList.toggle('main', !p.ready);
    $('cq-lt').textContent = !o ? 'Send the code or the link to one friend. The match starts when you are both ready.' : p.ready ? `Waiting for ${o.name} to get ready…` : o.ready ? `${o.name} is ready. Are you?` : 'Press the button when you are ready. The match starts when you are both ready.';
    $('cq-lw').textContent = `${D.level + 1}000 words, 25 pieces. Answer correctly, then take a piece. The player with more pieces wins.`;
  }
  function score() {
    if (!inMatch()) return; const g = goneAt ? Math.max(0, Math.ceil((goneAt - Date.now()) / 1000)) : 0;
    for (const s of ['b', 'r']) {
      const p = D[s], me = s === D.me; $('cq-n' + s).textContent = p.name + (me ? ' (you)' : ''); $('cq-c' + s).textContent = count(s);
      const t = me ? (fails > 1 ? 'Reconnecting…' : 'Connected') : p.left ? 'Left the match' : fails > 1 ? '' : p.on ? 'Connected' : D.state === 'play' ? `Connection lost: ${g} s left` : 'Not connected';
      if ($('cq-s' + s).textContent !== t) $('cq-s' + s).textContent = t; $('cq-s' + s).classList.toggle('bad', !/^Connected$/.test(t));
    }
  }
  const SVG = 'http://www.w3.org/2000/svg', svg = (t, a) => { const e = document.createElementNS(SVG, t); for (const k in a) e.setAttribute(k, a[k]); return e };
  async function picture() {                 // 兩邊用同一張。照片剛好被刪除或讀不到時，兩邊都換成同一張世界的圖
    const p = D.pic, key = D.id + D.round; if (pic?.key === key) return; pic = { key }; $('cq-pic').replaceChildren(); $('cq-by').textContent = '';
    let src = h.animal(p), by = '', title = '';
    if (!src) for (let i = 0; i < 3 && !src; i++) { try { const l = await Community.getLevel(p); if (!l) break; src = l.src; by = l.author; title = l.title } catch { await new Promise(r => setTimeout(r, 1200)) } }
    if (pic?.key !== key) return; if (!src) src = h.animal('p');
    Object.assign(pic, { src, by, title, shared: !!title }); $('cq-pic').append(svg('image', { width: 960, height: 1200, preserveAspectRatio: 'xMidYMid slice', href: src }));
    if (by) { const t = svg('text', { x: 938, y: 1176 }); t.textContent = 'Made by ' + by; $('cq-pic').append(t) } panel();
  }
  function board(was) {
    picture(); const key = D.id + D.round;
    if (drawn !== key) {
      drawn = key; ended = ''; $('cq-board').classList.remove('end');
      $('cq-pcs').replaceChildren(...h.shapes(N, N).map((p, i) => { const g = svg('g', { class: 't', 'data-i': i, role: 'button', tabindex: -1 }); g.innerHTML = Tiles.face(p, 0); return g }));
      $('cq-tone').innerHTML = Tiles.defs('tc', 0, 1200);
    }
    const mine = started() && Q?.armed && !busy;
    [...$('cq-pcs').children].forEach((g, i) => {
      const c = D.board[i], old = g.dataset.o || '.';
      if (c !== old) {
        g.dataset.o = c; g.classList.toggle('b', c === 'b'); g.classList.toggle('r', c === 'r'); g.classList.remove('try');
        if (c !== '.' && was && was.round === D.round) { g.classList.add('new'); setTimeout(() => g.classList.remove('new'), 900); if (c === D.me) Effects.piece(g.firstChild); else $('cq-live').textContent = `${D[c].name} took piece ${i + 1}.` }
      }
      g.setAttribute('aria-label', `Piece ${i + 1}` + (c === '.' ? '' : `, taken by ${NAME[c].toLowerCase()}`)); g.setAttribute('tabindex', mine && c === '.' ? 0 : -1); g.setAttribute('aria-disabled', !(mine && c === '.'));
    });
    $('cq-board').classList.toggle('pick', !!mine);
    if (D.state === 'done' && ended !== key) { ended = key; const fresh = was?.state === 'play'; if (fresh) see(); setTimeout(() => { if (drawn === key && D?.state === 'done') $('cq-board').classList.add('end') }, fresh ? 1500 : 0); if (fresh && D.winner === D.me) Effects.done(null) }
  }
  const see = () => { const r = $('cq-board').getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * .5) scrollTo({ top: Math.max(0, scrollY + r.top - 90) }) };

  /* ---------- 出題：同一份題庫、兩人同一個級數，各自隨機 ---------- */
  function deal() {
    if (!Q.queue.length) { Q.queue = h.mix(h.deck(Q.level)); if (Q.queue[0] === Q.last && Q.queue.length > 1) Q.queue.push(Q.queue.shift()) }
    const w = Q.last = Q.queue.shift(), q = h.word(w); Q.q = { w, o: h.mix([q.a, ...q.d]), done: null }; Q.armed = false; Q.tried = null; keep();
  }
  function answer(k) {
    if (!started() || !Q?.q || Q.q.done != null || !Q.q.o[k]) return; const o = Q.q, q = h.word(o.w), y = o.o[k] === q.a; o.done = k; h.study(o.w, y);
    if (y) Q.armed = true; else { o.until = Date.now() + WAIT; Q.queue.splice(4, 0, o.w) }
    note(''); keep(); board(D); panel(); if (y) see();
    (y ? $('cq-pcs').querySelector('.t:not(.b):not(.r)') : $('cq-verdict'))?.focus({ preventScroll: true });
  }
  const note = t => { $('cq-note').textContent = t };
  function landed() { Q.armed = false; Q.tried = null; Q.q = null; busy = false; keep(); note('') }
  async function take(i) {
    if (!started() || !Q?.armed || busy || D.board[i] !== '.') return;
    const me = D, g = $('cq-pcs').children[i], round = D.round; busy = true; Q.tried = i; keep(); g.classList.add('try'); note(''); board(D);
    try {
      let r; for (let n = 0; ; n++) try { r = await rpc('duel_take', { p_id: me.id, p_round: round, p_piece: i }, 6000); break } catch (e) { if (e.message !== 'TOO_FAST' || n > 3) throw e; await new Promise(x => setTimeout(x, 500)) }
      if (D?.id !== me.id || D.round !== round) return;
      busy = false; if (r.ok && Q.armed) landed(); else if (!r.ok) { Q.tried = null; keep(); note('That piece was just taken. Please choose another one.') }
      const was = D; apply(r.duel); if (D === was) paint(D); poke(); if (r.ok) $('cq-qh').focus({ preventScroll: true });
    } catch {                                // 不確定有沒有成功：先同步，apply 會判斷那一塊是不是已經是自己的
      await sync(); if (D?.id === me.id && Q?.armed) { busy = false; note('The connection was lost for a moment. Please choose a piece again.') }
    } finally { g.classList.remove('try'); if (D?.id === me.id) { busy = false; if (D.state === 'play') { board(D); panel() } } }
  }
  function panel() {                         // 內容有變才重畫，按鈕才不會在點的時候被換掉
    if (!inMatch()) return; const done = D.state === 'done', wait = !done && !started();
    if (!done && !wait && !Q.q) deal();
    const o = Q.q, left = !done && o?.until ? Math.max(0, Math.ceil((o.until - Date.now()) / 1000)) : 0, f = D[foe()], p = D[D.me];
    const key = JSON.stringify(done ? ['d', D.round, p.ready, f.ready, f.left, f.on, D.board, pic?.src?.length, f.won, p.won] : wait ? ['w', D.round] : ['q', o, left, Q.armed, busy]);
    if (key === shown) return; const swap = shown.slice(0, 5) !== key.slice(0, 5); shown = key;
    $('cq-q').hidden = done || wait; $('cq-end').hidden = !done; $('cq-ql').hidden = done; $('cq-wait').hidden = !wait; if (wait) return; $('cq-go').hidden = true;
    if (done) {
      const win = D.winner === D.me, a = count(D.me), b = count(foe()); $('cq-eh').textContent = win ? 'You win!' : `${f.name} wins!`; $('cq-eh').className = 'cq-' + D.winner;
      $('cq-et').textContent = (D.why === 'full' ? `You took ${a} ${a === 1 ? 'piece' : 'pieces'} and ${f.name} took ${b}.` : D.why === 'left' ? (win ? `${f.name} left the match.` : 'You left the match.') : win ? `${f.name} lost the connection for 60 seconds.` : 'You lost the connection for 60 seconds.') + ` Matches won: you ${p.won}, ${f.name} ${f.won}.`;
      $('cq-by').textContent = pic?.shared ? `“${pic.title}”` + (pic.by ? ` by ${pic.by}` : '') : ''; $('cq-rep').hidden = !pic?.shared;
      $('cq-again').hidden = f.left; $('cq-again').textContent = p.ready ? 'Cancel' : 'Play again'; $('cq-again').classList.toggle('main', !p.ready); $('cq-at').textContent = f.left ? `${f.name} has left. You can make a new room.` : p.ready ? `Waiting for ${f.name}…` : f.ready ? `${f.name} wants to play again!` : 'A new match uses a new picture.';
      if (swap) $('cq-eh').focus({ preventScroll: true }); return;
    }
    const q = h.word(o.w), y = o.done != null && o.o[o.done] === q.a, [a, b] = q.s.split(/\[.+\]/), u = el('u', { textContent: o.done == null ? '\u00a0' : q.a });
    $('cq-qh').textContent = Q.armed ? 'Choose a piece' : 'Answer to take a piece'; $('cq-sent').replaceChildren(a, u, b);
    $('cq-opts').replaceChildren(...o.o.map((t, k) => { const e = el('button', { type: 'button', onclick: () => answer(k) }); e.append(el('i', { textContent: 'ABCD'[k] }), el('span', { textContent: t })); if (o.done != null) { e.disabled = true; if (t === q.a) e.className = 'good'; else if (k === o.done) e.className = 'bad' } return e }));
    $('cq-fb').hidden = o.done == null; $('cq-say').hidden = o.done == null || !h.say;
    if (o.done != null) {
      $('cq-verdict').textContent = y ? 'Correct! Now tap a piece on the board.' : `The answer is “${q.a}”.`; $('cq-verdict').className = y ? 'y' : 'n'; $('cq-mean').textContent = `${o.w}: ${q.e}`;
      $('cq-next').hidden = y; $('cq-next').disabled = left > 0; $('cq-next').textContent = left ? `Next question in ${left}` : 'Next question';
    }
  }

  /* ---------- 進出 ---------- */
  function away() { view = false; seq++; clearTimeout(timer); clearInterval(tick) }          // 換到別頁：停止同步，對手會看到斷線，回來就接上
  async function quit(next) {
    const id = D?.id; if (!id) return next(); const p = leaving = rpc('duel_leave', { p_id: id }, 8000).catch(() => {}); p.finally(() => { if (leaving === p) leaving = null });
    const c = ch; ch = null; p.then(() => { if (live || c?.c) c.c?.send({ type: 'broadcast', event: 'p', payload: {} }).catch(() => {}); setTimeout(() => c?.c?.unsubscribe().catch(() => {}), 500) });
    drop(); next(); await p;
  }
  const link = () => location.origin + location.pathname + '?room=' + D.code;
  async function init(hooks) {
    h = hooks; if (!Community.on) return;
    code = (new URLSearchParams(location.search).get('room') || '').replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase();
    // 資料庫還沒更新時，不顯示入口。沒登入會被拒絕，也代表功能存在
    ready = await rpc('duel_mine').then(m => m, e => /permission denied|SIGN_IN/.test(e.message)); if (!ready) return;
    $('g-duel').hidden = $('b-duel').hidden = false;
    // 第一次點 Word Conquest 先播故事。有沒結束的對戰時直接接回去，用邀請連結進來的人也不播
    const TALE = 'word-puzzle-duel-story', seen = () => { try { return localStorage.getItem(TALE) } catch { return 1 } }, tale = () => World.duel().then(() => { try { localStorage.setItem(TALE, '1') } catch {} });
    $('b-duel').onclick = $('g-duel').onclick = () => { const first = !seen() && !D && !ready.duel && !document.querySelector('.tale'); enter(); if (first) tale() }; $('cq-st').onclick = () => { if (!D) tale() }; $('cq-back').onclick = () => h.home();
    Community.authBox($('cq-auth'), async () => { await Community.signedIn(); enter() });
    $('cq-lv').onclick = e => { const b = e.target.closest('button'); if (b) { h.setLevel(+b.dataset.l); levels() } };
    $('cq-make').onclick = e => room(e.currentTarget, 'Making a room…', () => rpc('duel_make', { p_level: h.level() }, 10000));
    $('cq-jf').onsubmit = e => { e.preventDefault(); const c = $('cq-code').value.replace(/[^a-z0-9]/gi, ''); if (c.length !== 6) { $('cq-err').textContent = 'A room code has 6 letters or numbers.'; return $('cq-code').focus() } room($('cq-join'), 'Joining…', () => rpc('duel_join', { p_code: c }, 10000)) };
    $('cq-ready').onclick = $('cq-again').onclick = async e => {
      const b = e.currentTarget, id = D.id; if (b.disabled) return; b.disabled = true;
      try { apply(await rpc('duel_ready', { p_id: id, p_ready: !D[D.me].ready }, 8000)); poke() } catch (x) { $(b.id === 'cq-ready' ? 'cq-lt' : 'cq-at').textContent = say(x); await sync() } finally { b.disabled = false }
    };
    const copy = async (b, t) => { let ok = true; try { await navigator.clipboard.writeText(t) } catch { ok = false } $('cq-cp').textContent = ok ? 'Copied. Send it to your friend.' : `Please copy this yourself: ${t}` };
    $('cq-cc').onclick = e => copy(e.currentTarget, D.code); $('cq-cl').onclick = e => copy(e.currentTarget, link());
    $('cq-lx').onclick = () => quit(() => { $('cq-cp').textContent = ''; enter() });
    twice($('cq-quit'), 'Tap again to give up', () => { if (D?.state === 'play') quit(() => enter()); else quit(h.home) });
    $('cq-home2').onclick = () => quit(h.home); $('cq-rep').onclick = () => Community.report(D.pic);
    $('cq-next').onclick = () => { if (Q?.q?.until > Date.now()) return; Q.q = null; note(''); panel(); $('cq-qh').focus({ preventScroll: true }) };
    $('cq-say').onclick = () => { const q = h.word(Q.q.w); h.say(q.s.replace(/[[\]]/g, '')) };
    $('cq-pcs').onclick = e => { const g = e.target.closest('.t'); if (g) take(+g.dataset.i) };
    $('cq-pcs').onkeydown = e => { const g = e.target.closest('.t'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); take(+g.dataset.i) } };
    addEventListener('keydown', e => { if (!view || document.querySelector('dialog[open]') || e.target.closest?.('input') || e.ctrlKey || e.metaKey || e.altKey) return; const k = +e.key - 1; if (k >= 0 && k < 4) answer(k) });
    for (const t of ['online', 'pageshow', 'focus']) addEventListener(t, () => sync()); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync() });
    if (code) { try { history.replaceState(null, '', location.pathname) } catch {} enter() } else if (stored() && ready.duel && h.view() === 'bank') enter();
  }
  return { init, away, hideNav: () => view && inMatch(), live: () => inMatch(), hot: () => started() };
})();
