// 自訂關卡與按讚：和雲端溝通、圖片處理、三個對話框。遊戲本身在 index.html。
const Community = (() => {
  const on = !!(COMMUNITY.url && COMMUNITY.key);
  const $ = i => document.getElementById(i);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} },
  };
  const AUTH = 'word-puzzle-auth', MINE = 'vocab-puzzle-1-mine';
  const TEXT = {
    NO_AUTHOR: 'We cannot read your name. Please sign out and sign in again.',
    NO_TITLE: 'Please give your picture a name.',
    BAD_IMAGE: 'This picture cannot be used. Please try another one.',
    DAILY_LIMIT: 'You have made 5 puzzles today. Please try again tomorrow.',
    SITE_LIMIT: 'Too many puzzles were made today. Please try again tomorrow.',
    SIGN_IN: 'Please sign in first.',
    NO_NAME: 'Please type a name first.',
    BLOCKED: 'This account was removed from the ranking by the site owner.',
    OWN: 'This is your own picture.',
    NO_COMMENT: 'Please type a comment first.',
    NO_LINKS: 'Links are not allowed here.', Q_TOPIC: 'Please say what players should describe.', Q_WORD: 'Your secret word must be one English word, with no spaces.', Q_AGREE: 'Please confirm that everyone in the picture agrees to the question.',
    NO_STARS: 'Please choose 1 to 5 stars first.',
    LOCKED: 'Invite one classmate to unlock this reaction.',
    SLOW: 'You have posted many comments. Please wait a few minutes.',
    FULL: 'This picture cannot take more comments.',
    GONE: 'This picture is no longer shared.',
    NOT_ADMIN: 'This account cannot manage Word Puzzle.',
  };
  const OFFLINE = 'Shared puzzles and likes are not available right now. You can still play the six maps.';
  const message = e => TEXT[e.message] || OFFLINE;

  /* ---------- 連線 ---------- */
  let client = null;
  async function auth() {                    // 只有用到登入時才下載登入程式
    if (client) return client;
    if (!self.supabase) await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'vendor/supabase-2.120.1.js'; s.onload = ok; s.onerror = no; document.head.append(s);
    });
    return client ??= supabase.createClient(COMMUNITY.url, COMMUNITY.key, { auth: { storageKey: AUTH, detectSessionInUrl: false } });
  }
  async function session() {
    if (!client && !store.get(AUTH)) return null;
    return (await (await auth()).auth.getSession()).data.session;
  }
  async function rpc(name, args = {}, ms = 20000) {
    let s = null;
    try { s = await session() } catch {}
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
    try {
      const r = await fetch(`${COMMUNITY.url}/rest/v1/rpc/${name}`, {
        method: 'POST', signal: stop.signal, body: JSON.stringify(args),
        headers: { 'Content-Type': 'application/json', apikey: COMMUNITY.key, ...(s ? { Authorization: `Bearer ${s.access_token}` } : {}) },
      });
      const text = await r.text(), body = text ? JSON.parse(text) : null;
      if (!r.ok) { throw new Error(body?.message || 'SERVER') }
      return body;
    } finally { clearTimeout(t) }
  }
  /* 登入只要名字和密碼。Supabase 需要信箱格式，所以用網站自己的網域補成信箱，不會寄信。密碼由 Supabase 加密保存。 */
  const DOMAIN = '@lift-a-piece.github.io', USER = 'word-puzzle-user', UID = 'word-puzzle-uid';
  /* 顯示的名字存在這台裝置，再和資料庫核對。以前的帳號信箱前半就是名字，新帳號的信箱是隨機的 p-… */
  const userOf = s => {
    if (!s) return ''; const n = s.user?.email?.split('@')[0] || '', t = store.get(USER) || '', u = store.get(UID);
    return t && (u ? u === s.user.id : t.toLowerCase() === n) ? t : n.startsWith('p-') ? '' : n;
  };
  const keep = (s, name) => { store.set(USER, name); store.set(UID, s.user.id) };
  const WHY = {
    TAKEN: 'This name is taken. If it is yours, sign in. If not, add something to it, such as your class number.',
    BAD_NAME: 'Please choose another name, with 2 to 20 characters.',
NOT_MATCH: 'Not approved. This seat number and student ID do not match.',
    SEAT_USED: 'This classmate already has an account. If it is yours, sign in. If someone else is using your name, please tell us.',
    SLOW: 'Too many wrong tries. Please wait 10 minutes and try again.',
    NOT_FOUND: 'We cannot find this name. Check the spelling, or create a new account.',
    WAIT: 'You can change your name once a day. Please try again tomorrow.',
    invalid_credentials: 'The name or password is not right.',
    weak_password: 'This password is too easy to guess. Please choose a stronger one.',
    over_request_rate_limit: 'Too many tries. Please wait a few minutes and try again.',
    CLOSED: 'New accounts are not open yet. Please come back later. You can still play without signing in.',
  };
  async function enterAccount(create, name, password, id) {
    if (create && id) await seatOk(...id);
    const a = (await auth()).auth, known = create && id ? null : await rpc('find_account', { p_name: name });
    if (create) {                            // 後台若還要求信箱驗證，就先不要建立，免得帳號卡住
      if (known) throw { code: 'TAKEN' };
      const set = await (await fetch(`${COMMUNITY.url}/auth/v1/settings`, { headers: { apikey: COMMUNITY.key } })).json();
      if (!set.mailer_autoconfirm || set.disable_signup) throw { code: 'CLOSED' };
    } else if (!known) throw { code: 'NOT_FOUND' };
    const email = create ? 'p-' + crypto.randomUUID().replaceAll('-', '') + DOMAIN : known;
    const { data, error } = await (create ? a.signUp({ email, password }) : a.signInWithPassword({ email, password }));
    if (error) throw error;
    if (!data.session) throw { code: 'CLOSED' };
    try {
      if (create) keep(data.session, (await takeName(name, id)).name);
      else { const m = await rpc('player_name'); keep(data.session, !m.set && m.name === name.toLowerCase() ? name : m.name) }
    } catch (e) { await signOut(); throw e }
  }
  // 登入／建立帳號的表單，放在三個地方共用
/* 建立帳號：填座號和學號，名字由資料庫從班級名單找出來。這裡只問對不對，拿不到名單 */
  const TIP = 'If you use a classmate’s number, your account will be deleted.', OLD = 'We suggest your real name. When you comment on a friend’s picture, they will know it is you! Every player can see this name.', form0 = []; let asked;
  const needSeat = () => asked ??= rpc('class_gate').then(r => !!r.list, () => { asked = null; return false });      // 名單還沒填好，就照舊自己取名
  async function seatOk(seat, no) {
    const r = await rpc('class_check', { p_seat: +seat, p_no: no });
    if (r.wait) throw { code: 'SLOW' }; if (r.ok === false) throw { code: 'NOT_MATCH' }; if (r.used) throw { code: 'SEAT_USED' };
  }
  async function takeName(name, id) { const m = await rpc('take_name', id ? { p_seat: +id[0], p_no: id[1] } : { p_name: name }); if (m.bad) throw { code: 'NOT_MATCH' }; return m }
  /* 座號和學號兩欄。都填好就馬上核對 */
  function seatField() {
    const num = (l, k) => { const i = el('input', { inputMode: 'numeric', maxLength: k, autocomplete: 'off' }); return [i, l(i)] };
    const [seat, a] = num(i => el('label', {}, el('span', { textContent: 'Seat number' }), i), 2), [no, b] = num(i => el('label', {}, el('span', { textContent: 'Student ID' }), el('span', { className: 'sid' }, el('b', { textContent: 'ck11400' }), i)), 3);
    const say = el('p', { className: 'seat-m' }), box = el('div', { className: 'seat' }, a, b, say); say.setAttribute('role', 'status'); let n = 0, last = '', t;
    const check = async () => {
      const s = seat.value.trim(), d = no.value.trim(), k = s + '|' + d; if (!/^\d{1,2}\|\d{3}$/.test(k)) { n++; last = say.textContent = ''; return } if (k === last) return; last = k; const m = ++n;
      say.className = 'seat-m'; say.textContent = 'Checking…'; let y = false, x = ''; try { await seatOk(s, d); y = true } catch (e) { x = WHY[e.code] || ''; if (!e.code) last = '' } if (m !== n) return;
      say.className = 'seat-m ' + (y ? 'yes' : 'no'); say.textContent = y ? 'Approved. Welcome to Class 227! You will see your name in the game.' : x;
    };
    for (const i of [seat, no]) { i.addEventListener('input', () => { n++; clearTimeout(t); last = say.textContent = ''; t = setTimeout(check, 500) }); i.addEventListener('change', () => { clearTimeout(t); check() }) }
    no.addEventListener('paste', e => { const m = e.clipboardData?.getData('text').match(/^\s*ck11400(\d{3})\s*$/i); if (m) { e.preventDefault(); no.value = m[1]; no.dispatchEvent(new Event('input')) } });
    const bad = () => !/^\d{1,2}$/.test(seat.value.trim()) ? (seat.focus(), 'Please type your seat number.') : !/^\d{3}$/.test(no.value.trim()) ? (no.focus(), 'Please type the last 3 digits of your student ID.') : '';
    return { box, bad, id: () => [seat.value.trim(), no.value.trim()], clear: () => { n++; seat.value = no.value = last = say.textContent = '' } };
  }
  const goodName = n => [...n].length >= 2 && [...n].length <= 20 && /[\p{L}\p{N}]/u.test(n);
  function authBox(box, done, only) {             // only = 只能登入，不能建立帳號
    let create = !only && !store.get(USER);
    const user = el('input', { maxLength: 20, autocomplete: 'username', spellcheck: false }), pass = el('input', { type: 'password', maxLength: 72 });
    const see = el('input', { type: 'checkbox' }), err = el('p', { className: 'err' }), hint = el('p', { className: 'hint' }), go = el('button', { className: 'main', type: 'submit' }), swap = el('button', { type: 'button', className: 'swap' });
    err.setAttribute('role', 'alert'); user.value = store.get(USER) || '';
    const tip = el('p', { className: 'hint tip' }), nameL = el('label', {}, el('span', { textContent: 'Name' }), user), S = seatField(); let list = false;
    const paint = () => {
      const id = create && list; tip.hidden = !create; tip.textContent = list ? TIP : OLD; nameL.hidden = id; S.box.hidden = !id; go.textContent = create ? 'Create account' : 'Sign in'; swap.textContent = create ? 'I already have an account' : 'Create a new account';
      hint.textContent = create ? 'Password: at least 8 characters. Do not use your email password. We cannot send you a forgotten password, so write it down.' : '';
      pass.autocomplete = create ? 'new-password' : 'current-password';
    };
    S.box.addEventListener('input', () => { err.textContent = '' });
    see.onchange = () => { pass.type = see.checked ? 'text' : 'password' };
    if (only) swap.hidden = true; else form0.push(name => { user.value = name; pass.value = ''; create = !name; err.textContent = ''; paint() });
    swap.onclick = () => { create = !create; err.textContent = ''; paint() };
    const form = el('form', { noValidate: true, className: 'auth' }, nameL, tip, el('label', {}, el('span', { textContent: 'Password' }), pass),
      el('label', { className: 'check' }, see, el('span', { textContent: 'Show password' })), hint, err, go, swap);
    form.onsubmit = async e => {
      e.preventDefault(); if (go.disabled) return; const n = user.value.trim(), id = create && list, say = t => { err.textContent = t };
      if (id) { const b = S.bad(); if (b) return say(b) }
      else if (!goodName(n)) { say('Please type a name with 2 to 20 characters. Chinese is fine.'); return user.focus() }
      if (pass.value.length < (create ? 8 : 1)) { say(create ? 'Please type a password with at least 8 characters.' : 'Please type your password.'); return pass.focus() }
      say(''); let ok = false;
      await busy(go, 'One moment…', async () => {
        try { await enterAccount(create, n, pass.value, id && S.id()); ok = true }
        catch (x) { say(WHY[x.code] || WHY[x.message] || (x.status === 429 ? WHY.over_request_rate_limit : x.status === 422 && x.message ? x.message : 'We cannot reach the account service right now. Please try again later.')) }
      });
      if (ok) { pass.value = ''; S.clear(); see.checked = false; pass.type = 'password'; create = false; paint(); done() }
    };
    paint(); box.replaceChildren(form); needSeat().then(y => { if (y) { list = true; nameL.after(S.box); paint() } });
  }
  const signOut = async () => { if (typeof Push !== 'undefined') await Push.drop(); await (await auth()).auth.signOut({ scope: 'local' }) };
  const device = () => {
    let d = store.get('word-puzzle-device');
    if (!d) store.set('word-puzzle-device', d = crypto.randomUUID());
    return d;
  };

  /* ---------- 圖片 ---------- */
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src });
  const draw = (img, w, h, sx, sy, sw, sh) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#fbf7f3'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
    x.drawImage(img, sx, sy, sw, sh, 0, 0, w, h); return c;
  };
  // 檢查格式 → 置中裁成 4:5 → 縮成 960x1200 JPEG（重新編碼，照片裡的地點等資訊不會留下）
  async function prepare(file) {
    if (file.size > 10 * 1024 * 1024) throw new Error('Please choose a picture smaller than 10 MB.');
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()), s = String.fromCharCode(...b);
    if (!(s.startsWith('\xff\xd8\xff') || s.startsWith('\x89PNG') || (s.startsWith('RIFF') && s.slice(8) === 'WEBP')))
      throw new Error('Please choose a JPG, PNG or WebP picture.');
    const url = URL.createObjectURL(file);
    try {
      const img = await load(url).catch(() => { throw new Error('This picture cannot be opened. Please try another one.') });
      const W = img.naturalWidth, H = img.naturalHeight;
      if (Math.min(W, H) < 300) throw new Error('This picture is too small. Please choose a larger one.');
      const w = Math.min(W, H * .8), h = w / .8, c = draw(img, 960, 1200, (W - w) / 2, (H - h) / 2, w, h);
      for (const q of [.85, .75, .6, .45, .3]) {
        const d = c.toDataURL('image/jpeg', q), data = d.slice(d.indexOf(',') + 1);
        if (data.length < 540000) return { data, preview: d };
      }
      throw new Error(TEXT.BAD_IMAGE);
    } finally { URL.revokeObjectURL(url) }
  }
  async function getLevel(code) {
    const l = await rpc('get_level', { p_code: code });
    return l && { code: l.code, title: l.title, author: l.author || '', src: 'data:image/jpeg;base64,' + l.image };
  }
  const thumb = async src => { const i = await load(src); return draw(i, 144, 144, 0, 90, 960, 960).toDataURL('image/jpeg', .75) };

  /* ---------- 對話框 ---------- */
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e };
  // 按第一次提醒，再按一次才執行
  const twice = (b, ask, f) => { const t = b.textContent; let armed = false; b.onclick = () => { if (armed) return f(); armed = true; b.textContent = ask; setTimeout(() => { armed = false; b.textContent = t }, 4000) } };
  const busy = async (b, text, f) => { const t = b.textContent; b.disabled = true; b.textContent = text; try { return await f() } finally { b.disabled = false; b.textContent = t } };
  const open = id => { const d = $(id); if (!d.open) d.showModal() };
  let hooks = {}, ready = null, likes = null, signed = false;

  function mine() {
    const list = (store.get(MINE) || []).filter(m => new Date(m.exp) > new Date()); store.set(MINE, list);
    $('m-mine').hidden = !list.length;
    $('m-list').replaceChildren(...list.map(m => {
      const del = el('button', { type: 'button', textContent: 'Delete' });
      twice(del, 'Tap again to delete', async () => { $('m-dmsg').textContent = await remove(m.code, m.del) });
      return el('li', {}, el('span', {}, el('b', { textContent: m.title }), el('span', { textContent: m.code, className: 'code' })), del);
    }));
  }
  async function remove(code, del) {
    try {
      const ok = await rpc('delete_level', { p_code: code, p_delete_code: del });
      const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, ''), known = (store.get(MINE) || []).some(m => m.code === clean && m.del === del);
      if (ok || known) { store.set(MINE, store.get(MINE)?.filter(m => m.code !== clean)); mine(); return ok ? 'The puzzle and its picture are deleted.' : 'This puzzle was already gone.' }
      return 'These codes do not match. Please check both of them.';
    } catch (e) { return message(e) }
  }
  async function account() {                  // 登入後，遊戲名字就是帳號的名字
    let s = null; try { s = await session() } catch {}
    if (s) {
      const check = rpc('player_name').then(async m => {
        const old = userOf(s);
        if (!m.name) { await signOut(); return 'out' }                    // 帳號還沒取名就中斷了
        if (m.set ? m.name !== old : !old) { keep(s, m.name); if (old) hooks.renamed(old, m.name); return 'new' }
      }).catch(() => {});
      if (!userOf(s)) { if (await check === 'out') s = null } else check.then(x => { if (x) show(x === 'out' ? null : s) });
    }
    show(s); return s;
  }
  function show(s) {
    const n = userOf(s), was = $('nf').classList.contains('acct'); $('nf').classList.toggle('acct', !!n); $('n-acc').hidden = !s; $('n-mail').textContent = n; $('n-hi').textContent = n ? `Ready to play, ${n}?` : '';
    if (n) $('name').value = n; else if (was) $('name').value = '';
    hooks.account?.(n); if (now) social(now, title); invitedNote(); gifts().catch(() => {});
  }
  // 按 Start：沒登入先問要不要登入
  async function begin() {
    if (!on) return hooks.start();
    const s = await account(); s ? hooks.start() : hooks.go('sign');
  }
  async function makeForm() { $('m-20').classList.remove('got'); $('m-20').innerHTML = hooks.canMake?.() ? '<i class="coin" aria-hidden="true"></i> Make a puzzle today and get 20 coins.' : '';
    let s = null; try { s = await session() } catch {}
    ready = null; $('mf').reset(); $('m-pre').hidden = true; $('m-err').textContent = $('m-dmsg').textContent = '';
    $('mf').hidden = !s; $('m-sign').hidden = !!s; $('m-done').hidden = true; $('m-by').textContent = userOf(s); mine(); open('make');
  }
  const copy = async (b, text, src) => {
    try { await navigator.clipboard.writeText(text) }
    catch { const r = document.createRange(); r.selectNodeContents(src); getSelection().removeAllRanges(); getSelection().addRange(r); try { document.execCommand('copy') } catch {} }
    const t = 'Copy'; b.textContent = 'Copied'; setTimeout(() => b.textContent = t, 1800);
  };

  // 評價：取代原本整站的讚。資料庫還沒更新時（rOn = false）維持原本的愛心
  let rOn = true, R = null, rvN = 0;
  const HEART = 'M12 20.5C5 15.5 2.5 12 2.5 8.3A5 5 0 0 1 12 6.2a5 5 0 0 1 9.5 2.1c0 3.7-2.5 7.2-9.5 12.2z';
  const starBar = n => { const e = el('span', { className: 'st', textContent: '★'.repeat(n) + '☆'.repeat(5 - n) }); e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${n} of 5 stars`); return e };
  const paintStars = () => { const v = +($('rw-f').elements.stars.value || 0); document.querySelectorAll('#rw-s label').forEach((l, i) => l.classList.toggle('on', i < v)) };
  async function openReview() {
    const no = ++rvN; $('rw-m').textContent = ''; if (!R) $('rw-avg').textContent = 'Loading…'; open('rvw'); $('rvw').scrollTop = 0;
    let s = null; try { s = await session() } catch {} if (no !== rvN) return;
    $('rw-f').hidden = !s; $('rw-sign').hidden = !!s; $('rw-un').hidden = !likes?.mine;
    if (s) { const n = userOf(s); $('rw-n').textContent = n; $('rw-top').querySelector('.av')?.remove(); $('rw-top').prepend(face(n)) }
    try { const r = await rpc('site_reviews'); if (no === rvN) showReviews(r, true) } catch (e) { if (no === rvN) $('rw-avg').textContent = message(e) }
  }
  function showReviews(r, fill) {             // fill = 把我以前寫的放回表單
    R = r; const m = r.mine;
    if (fill) { $('rw-f').elements.stars.value = m ? String(m.stars) : ''; if (!m) document.querySelectorAll('#rw-s input').forEach(i => { i.checked = false }); $('rw-b').value = m?.body || ''; paintStars() }
    $('rw-go').textContent = m ? 'Update' : 'Post'; $('rw-del').hidden = !m; if (m?.hidden && fill) $('rw-m').textContent = 'Your review is hidden because players reported it. The site owner will check it.';
    $('rw-avg').textContent = r.n ? `${Number(r.avg).toFixed(1)} of 5 stars, ${r.n} ${r.n === 1 ? 'review' : 'reviews'}` : 'No reviews yet. Be the first!';
    $('rw-l').replaceChildren(...r.items.map(x => {
      const b = x.mine ? '' : el('button', { type: 'button', textContent: 'Report' }), li = el('li', {}, face(x.name), el('p', {}, el('b', { textContent: x.name }), hooks.badge?.(x.badge) || '', starBar(x.stars), x.body), el('time', { dateTime: x.at, textContent: when(x.at) }), b);
      if (b) twice(b, 'Tap again to report', async () => { try { await rpc('report_review', { p_id: x.id }); b.replaceWith(el('span', { className: 'hint', textContent: 'Reported' })) } catch (e) { b.disabled = true; b.textContent = e.message === 'SIGN_IN' || /permission denied/.test(e.message) ? 'Sign in to report' : 'Not sent' } });
      return li;
    }));
  }
  function showLikes() {
    const n = likes?.count;
    if (!rOn) document.querySelectorAll('.like.com').forEach(b => { b.querySelector('path').setAttribute('d', HEART); b.querySelector('span').textContent = n == null ? 'Like' : n === 1 ? '1 like' : `${n} likes`; b.classList.toggle('mine', !!likes?.mine) });
    if (!likes) { $('l-h').textContent = 'Likes'; return }
    $('l-h').textContent = n === 0 ? 'Be the first to like Word Puzzle' : n === 1 ? '1 person likes Word Puzzle' : `${n} people like Word Puzzle`;
    $('l-names').replaceChildren(...likes.names.map(x => el('li', { textContent: x })));
    const more = n - likes.names.length; $('l-anon').textContent = more ? `${likes.names.length ? 'and ' : ''}${more} anonymous` : '';
    $('lf').hidden = likes.mine || !signed; $('l-sign').hidden = signed; $('l-mine').hidden = !likes.mine;
  }
  /* ---------- 照片的讚與鈴鐺 ----------
     資料庫還沒有這項功能時（plOn = false），按鈕和鈴鐺都不出現 */
  let plOn = false, bellT = 0; const PL = {};
  const plReady = rpc0 => rpc0.then(() => true, e => /permission denied|SIGN_IN/.test(e.message));
  /* 主畫面圖示上的未讀標記：和鈴鐺的數字一樣。全部看完就清掉，Android 的圓點跟著通知列，所以把舊通知也收掉 */
  async function mark(n) { try { if (n) await navigator.setAppBadge?.(n); else { await navigator.clearAppBadge?.(); const g = await navigator.serviceWorker?.getRegistration?.(); for (const x of await g?.getNotifications?.() || []) x.close() } } catch {} }
  async function bell() {
    let s = null; try { s = await session() } catch {}
    const no = ++bellT, show = n => { if (no === bellT) document.querySelectorAll('.bell').forEach(b => { b.hidden = !s || !plOn; b.classList.toggle('lit', n > 0); b.querySelector('b').textContent = n > 99 ? '99+' : n || ''; b.setAttribute('aria-label', n ? `Menu: ${n} new` : 'Menu') }) };
    if (!s) { got = null; toggle(null); mark(0) }
    if (!s || !plOn) { show(0); return null }
    const r = await rpc('my_likes'); r.people ??= new Set(r.items.map(x => x.name.toLowerCase())).size; r.total ??= r.items.length; const lt = (await (hooks.letters?.() ?? 0).catch?.(() => hooks.news?.()?.n || 0) || 0) + (await hooks.asks?.().catch(() => 0) || 0); show(r.unread + (r.c_unread || 0) + lt); if (no === bellT) mark(r.unread + (r.c_unread || 0) + lt); if (no === bellT) { got = r; fill() } return r;
  }
  // 選單：從鈴鐺旁邊滑出來。got = 最近一次讀到的讚
  let got = null, at = null;
  const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
  function fill() {
    const m = hooks.menu(); $('mn-nn').textContent = store.get(USER) || ''; $('mn-wn').textContent = m.missed || ''; $('mn-r').hidden = !m.rank;
    $('mn-ln').textContent = got ? people(got.people) : ''; $('mn-new').hidden = !got?.unread; $('mn-new').textContent = got?.unread ? `${got.unread} new` : '';
    $('mn-i').hidden = !gOn; $('mn-in').textContent = G?.friends ? `${G.friends} joined` : '';
    { const n = hooks.news?.(), E = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v12.5H3z"/><path d="M3.3 6.400 12 13l8.700-6.600" fill="none"/></svg>';
      $('mn-m').hidden = !n; $('mn-mnew').hidden = !n?.n; $('mn-mnew').textContent = n?.n ? `${n.n} new` : '';
      $('mn-lt').replaceChildren(...(hooks.askRows?.() || []).map(x => { const b = el('button', { type: 'button', className: 'mn-let mn-hp', innerHTML: '<img data-lex="face" src="' + Bag.pic('face') + '" alt="" width="34" height="34">' }); b.append(el('span', { textContent: x.text })); b.onclick = () => { const a = at; toggle(null); a?.focus({ preventScroll: true }); x.go() }; return b }), ...(n?.list || []).slice(0, 3).map(x => { const b = el('button', { type: 'button', className: 'mn-let', innerHTML: E }); b.append(el('span', { textContent: `${x.name} sent you a letter!` })); b.onclick = () => { const a = at; toggle(null); a?.focus({ preventScroll: true }); hooks.letter(x) }; return b })) }
    $('mn-c').hidden = got?.c_total == null; $('mn-cn').textContent = got?.c_total || ''; $('mn-cnew').hidden = !got?.c_unread; $('mn-cnew').textContent = got?.c_unread ? `${got.c_unread} new` : '';
  }
  function toggle(b) {                        // b = 按下的鈴鐺；null = 關閉
    const m = $('menu'); at?.setAttribute('aria-expanded', false);
    if (!b || !m.hidden && at === b) { m.hidden = true; at = null; return }
    at = b; b.after(m); fill(); m.hidden = false; b.setAttribute('aria-expanded', true); bell().catch(() => {});
  }
  // 個人檔案：名字、加入日期、學習進度、收到的讚和留言
  async function profile() {
    const s = await session(); if (!s) return; const n = userOf(s), d = s.user.created_at; $('pf-n').textContent = n; $('pf-top').querySelector('.av')?.remove(); $('pf-top').prepend(face(n));
    $('pf-j').textContent = d ? `Joined ${new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}` : '';
    const rows = [...hooks.profile(), ...(got ? [['Likes on my pictures', got.total]] : []), ...(got?.c_total != null ? [['Comments on my pictures', got.c_total]] : []), ...(gOn && G ? [['Friends who joined', G.friends || 0]] : [])];
    $('pf-l').replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: String(v) }))));
  }
  /* 有班級名單時，改名就是換成名單上的名字；已經是了就不用再改 */
  let RS, real = false;
  async function renameForm() {
    if (!await needSeat()) return; real = true; if (!RS) { RS = seatField(); $('rn-in').after(RS.box) } RS.clear(); $('rn-in').hidden = $('rn-f').querySelector('label').hidden = true;
    $('pf-c').textContent = 'Use my real name'; $('rn-t').textContent = TIP + ' Your pictures, likes, comments and ranking will show your real name. You can change it once a day.';
    try { const m = await rpc('player_name'); $('pf-c').hidden = $('rn-f').hidden = !!m.real } catch {}
  }
  async function openRename() {
    renameForm();
    const n = userOf(await session()); $('rn-in').value = n; $('rn-err').textContent = $('rn-ok').textContent = ''; profile(); open('ren'); $('ren').scrollTop = 0; $('ren').querySelector('.x').focus();
    Promise.all([bell(), gOn ? gifts() : 0]).then(() => { if ($('ren').open) profile() }).catch(() => {});
  }
  async function rename() {
    const n = $('rn-in').value.trim(), err = t => { $('rn-err').textContent = t }, old = userOf(await session()); err(''); $('rn-ok').textContent = '';
    if (real) { const b = RS.bad(); if (b) return err(b) }
    else if (!goodName(n)) { err('Please type a name with 2 to 20 characters. Chinese is fine.'); return $('rn-in').focus() }
    else if (n === old) return err('This is already your name.');
    await busy($('rn-go'), 'Saving…', async () => {
      try { const m = await takeName(n, real && RS.id()); keep(await session(), m.name); hooks.renamed(old, m.name); form0.forEach(f => f(m.name)); await account(); refresh().catch(() => {}); $('rn-in').value = m.name; profile(); $('rn-ok').textContent = `Your name is now ${m.name}. Use it the next time you sign in.` }
      catch (e) { err(WHY[e.code] || WHY[e.message] || message(e)) }
    });
  }
  // 換人玩：登出，並清掉登入表單裡前一個人的名字
  async function leave() { try { if (await session()) await signOut() } catch {} store.set(USER); store.set(UID); form0.forEach(f => f('')); show(null); refresh().catch(() => {}) }
  async function openNews(talk) {              // talk = 留言，否則是讚
    $('be-h').textContent = talk ? 'Comments on your pictures' : 'Likes on your pictures'; $('be-t').textContent = 'Loading…'; $('be-l').replaceChildren(); open('bells');
    try {
      const r = await bell(); if (!r) { $('be-t').textContent = TEXT.SIGN_IN; return }
      const all = talk ? r.comments : r.items, n = talk ? r.c_unread : r.unread;
      $('be-t').textContent = talk ? (all.length ? '' : 'No comments yet. When someone comments on a picture you made, you will see it here.')
        : r.total ? `${people(r.people)} liked your pictures, with ${r.total} ${r.total === 1 ? 'like' : 'likes'} in total.` : 'No likes yet. When someone likes a picture you made, you will see who it was here.';
      const row = x => {
        const li = el('li', { className: x.new ? 'new' : '' }, el('b', { textContent: x.name }), talk ? ` commented on “${x.title}”` : FACE[x.kind] ? ` reacted ${FACE[x.kind][0]} to your picture “${x.title}”` : ` liked your picture “${x.title}”`);
        if (talk) li.append(el('span', { className: 'qk' }, hooks.stick?.(x.body) || x.body));
        li.append(el('time', { dateTime: x.at, textContent: when(x.at) }));
        if (talk) { const b = el('button', { type: 'button', textContent: 'Delete' }); twice(b, 'Tap again to delete', async () => { try { await rpc('delete_comment', { p_id: x.id }); li.remove(); bell().catch(() => {}); if (now) social(now, title) } catch (e) { $('be-t').textContent = message(e) } }); li.append(b) }
        return li;
      }, part = (t, a) => a.length ? [el('h3', { textContent: t }), el('ul', {}, ...a.map(row))] : [];
      $('be-l').replaceChildren(...part('New', all.filter(x => x.new)), ...part('Earlier', all.filter(x => !x.new)));
      if (n && typeof Push !== 'undefined') Push.offer($('be-l'));
      if (n) { await rpc(talk ? 'seen_comments' : 'seen_likes', { p_at: all[0].at }); await bell() }
    } catch (e) { if (!$('be-l').children.length) $('be-t').textContent = message(e) }
  }
  let want = null;                            // 登入後要接著按讚的照片
  /* ---------- 照片底下：愛心、留言泡泡、Liked by ---------- */
  /* 古銅色圖示：ui/signs.webp 一排 8 格，第 8 格是按過讚的紅色愛心 */
  const SIGN = ['heart', 'talk', 'up', 'laugh', 'wow', 'sad', 'pray', 'loved'];
  const sign = id => `<i class="sg" style="--k:${SIGN.indexOf(id)}" aria-hidden="true"></i>`;
  const face = n => { const e = el('span', { className: 'av ' + 'abcd'[[...n.toLowerCase()].reduce((t, x) => t + x.charCodeAt(0), 0) % 4], textContent: n[0] }); e.setAttribute('aria-hidden', true); return e };
  const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  /* ---------- 邀請朋友，解鎖更多表情 ----------
     資料庫還沒有這項功能時（gOn = false），不會出現視窗、選單和表情 */
  const FACE = { up: ['👍', 'Thumbs up'], laugh: ['😂', 'Laughing'], wow: ['😮', 'Surprised'], sad: ['😢', 'Sad'], pray: ['🙏', 'Thank you'] }, INV = 'word-puzzle-invite', SEEN = 'word-puzzle-gift';
  let gOn = false, G = null, gUid = null;
  const code8 = t => (t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  async function gifts() {                    // 讀邀請碼；剛建立的帳號順便登記是誰邀請的；解鎖了就通知一次
    let s = null; try { s = await session() } catch {}
    if (!s || !gOn) { G = gUid = null; return null }
    if (store.get(INV)) { try { await rpc('join_invite', { p_code: store.get(INV) }); store.set(INV); invitedNote() } catch {} }
    G = await rpc('gift'); gUid = s.user.id; hooks.invited?.();
    if (G.open && store.get(SEEN) !== gUid && hooks.quiet?.()) { store.set(SEEN, gUid); showGift(true) }
    if (G.open && PL[now] && !PL[now].perk) social(now, title);
    return G;
  }
  document.querySelectorAll('.em').forEach(e => { e.innerHTML = Object.keys(FACE).map(sign).join('') });
  const invitedNote = () => document.querySelectorAll('.gf').forEach(e => { e.hidden = !gOn || !store.get(INV) || !!store.get(USER) });
  let stay = false;                           // 邀請畫面開著時，只有右上角的 × 能關
  function showGift(done) {                   // done = 剛解鎖；否則是邀請畫面
    const inn = !!G; $('gi-h').textContent = done ? 'New reactions unlocked!' : 'A free gift for you';
    $('gi-t').textContent = done ? (G.friends ? 'Your classmate joined and finished a puzzle.' : 'Your gift is ready.') + ' You can now use these under every picture.'
      : `Send your link to one classmate from Class 227. When they create an account with it and finish one puzzle, you both unlock these reactions. ${Friends.on() ? `You also get ${Friends.BY} coins for each classmate, and your classmate gets ${Friends.NEW}. ` : ''}Only names on our class list can create an account.${G?.friends ? ` ${G.friends} ${G.friends === 1 ? 'classmate has' : 'classmates have'} joined so far.` : ''}`;
    $('gi-in').hidden = done || !inn; $('gi-sign').hidden = done || inn; $('gi-ok').hidden = !done; $('gi-ok').textContent = 'Great!'; stay = !done; $('gi-say').textContent = '';
    if (inn && !done) $('gi-m').value = `背單字的拼圖遊戲(Word Puzzle):\n\n答對一題就拿掉一塊，最後會看到底下藏的照片。\n用以下我的連結建立帳號並玩完一張拼圖，我們都會解鎖新表情 👍😂😮😢🙏，還有金幣可以拿\n（227 班專用，要用座號和學號建立帳號）\n${location.origin}${location.pathname}?i=${G.code}`;
    if (!$('gift').open) open('gift'); $('gift').scrollTop = 0;
  }
  async function invite(auto) {               // auto = 遊戲中自動跳出；已經解鎖的人不打擾
    if (!gOn) return false; try { await gifts() } catch { return false }
    if (auto && (G?.open || !hooks.quiet?.())) return !!G?.open; showGift(false); return true;
  }
  let plV = 0;                                // 按讚後，較早送出、較晚回來的舊結果不能蓋掉新的
  let now = null, title = '';                 // 目前顯示的照片
  const QUICK = ['So cute!', 'Wow!', 'Haha!'], said = new Set; let maker = '';
  function social(code, name, by = code === now ? maker : '') {
    maker = by || '';
    const box = $('social');
    if (!code || !plOn) { now = null; box.hidden = true; box.replaceChildren(); if (code) { now = code; title = name } return }
    const again = now === code; now = code; title = name; if (!again) { box.classList.add('nudge'); setTimeout(() => box.classList.remove('nudge'), 5000) }   // 愛心跳兩下，提醒可以按讚 if (!again || box.hidden) paint();
    const v = ++plV; rpc('picture_likes', { p_code: code }).then(k => { if (v !== plV) return; PL[code] = k; if (now === code) paint() }).catch(() => {});
  }
  function paint(pop) {
    const box = $('social'), k = PL[now], code = now; box.hidden = !k; if (!k) return box.replaceChildren();
    const open_ = k.comments != null, err = el('p', { className: 'err' }); err.setAttribute('role', 'alert');   // 資料庫還沒更新時沒有留言
    const kinds = gOn && k.kinds, love = kinds ? k.kind === 'love' : k.mine, hn = kinds ? k.kinds.love || 0 : k.n;
    const heart = el('button', { type: 'button', className: (love ? 'on' : '') + (pop && love ? ' pop' : ''), innerHTML: sign(love ? 'loved' : 'heart'), disabled: k.own }); heart.append(String(hn));
    heart.setAttribute('aria-label', `${k.own ? 'Likes' : love ? 'Remove my like' : 'Like this picture'}, ${hn}`); if (!k.own) heart.setAttribute('aria-pressed', !!love);
    heart.onclick = () => kinds && k.mine && !love ? press(code, true, 'love') : press(code, !love);
    const row = el('div', { className: 'acts' }, heart);
    if (open_) { const talk = el('button', { type: 'button', innerHTML: sign('talk') }); talk.append(String(k.comments)); talk.setAttribute('aria-label', `Comments, ${k.comments}`); talk.onclick = openComments; row.append(talk) }
    const parts = [row];
    // 拼完先問感想，還有三句現成的留言，點一下就送出
    if (!k.own) parts.unshift(el('p', { className: 'ask', textContent: maker ? `${maker} made this. Tell them what you think!` : 'What do you think of this picture?' }));
    if (!k.own && open_) {
      const say = el('div', { className: 'qk' }); say.setAttribute('role', 'group'); say.setAttribute('aria-label', 'Quick comments');
      if (said.has(code)) { const b = el('button', { type: 'button', textContent: 'See all comments' }); b.onclick = openComments; say.append(el('span', { textContent: 'Comment posted!' }), b) }
      else { const plan = hooks.fee?.plan(); if (plan) say.append(el('span', { className: 'plan', textContent: plan })); for (const t of QUICK) { const b = el('button', { type: 'button', textContent: t }); b.setAttribute('aria-label', `Post the comment: ${t}`); b.onclick = () => quick(code, t); say.append(b) } const b = el('button', { type: 'button', className: 'own', textContent: 'Write my own…' }); b.onclick = openComments; say.append(b, ...hooks.fee?.stickers(t => quick(code, t)) || []) }
      parts.push(say);
    }
    const names = k.names || [];
    if (kinds) {
      const r = el('div', { className: 'faces' }); r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Reactions');
      for (const [id, [, word]] of Object.entries(FACE)) {
        const n = k.kinds[id] || 0, mine = k.kind === id, lock = !k.perk && !k.own; if (k.own && !n) continue;
        const b = el('button', { type: 'button', className: (mine ? 'on' : '') + (lock ? ' lock' : ''), disabled: k.own }, el('span', { innerHTML: sign(id) }), n ? String(n) : '');
        b.setAttribute('aria-label', `${word}, ${n}${lock ? ', locked' : ''}`); if (!k.own && !lock) b.setAttribute('aria-pressed', mine);
        b.onclick = () => lock ? invite() : press(code, !mine, id); r.append(b);
      }
      if (!k.perk && !k.own) { const b = el('button', { type: 'button', className: 'un', textContent: 'Unlock' }); b.setAttribute('aria-label', 'Unlock more reactions'); b.onclick = () => invite(); r.append(b) }
      if (r.children.length) row.append(r);
    }
    if (k.n && open_) {
      const more = k.n - 1, line = el('span', {}, kinds && hn < k.n ? 'Reactions from ' : 'Liked by ');
      if (names.length) { line.append(el('b', { textContent: names[0] })); if (more) line.append(` and ${more} ${more === 1 ? 'other' : 'others'}`) } else line.append(people(k.n));
      parts.push(el('p', { className: 'by' }, ...(names.length ? [el('span', { className: 'avs' }, ...names.map(face))] : []), line));
    }
    if (!k.own && !k.mine) parts.push(el('p', { className: 'hint', textContent: open_ ? 'Other players can see your name on likes and comments.' : 'The person who made it will see your name.' }));
    const had = box.contains(document.activeElement) && [...box.querySelectorAll('button')].indexOf(document.activeElement);
    box.replaceChildren(...parts, err); if (had !== false && had >= 0) box.querySelectorAll('button')[had]?.focus({ preventScroll: true });
  }
  async function press(code, on, kind) {
    const box = $('social'), err = t => { if (now === code) box.querySelector('.err').textContent = t }; let s = null; try { s = await session() } catch {}
    const open_ = PL[code].comments != null;
    if (!s) { want = () => press(code, true, kind); $('ps-t').textContent = open_ ? 'Other players can see your name on pictures you like.' : 'The person who made it will see your name.'; $('ps-h').textContent = 'Sign in to like this picture'; return open('psign') }
    err(''); const b = box.querySelector('button'); b.disabled = true;
    try { plV++; const k = kind ? await rpc('react_picture', { p_code: code, p_kind: on ? kind : '' }) : await rpc('like_picture', { p_code: code, p_name: userOf(s), p_on: on, ...(open_ ? { p_public: true } : {}) }); plV++; PL[code] = k; if (now === code) paint(on) }
    catch (e) { if (e.message === 'OWN') { PL[code] = { ...PL[code], own: true }; if (now === code) paint() } else { b.disabled = false; err(message(e)) } }
  }
  let postC;
  async function quick(code, t) {
    const box = $('social'), err = m => { if (now === code) box.querySelector('.err').textContent = m }; let s = null; try { s = await session() } catch {}
    if (!s) { want = () => quick(code, t); $('ps-t').textContent = 'Other players can see your name on your comments.'; $('ps-h').textContent = 'Sign in to comment'; return open('psign') }
    const all = [...box.querySelectorAll('.qk button')]; if (all.some(b => b.disabled)) return; err(''); const poor = hooks.fee?.short(t); if (poor) return err(poor); all.forEach(b => { b.disabled = true });
    try { const a = await rpc('add_comment', { p_code: code, p_name: userOf(s), p_body: t }); hooks.fee?.paid(t); plV++; said.add(code); if (PL[code]) PL[code].comments = a.length; if (now === code) { paint(); box.querySelector('.qk button')?.focus({ preventScroll: true }) } }
    catch (e) { all.forEach(b => { b.disabled = false }); err(message(e)) }
  }
  async function openComments() {
    const code = now; $('cm-h').textContent = `Comments on “${title}”`; $('cms').dataset.code = code; $('c-err').textContent = ''; $('cm-l').replaceChildren(); $('cm-t').textContent = 'Loading…';
    let s = null; try { s = await session() } catch {} $('cf').hidden = !s; $('cm-sign').hidden = !!s; open('cms');
    try { const a = await rpc('picture_comments', { p_code: code }); if ($('cms').dataset.code === code) showComments(a) } catch (e) { $('cm-t').textContent = message(e) }
  }
  function showComments(a) {
    const code = $('cms').dataset.code; if (PL[code]) { PL[code].comments = a.length; if (now === code) paint() }
    $('cm-t').textContent = a.length ? '' : 'No comments yet. Be the first!'; if (hooks.fee) { $('c-plan').textContent = hooks.fee.plan(); $('c-stk').replaceChildren(...hooks.fee.stickers(t => postC(null, t))) }
    $('cm-l').replaceChildren(...a.map(x => {
      const b = el('button', { type: 'button', textContent: x.can ? 'Delete' : 'Report' }), li = el('li', {}, face(x.name), el('p', {}, el('b', { textContent: x.name }), hooks.badge?.(x.badge) || '', ' ', hooks.stick?.(x.body) || x.body), el('time', { dateTime: x.at, textContent: when(x.at) }), b);
      twice(b, x.can ? 'Tap again to delete' : 'Tap again to report', async () => {
        try {
          if (x.can) { await rpc('delete_comment', { p_id: x.id }); showComments(await rpc('picture_comments', { p_code: code })) }
          else { await rpc('report_comment', { p_id: x.id }); b.replaceWith(el('span', { className: 'hint', textContent: 'Reported' })); $('cm-t').textContent = 'Thank you. The report has been sent.' }
        } catch (e) { $('cm-t').textContent = message(e) }
      });
      return li;
    }));
    hooks.tag?.(a.map((x, i) => [x.name, $('cm-l').children[i]?.querySelector('p b')]));
  }
  const refresh = async () => { bell().catch(() => {});  try { signed = !!await session() } catch { signed = false } likes = await rpc('likes_summary'); showLikes() };
  async function like(name) { likes = await rpc('like_site', { p_name: name }); showLikes() }

  function init(h) {
    hooks = h;
    if (!on) return;
    document.querySelectorAll('.com').forEach(e => e.hidden = false);
    document.querySelectorAll('dialog').forEach(d => {
      const x = d.querySelector('.x'); if (x) x.onclick = () => { if (d.id === 'gift') stay = false; d.close() };
      d.addEventListener('click', e => { if (e.target === d && !(d.id === 'gift' && stay)) d.close() });
    });

    authBox($('s-auth'), async () => { await account(); hooks.start(); refresh().catch(() => {}) });
    authBox($('m-auth'), async () => { await account(); $('m-sign').hidden = true; $('mf').hidden = false; $('m-by').textContent = userOf(await session()); refresh().catch(() => {}) });
    authBox($('l-auth'), async () => { await account(); $('l-name').value ||= hooks.name(); await refresh().catch(() => {}); showLikes() });
    $('s-skip').onclick = () => hooks.start();
    $('n-out').onclick = async () => { try { await signOut() } catch {} await account(); refresh().catch(() => {}) };
    $('b-make').onclick = $('g-make').onclick = makeForm;
    $('m-file').onchange = async e => {
      const f = e.target.files[0]; ready = null; $('m-pre').hidden = true; $('m-err').textContent = '';
      if (!f) return;
      try { const r = await prepare(f); if (e.target.files[0] !== f) return; ready = r; $('m-pre').src = r.preview; $('m-pre').hidden = false }
      catch (x) { $('m-err').textContent = x.message; e.target.value = '' }
    };
    $('mf').onsubmit = async e => {
      e.preventDefault(); const title = $('m-title').value.trim(), err = t => { $('m-err').textContent = t };
      if (!ready) return err('Please choose a picture first.');
      if (!title) return err(TEXT.NO_TITLE);
      const by = $('m-by').textContent, pub = $('m-pub').checked;
      if (!by) return err(TEXT.NO_AUTHOR);
      if (!$('m-ok').checked) return err('Please confirm that everyone in the picture agrees.');
      const topic = $('m-quiz').hidden ? '' : $('m-topic').value.trim(), word = $('m-quiz').hidden ? '' : $('m-word').value.trim(), ask = topic || word;
      if (ask) { if (topic.length < 2) return err(TEXT.Q_TOPIC); if (!/^[a-z]+(['’-][a-z]+)?$/i.test(word) || word.length < 2) return err(TEXT.Q_WORD); if (!$('m-agree').checked) return err(TEXT.Q_AGREE) }
      err('');
      await busy($('m-go'), 'Making your puzzle…', async () => {
        try {
          const base = { p_title: title, p_image: ready.data, p_author: by, p_public: pub }, l = ask ? await rpc('create_quiz', { ...base, p_topic: topic, p_word: word, p_agree: true }) : await rpc('create_level', { ...base, p_by_name: true });
          store.set(MINE, [{ code: l.code, del: l.delete_code, title: l.title, exp: l.expires_at }, ...(store.get(MINE) || [])]);
          $('m-url').textContent = location.host + location.pathname.replace(/\/$/, ''); $('m-name').textContent = l.title; $('m-code').textContent = l.code; $('m-who').textContent = by; $('m-del').textContent = l.delete_code;
          $('m-exp').textContent = new Date(l.expires_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
          { const n = hooks.made?.() || 0; $('m-20').innerHTML = n ? `<i class="coin" aria-hidden="true"></i> You get ${n} coins for this puzzle!` : ''; $('m-20').classList.add('got') } $('m-all').hidden = !pub; $('mf').hidden = true; $('m-done').hidden = false; mine(); $('make').scrollTop = 0; $('m-play').focus();
        } catch (x) { if (x.message === 'SIGN_IN') { $('mf').hidden = true; $('m-sign').hidden = false; $('m-sign').querySelector('.err').textContent = message(x) } else err(message(x)) }
      });
    };
    $('m-pcopy').onclick = e => copy(e.target, $('m-prompt').textContent, $('m-prompt'));
    $('m-copy').onclick = e => copy(e.target, $('m-who').textContent, $('m-who'));
    $('m-play').onclick = () => { $('make').close(); hooks.play($('m-code').textContent, $('m-who').textContent) };
    $('m-more').onclick = makeForm;
    $('df').onsubmit = async e => {
      e.preventDefault(); if (!$('d-code').value.trim() || !$('d-del').value.trim()) return void ($('m-dmsg').textContent = 'Please type both codes.');
      $('m-dmsg').textContent = await busy($('d-go'), 'Deleting…', () => remove($('d-code').value, $('d-del').value));
    };

    plReady(rpc('site_reviews').then(r => { R = r })).then(ok => { rOn = ok; if (!ok) showLikes() });
    $('rw-s').onchange = () => { paintStars(); $('rw-m').textContent = '' };
    authBox($('rw-auth'), async () => { await account(); refresh().catch(() => {}); openReview() });
    $('rw-f').onsubmit = async e => {
      e.preventDefault(); const v = +(e.target.elements.stars.value || 0), say = t => { $('rw-m').textContent = t }; if (!v) return say(message({ message: 'NO_STARS' })); say('');
      let ok = false; await busy($('rw-go'), 'Posting…', async () => { try { showReviews(await rpc('write_review', { p_stars: v, p_body: $('rw-b').value }), false); ok = true } catch (x) { say(message(x)) } });
      if (ok) { $('rw-go').textContent = 'Update'; say(R.mine?.hidden ? 'Saved. Your review stays hidden until the site owner checks it.' : 'Thank you! Your review is posted.') }
    };
    twice($('rw-del'), 'Tap again to delete', async () => { if (!R?.mine) return; try { showReviews(await rpc('delete_review', { p_id: R.mine.id }), true); $('rw-m').textContent = 'Your review is deleted.' } catch (x) { $('rw-m').textContent = message(x) } });
    $('rw-un').onclick = async () => { try { likes = await rpc('unlike_site'); showLikes(); $('rw-un').hidden = true; $('rw-m').textContent = 'Your like is removed.' } catch (x) { $('rw-m').textContent = message(x) } };
    document.querySelectorAll('.like').forEach(b => b.onclick = async () => {
      if (rOn) return openReview();
      $('l-name').value ||= hooks.name(); $('l-err').textContent = ''; try { signed = !!await session() } catch { signed = false } showLikes(); open('likes');
      try { await refresh() } catch (x) { $('l-err').textContent = message(x) }
    });
    $('lf').onsubmit = async e => {
      e.preventDefault(); const pub = $('l-pub').checked, name = pub ? $('l-name').value.trim() : null;
      if (pub && !name) return void ($('l-err').textContent = 'Please type a name, or stay anonymous.');
      $('l-err').textContent = '';
      let s = null; try { s = await session() } catch {}
      if (!s) { signed = false; return showLikes() }
      await busy($('l-go'), 'One moment…', async () => { try { await like(name) } catch (x) { $('l-err').textContent = message(x) } });
    };
    $('l-un').onclick = e => busy(e.target, 'One moment…', async () => { try { likes = await rpc('unlike_site'); showLikes() } catch (x) { $('l-err').textContent = message(x) } });
    $('l-out').onclick = async () => { try { await signOut(); await account(); await refresh(); $('l-err').textContent = 'You are signed out.' } catch (x) { $('l-err').textContent = message(x) } };

    $('rf').onsubmit = async e => {
      e.preventDefault(); const why = new FormData(e.target).get('why');
      if (!why) return void ($('r-msg').textContent = 'Please choose a reason.');
      await busy($('r-go'), 'Sending…', async () => {
        try { await rpc('report_level', { p_code: $('report').dataset.code, p_reason: why, p_device: device() }); $('r-body').hidden = true; $('r-msg').textContent = 'Thank you. The report has been sent. You can press Skip to leave this picture.' }
        catch (x) { $('r-msg').textContent = message(x) }
      });
    };

    /* 照片的讚與鈴鐺 */
    authBox($('ps-auth'), async () => { await account(); $('psign').close(); refresh().catch(() => {}); const w = want; want = null; w?.() });
    $('psign').addEventListener('close', () => setTimeout(() => { want = null }));
    document.querySelectorAll('.bell').forEach(b => { b.setAttribute('aria-expanded', false); b.setAttribute('aria-controls', 'menu'); b.onclick = () => toggle(b) });
    const item = (id, f) => { $(id).onclick = () => { const b = at; toggle(null); f(b) } };
    item('mn-n', b => { b.focus({ preventScroll: true }); openRename() }); $('rn-f').onsubmit = e => { e.preventDefault(); rename() };
    twice($('pf-out'), 'Tap again to sign out', async () => { try { await signOut() } catch {} $('ren').close(); await account(); refresh().catch(() => {}) });
    item('mn-m', () => hooks.letter()); item('mn-w', b => hooks.review(b)); item('mn-r', b => hooks.ranks(b)); item('mn-l', b => { b.focus({ preventScroll: true }); openNews(false) }); item('mn-c', b => { b.focus({ preventScroll: true }); openNews(true) });
    document.addEventListener('click', e => { if (at && !$('menu').contains(e.target) && !at.contains(e.target)) toggle(null) });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && at) { const b = at; toggle(null); b.focus() } });
    { const c = code8(new URLSearchParams(location.search).get('i')); if (c.length === 8) store.set(INV, c) }
    plReady(rpc('gift')).then(ok => { gOn = ok; invitedNote(); if (now) social(now, title); gifts().catch(() => {}) });
    item('mn-s', b => { b.focus({ preventScroll: true }); hooks.story() });
    item('mn-p', b => { b.focus({ preventScroll: true }); Push.open() });
    item('mn-a', b => { b.focus({ preventScroll: true }); PWA.open() });
    item('mn-i', b => { b.focus({ preventScroll: true }); invite() });
    authBox($('gi-auth'), async () => { await account(); refresh().catch(() => {}); try { await gifts() } catch {} if ($('gift').open) showGift(false) });
    $('gi-ok').onclick = () => $('gift').close();
    $('gift').addEventListener('keydown', e => { if (stay && e.key === 'Escape') e.preventDefault() });
    $('gift').addEventListener('cancel', e => { if (stay) e.preventDefault() });
    $('gift').addEventListener('close', () => { if (stay) $('gift').showModal() });   // 手機的返回鍵會強制關閉，再打開
    $('gi-c').onclick = async () => { const m = $('gi-m'); let ok = true; try { await navigator.clipboard.writeText(m.value) } catch { m.focus(); m.select(); try { ok = document.execCommand('copy') } catch { ok = false } } $('gi-say').textContent = ok ? 'Copied. Now paste it in LINE or any other app.' : 'Please select the message and copy it.' };
    $('gi-s').hidden = !navigator.share; $('gi-s').onclick = () => navigator.share({ text: $('gi-m').value }).catch(() => {});
    plReady(rpc('my_likes')).then(ok => { plOn = ok; bell().catch(() => {}); if (now) social(now, title) });
    authBox($('cm-auth'), async () => { await account(); $('cf').hidden = false; $('cm-sign').hidden = true; refresh().catch(() => {}); $('c-in').focus(); try { showComments(await rpc('picture_comments', { p_code: $('cms').dataset.code })) } catch {} });
    const post = async (e, st) => {
      e?.preventDefault(); const t = st || $('c-in').value.trim(), err = x => { $('c-err').textContent = x }; if (!t) { err(TEXT.NO_COMMENT); return $('c-in').focus() } err('');
      await busy($('c-go'), 'Posting…', async () => { try { const poor = hooks.fee?.short(t); if (poor) return err(poor); const a = await rpc('add_comment', { p_code: $('cms').dataset.code, p_name: userOf(await session()), p_body: t }); hooks.fee?.paid(t); showComments(a); if (t === $('c-in').value.trim()) $('c-in').value = ''; $('cm-l').lastElementChild.scrollIntoView({ block: 'nearest' }) } catch (x) { err(message(x)) } });
    };
    postC = post; $('cf').onsubmit = e => post(e);
    const look = () => { if (plOn && !document.hidden && !$('bells').open) bell().catch(() => {}) };
    setInterval(look, 60000); document.addEventListener('visibilitychange', look);

    refresh().catch(() => {});
  }
  const report = code => { $('report').dataset.code = code; $('rf').reset(); $('r-body').hidden = false; $('r-msg').textContent = ''; open('report') };
  return { news: t => openNews(t), letter: () => hooks.letter(), help: () => hooks.help?.(), bell: () => bell().catch(() => {}), client: auth, on, invite, gifts: () => gifts().catch(() => {}), init, begin, rpc, session, authBox, seatField, WHY, social, account, leave, name: () => store.get(AUTH) ? store.get(USER) || '' : '', user: async () => userOf(await session()), signedIn: async () => { await account(); refresh().catch(() => {}) }, signOut, getLevel, thumb, report, message, twice, el, mine: () => (store.get(MINE) || []).map(m => m.code), made: () => store.get(MINE) || [], pool: () => rpc('public_levels'), lucky: () => rpc('lucky'), draw: f => rpc('draw_rare', { p_free: f }).catch(() => rpc('draw_rare')), claim: k => rpc('claim_rare', { p_animal: k }), maker: (n, pub = false) => rpc('maker_levels', { p_name: n, p_public: pub }), makers: async () => (await rpc('public_makers')).filter(m => m.name.toLowerCase() !== (store.get(USER) || '').toLowerCase()), live: codes => rpc('live_levels', { p_codes: codes }) };
})();
