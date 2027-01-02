// 朋友：Lex 沒力氣時向別人求救、點名字看玩家檔案、邀請同學的金幣。權限都由資料庫判斷（help_*、player_card、invite_reward）。
const Friends = (() => {
  const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = () => f(b); return b };
  const COIN = '<i class="coin" aria-hidden="true"></i>', MAXASK = 3, BY = 50, NEW = 20;
  const WHY = { SIGN_IN: 'Please sign in first.', NO_PLAYER: 'We cannot find this player.', L_CLOSED: 'This player is not taking requests from you.', H_DAY: 'You have asked many friends today. Please try again tomorrow.', H_SAME: 'You have just asked this friend.', H_LATE: 'This request has ended. Lex is fine again!' };
  const say = e => WHY[e.message] || 'We cannot reach the game server right now. Please try again.';
  let h = {}, live = false, box = { asks: [], mine: [] }, people = null, timer = 0, toastT = 0, no = 0, picking = false;
  function toast(t, n) { const e = $('lt-toast'); e.replaceChildren(el('span', '', t)); if (n) { const c = el('span', 'lt-c'); c.innerHTML = COIN + '+' + n; e.append(c) } e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true }, 7000) }

  /* ---------- 求救 ---------- */
  async function refresh() {                  // 由鈴鐺和 Lex 休息的畫面呼叫。回傳有幾個人在等我幫忙
    if (!live || !h.signed()) { box = { asks: [], mine: [] }; return 0 }
    const r = await h.rpc('help_mine'); box = r; const s = h.state();
    if (s && h.tired()) { const y = r.mine.find(x => x.yes && !(s.hu || []).includes(x.id)); if (y) { s.hu = [...(s.hu || []), y.id].slice(-12); h.wake(y.name) } }
    if ($('rest').open) paint(); return r.asks.length;
  }
  function paint() {                          // Lex 休息的畫面下半部
    const b = $('rs-f'), t = h.tired(); b.hidden = !live || !t; if (b.hidden) { picking = false; return }
    const wait = box.mine.filter(x => x.yes == null).length, l = $('rs-l'); $('rs-a').hidden = picking || box.mine.length >= MAXASK; $('rs-a').textContent = box.mine.length ? 'Ask one more friend' : 'Ask a friend for help'; $('rs-k').hidden = !picking;
    l.replaceChildren(...box.mine.map(x => { const e = el('li', x.yes === false ? 'no' : ''); e.append(el('b', '', x.name), el('span', '', x.yes == null ? 'Waiting for an answer…' : x.yes ? 'Helped you!' : 'Cannot help right now')); return e })); l.hidden = !box.mine.length; $('rs-s').textContent = wait ? 'You can close this window. We will tell you when a friend helps.' : '';
  }
  async function pick() {
    const e = $('rs-e'); e.textContent = ''; if (!h.signed()) { e.textContent = 'Sign in first. Then you can ask your friends.'; return }
    picking = true; paint(); const q = $('rs-q'); q.value = ''; q.focus({ preventScroll: true }); $('rs-n').textContent = 'Finding players…';
    try { people ??= await h.rpc('letter_people'); names() } catch (x) { $('rs-n').textContent = say(x) }
  }
  function names() {
    const q = $('rs-q').value.trim().toLowerCase(), a = (people || []).filter(n => n.toLowerCase().includes(q) && !box.mine.some(x => x.name === n)).slice(0, 30), l = $('rs-n');
    l.replaceChildren(...a.map(n => btn(n, async b => { b.disabled = true; $('rs-e').textContent = ''; try { await h.rpc('help_ask', { p_to: n }); picking = false; await refresh(); paint(); $('rs-a').focus({ preventScroll: true }) } catch (x) { b.disabled = false; $('rs-e').textContent = say(x) } }))); if (!a.length) l.textContent = people?.length ? 'No player with this name' : 'No other players yet';
  }
  function resting(on) { clearInterval(timer); if (!on) { picking = false; return } $('rs-e').textContent = ''; paint(); if (live && h.signed()) { const go = () => refresh().catch(() => {}); go(); timer = setInterval(() => { if (!document.hidden) go() }, 5000) } }
  /* 別人向我求救：鈴鐺裡的一行，點開是這個視窗 */
  const rows = () => box.asks.map(x => ({ text: `${x.name} needs your help!`, go: () => open(x) }));
  function open(x = box.asks[0]) {
    if (!x) return toast('Nobody is waiting for help now.'); const d = $('hlp'), me = ++no; $('hl-h').textContent = `${x.name} needs your help!`; $('hl-t').textContent = `Lex pulled too many pieces for ${x.name}, and now he is too tired. Will you give him some energy? It is free, and you get 5 coins (up to 3 times a day).`; $('hl-e').textContent = '';
    const done = async (yes, b) => { for (const q of ['hl-y', 'hl-n']) $(q).disabled = true; try { const r = await h.rpc('help_answer', { p_id: x.id, p_yes: yes }); if (r.coins) h.pay(r.coins); if (me === no) d.close(); if (yes) toast(`You gave ${x.name}’s Lex new energy!`, r.coins) } catch (e) { if (me === no) $('hl-e').textContent = say(e); for (const q of ['hl-y', 'hl-n']) $(q).disabled = false; if (e.message === 'H_LATE') $('hl-y').disabled = true } h.bell() };
    for (const q of ['hl-y', 'hl-n']) $(q).disabled = false; $('hl-y').onclick = e => done(true, e.target); $('hl-n').onclick = e => done(false, e.target); if (!d.open) d.showModal(); $('hl-y').focus({ preventScroll: true });
  }
  const jump = async () => { try { await refresh() } catch {} if (box.asks.length) open(); else if (h.state() && !h.tired()) toast('Lex is ready to play!') };

  /* ---------- 邀請同學的金幣 ---------- */
  async function invited() { if (!live || !h.signed()) return; try { const r = await h.rpc('invite_reward'), n = r.friends * BY + (r.me ? NEW : 0); if (!n) return; h.pay(n); toast(r.friends ? `${r.friends === 1 ? 'A classmate' : r.friends + ' classmates'} joined with your link!` : 'Welcome! A gift for joining with a link.', n) } catch {} }

  /* ---------- 玩家檔案 ---------- */
  function tag(list) {                        // list = [[名字, 元素]]：登入的人可以點
    if (!live || !h.signed()) return; for (const [n, e] of list) { if (!n || !e || e.dataset.pl) continue; e.dataset.pl = n; e.classList.add('pl-a'); e.tabIndex = 0; e.setAttribute('role', 'button'); e.setAttribute('aria-haspopup', 'dialog') }
  }
  async function card(n) {
    const d = $('plc'), me = ++no, b = $('pl-b'); $('pl-h').textContent = n; b.replaceChildren(el('p', '', 'Loading…')); $('pl-x').replaceChildren(); if (!d.open) d.showModal(); d.scrollTop = 0; let r;
    try { r = await h.rpc('player_card', { p_name: n }) } catch (e) { if (me === no) b.replaceChildren(el('p', '', say(e))); return } if (me !== no || !d.open) return;
    $('pl-h').textContent = r.name; if (window.PikoRig) { const p = h.piko(); p.setAttribute('aria-hidden', 'true'); $('pl-x').append(p); p.rig?.dress((r.wear || '').split(' ').filter(x => x && !Shop.EXTRA.includes(x)).join(' ')) }
    const dl = el('dl'), row = (t, v) => { const x = el('div'); x.append(el('dt', '', t), el('dd', '', v)); dl.append(x) }, W = r.words || {}, sum = Object.values(W).reduce((a, x) => a + x, 0);
    if (!r.hidden) { row('Words learned', sum); for (const l of [4, 5, 6]) if (W[l]) row(`${l + 1}000 words`, W[l]); row('Words this week', r.week); row('Guardians set free', `${r.freed} of 6`) } row('Pictures made', r.pics); row('Likes on pictures', r.likes);
    const a = el('div', 'row'); if (r.write) a.append(btn('Write a letter', () => { d.close(); document.querySelectorAll('dialog[open]').forEach(x => x.close()); h.write(r.name) }, 'main')); if (r.me) a.append(el('p', '', 'This is you! Other players see this card when they tap your name.'));
    b.replaceChildren(...(r.hidden ? [el('p', '', 'This player keeps their progress private.')] : []), dl, a);
  }
  addEventListener('click', e => { const t = e.target.closest?.('[data-pl]'); if (!t) return; e.preventDefault(); e.stopPropagation(); card(t.dataset.pl) }, true);
  addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.pl) { e.preventDefault(); card(e.target.dataset.pl) } });

  async function init(x) {
    h = x; $('rs-a').onclick = pick; $('rs-q').oninput = names; for (const i of ['hlp', 'plc']) $(i).querySelector('.x').onclick = () => $(i).close(); $('plc').onclose = () => $('pl-x').replaceChildren();
    if (!h.on()) return; live = await h.rpc('help_mine').then(() => true, e => /permission denied|SIGN_IN/.test(e.message)); if (live) { invited(); h.bell() }
  }
  const account = () => { people = null; picking = false; box = { asks: [], mine: [] }; no++; for (const i of ['hlp', 'plc']) if ($(i).open) $(i).close(); if ($('lt-toast')) $('lt-toast').hidden = true; invited() };
  return { init, refresh, rows, open, jump, resting, paint, tag, card, invited, account, on: () => live, BY, NEW };
})();
