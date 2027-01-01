// Class 227 班級驗證的畫面。答案、座號和邀請碼都在資料庫，這裡只負責顯示；沒有通行證的人，資料庫會拒絕所有遊戲資料。
const Gate = (() => {
  const { rpc, el, authBox } = Community, $ = i => document.getElementById(i), root = document.documentElement, box = $('gate');
  const PASS = 'word-puzzle-pass', TRY = 'word-puzzle-ticket', OFF = 'word-puzzle-gate-off', MEM = 'word-puzzle-member';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} };
  const LOGO = '<svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path fill="#6b1a30" d="M3 8h5.2a2.6 2.6 0 1 1 4.6 0H18v5.2a2.6 2.6 0 1 1 0 4.6V22H3z"/></svg>';
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let on = false, tick = 0;
  const btn = (t, f, c = '') => el('button', { type: 'button', textContent: t, className: c, onclick: f });
  const msg = () => { const m = el('p', { className: 'err' }); m.setAttribute('role', 'alert'); return m };
  function card(head, ...kids) {
    clearInterval(tick); const h = el('h1', { textContent: head, tabIndex: -1 }), c = el('div', { className: 'gcard' }, el('div', { className: 'glogo', innerHTML: LOGO }), h, ...kids);
    box.replaceChildren(c, el('p', { className: 'gfoot' }, el('a', { href: 'privacy.html', textContent: 'Privacy policy' }))); box.scrollTop = 0; return h;
  }
  const shut = () => { on = true; document.querySelectorAll('dialog[open]').forEach(d => d.close()); box.hidden = false; root.classList.add('gated') };
  const open = () => { on = false; clearInterval(tick); box.hidden = true; box.replaceChildren(); root.classList.remove('gated'); dispatchEvent(new Event('resize')) };
  const trouble = (m, e) => { m.textContent = 'We cannot reach the class check right now. Please check your connection and try again.' };

  function ask() {
    const h = card('Class 227', el('p', { className: 'gbig' }, 'This site is exclusively for members of Class 227.', el('br'), 'Are you a member of Class 227?'), el('div', { className: 'gcol' }, btn('Yes, I am.', code, 'main'), btn('No, I’m not.', no)), btn('I already have an account', sign, 'glink')); h.focus({ preventScroll: true });
  }
  const no = () => card('Sorry!', el('p', { className: 'gbig', textContent: 'Word Puzzle is only for members of Class 227, so we cannot let you in. Thank you for visiting!' }), el('div', { className: 'gcol' }, btn('Go back', ask))).focus({ preventScroll: true });
  function sign() {
    const b = el('div', { className: 'gauth' });
    card('Welcome back', el('p', { textContent: 'Use this if your account is already verified, or if you made it before the class check began.' }), b, btn('Back', ask, 'glink'));
    authBox(b, async () => { try { const r = await rpc('class_join'); if (r.pass) set(PASS, r.pass); if (r.ok) return welcome() } catch {} location.reload() }, true);
  }
  function code() {
    const i = el('input', { id: 'g-c', maxLength: 40, autocomplete: 'off', spellcheck: false }), m = msg(), go = el('button', { type: 'submit', className: 'main', textContent: 'Continue' }); i.setAttribute('autocapitalize', 'none');
    const f = el('form', { noValidate: true }, el('label', { htmlFor: 'g-c', textContent: 'Class invitation code' }), i, m, go);
    f.onsubmit = async e => {
      e.preventDefault(); if (go.disabled) return; m.textContent = ''; if (!i.value.trim()) { m.textContent = 'Please type the code.'; return i.focus() } go.disabled = true;
      try { const r = await rpc('class_code', { p_code: i.value, p_ticket: get(TRY) || '' }); if (r.off) return location.reload(); if (r.ticket) { set(TRY, r.ticket); return spin() } m.textContent = r.wait ? 'There were too many wrong codes on this network. Please wait a few minutes and try again.' : 'This code is not right. Please check it with a classmate.'; i.select() } catch (x) { trouble(m, x) }
      go.disabled = false;
    };
    card('Your class code', el('p', { textContent: 'Type the invitation code that was shared in our class.' }), f, btn('Back', ask, 'glink')); i.focus();
  }
  /* 抽籤轉輪：名單由資料庫抽，轉輪只是把結果演出來 */
  function wheel(names, k) {
    const N = names.length, C = ['#6b1a30', '#ead9c0', '#8f3a50', '#dcc0b8'], p = (a, r) => [200 + r * Math.sin(a), 200 - r * Math.cos(a)].map(v => v.toFixed(1)).join(' '), A = Math.PI * 2 / N, esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    const w = el('div', { className: 'gwheel' }); w.setAttribute('aria-hidden', true);
    w.innerHTML = `<svg viewBox="0 0 400 400"><g>${names.map((n, i) => { const c = C[i === N - 1 && N % 4 === 1 ? 2 : i % 4], s = [...n].length, t = (i + .5) * 360 / N, z = Math.min(27, 235 / Math.max(6, [...n].reduce((a, x) => a + (x.charCodeAt(0) > 255 ? 1.5 : 1), 0))); return `<path d="M200 200L${p(i * A, 186)}A186 186 0 0 1 ${p((i + 1) * A, 186)}z" fill="${c}" stroke="#fbf7f3" stroke-width="2.500"/><text transform="rotate(${t} 200 200) translate(200 104) rotate(-90)" text-anchor="middle" dominant-baseline="central" font-size="${z.toFixed(1)}" fill="${i % 2 && !(i === N - 1 && N % 4 === 1) ? '#35101b' : '#fff'}">${esc(s > 14 ? [...n].slice(0, 13).join('') + '…' : n)}</text>` }).join('')}</g><circle cx="200" cy="200" r="190" fill="none" stroke="#b98a2f" stroke-width="8"/><circle cx="200" cy="200" r="26" fill="#fbf7f3" stroke="#b98a2f" stroke-width="5"/><path d="M180 2h40l-20 40z" fill="#b98a2f" stroke="#fbf7f3" stroke-width="3" stroke-linejoin="round"/></svg>`;
    const g = w.querySelector('g'), to = 360 * 6 - (k + .5) * 360 / N + (Math.random() - .5) * 200 / N; g.style.transformOrigin = '200px 200px';
    const done = calm ? Promise.resolve(g.style.transform = `rotate(${to}deg)`) : g.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${to}deg)` }], { duration: 3800, easing: 'cubic-bezier(.12,.72,.12,1)', fill: 'forwards' }).finished.catch(() => {});
    return [w, done];
  }
  async function spin(note = '') {
    const h = card('Choosing a classmate…'); let r; h.focus({ preventScroll: true });
    try { r = await rpc('class_spin', { p_ticket: get(TRY) || '' }) } catch (x) { const m = msg(); trouble(m, x); return card('Something went wrong', m, el('div', { className: 'gcol' }, btn('Try again', () => spin(note), 'main'))) }
    if (r.wait) return wait(r.wait); if (r.gone || !r.name) { set(TRY); return code() }
    const names = [...(r.names || [])], k = Math.random() * (names.length + 1) | 0; names.splice(k, 0, r.name); const [w, done] = wheel(names, k), out = el('div', { className: 'gout' });
    const t = card('Choosing a classmate…', ...(note ? [el('p', { className: 'gnote', textContent: note })] : []), w, out); await done; if (!w.isConnected) return;
    const sel = el('select', { id: 'g-s' }, new Option('Choose a number', ''), ...Array.from({ length: 31 }, (_, i) => new Option(`No. ${i + 1}`, i + 1))), m = msg(), go = el('button', { type: 'submit', className: 'main', textContent: 'Check my answer' });
    const f = el('form', { noValidate: true }, el('label', { htmlFor: 'g-s', textContent: 'What is this classmate’s seat number?' }), sel, m, go); t.textContent = 'Who is this?'; out.append(el('p', { className: 'gname', textContent: r.name }), f); w.classList.add('small'); sel.focus({ preventScroll: true }); out.scrollIntoView({ block: 'nearest' });
    f.onsubmit = async e => {
      e.preventDefault(); if (go.disabled) return; m.textContent = ''; if (!sel.value) { m.textContent = 'Please choose a seat number.'; return sel.focus() } go.disabled = true;
      try {
        const a = await rpc('class_answer', { p_ticket: get(TRY) || '', p_seat: +sel.value });
        if (a.pass) { set(PASS, a.pass); set(TRY); return welcome() } if (a.gone) { set(TRY); return code() } if (a.wait) return wait(a.wait, a.wrong);
        return spin(a.wrong ? `That was not right. Here is another classmate. You have ${a.left} ${a.left === 1 ? 'try' : 'tries'} left.` : '');
      } catch (x) { trouble(m, x) } go.disabled = false;
    };
  }
  function wait(s, now) {
    const n = el('b', { className: 'gcount' }), end = Date.now() + s * 1000, h = card('Let’s take a short break', el('p', { textContent: now ? 'That was three wrong answers in a row. You can try again in:' : 'You can try again in:' }), n); h.focus({ preventScroll: true });
    const step = () => { const l = Math.ceil((end - Date.now()) / 1000); if (l <= 0) { clearInterval(tick); return spin() } n.textContent = `${l} second${l === 1 ? '' : 's'}` }; step(); tick = setInterval(step, 250);
  }
  /* 重新載入，讓原本被資料庫擋下的功能重新連線 */
  function welcome() { set(OFF); card('Welcome to Class 227!', el('p', { className: 'gbig', textContent: 'Enjoy the game.' })).focus({ preventScroll: true }); box.firstChild.classList.add('yes'); setTimeout(() => location.reload(), calm ? 1200 : 1900) }

  async function check() {
    if (!Community.on) return open(); let g;
    try { g = await rpc('class_gate', { p_ticket: get(TRY) || '' }) }
    catch (e) {
      if (/Could not find the function|permission denied/.test(e.message)) { set(OFF, 1); return open() }          // 資料庫還沒更新，網站照常開放
      if (get(PASS) || get(OFF)) return open(); const m = msg(); trouble(m, e); shut(); return card('Something went wrong', m, el('div', { className: 'gcol' }, btn('Try again', () => { card('One moment…'); check() }, 'main')));
    }
    if (!g?.on) { set(OFF, 1); return open() } set(OFF);
    if (g.ok) { if (!get(PASS)) try { const r = await rpc('class_join'); if (r.pass) set(PASS, r.pass) } catch {} open(); return member() }
    set(PASS); set(MEM); shut(); g.ask ? spin() : ask();
  }
  /* 在已驗證的裝置登入後，帳號也記為已驗證，換裝置時就能直接登入 */
  async function member() { const u = Community.name() && get('word-puzzle-uid'); if (!get(PASS) || !u || get(MEM) === u) return; try { if ((await rpc('class_join')).ok) set(MEM, u) } catch {} }
  const lost = () => { if (!on) check() };
  if (root.classList.contains('gated')) { on = true; box.hidden = false; card('One moment…') } check();
  return { lost, member, on: () => on };
})();
