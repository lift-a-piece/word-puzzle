// 自訂關卡與按讚：和雲端溝通、圖片處理、三個對話框。遊戲本身在 index.html。
const Community = (() => {
  const on = !!(COMMUNITY.url && COMMUNITY.key);
  const $ = i => document.getElementById(i);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} },
  };
  const AUTH = 'word-puzzle-auth', MINE = 'vocab-puzzle-1-mine', PENDING = 'word-puzzle-like';
  const TEXT = {
    NO_AUTHOR: 'Please type a name in “Made by”.',
    NO_TITLE: 'Please give your picture a name.',
    BAD_IMAGE: 'This picture cannot be used. Please try another one.',
    DAILY_LIMIT: 'You have made 5 puzzles today. Please try again tomorrow.',
    SITE_LIMIT: 'Too many puzzles were made today. Please try again tomorrow.',
    SIGN_IN: 'Please sign in with Google first.',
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
    return client ??= supabase.createClient(COMMUNITY.url, COMMUNITY.key, { auth: { flowType: 'pkce', storageKey: AUTH } });
  }
  const back = () => /[?&](code|error)=/.test(location.search);
  async function session() {
    if (!client && !store.get(AUTH) && !back()) return null;
    return (await (await auth()).auth.getSession()).data.session;
  }
  async function rpc(name, args = {}) {
    let s = null;
    try { s = await session() } catch {}
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(`${COMMUNITY.url}/rest/v1/rpc/${name}`, {
        method: 'POST', signal: stop.signal, body: JSON.stringify(args),
        headers: { 'Content-Type': 'application/json', apikey: COMMUNITY.key, ...(s ? { Authorization: `Bearer ${s.access_token}` } : {}) },
      });
      const text = await r.text(), body = text ? JSON.parse(text) : null;
      if (!r.ok) throw new Error(body?.message || 'SERVER');
      return body;
    } finally { clearTimeout(t) }
  }
  const signIn = async () => {
    const { error } = await (await auth()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
    if (error) throw error;
  };
  const signOut = async () => { await (await auth()).auth.signOut({ scope: 'local' }) };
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
  let hooks = {}, ready = null, likes = null;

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
  // 登入失敗時說明原因，方便找出是哪個設定有問題
  let why = '';
  const notDone = () => /exchange external code/i.test(why) ? 'Google sign-in is not set up correctly yet. Please tell the site owner: the Google client secret needs checking.'
    : /access_denied/i.test(why) ? 'Google sign-in was cancelled. Please try again.'
    : 'Google sign-in did not finish. Please try again.' + (why ? ` (Reason: ${why.slice(0, 160)})` : '');
  // 跳到 Google 登入；todo 記下回來後要接著做的事
  async function toGoogle(b, err, todo) {
    err.textContent = '';
    await busy(b, 'One moment…', async () => {
      try { sessionStorage.setItem(PENDING, JSON.stringify({ ...todo, ...hooks.where() })); await signIn() }
      catch (x) { err.textContent = message(x) }
    });
  }
  async function account() {                  // 名字畫面下方顯示目前登入的帳號
    let s = null; try { s = await session() } catch {}
    $('n-acc').hidden = !s; $('n-mail').textContent = s?.user?.email || 'your Google account'; return s;
  }
  // 按 Start：沒登入先問要不要登入
  async function begin() {
    if (!on) return hooks.start();
    const s = await account(); $('s-err').textContent = ''; s ? hooks.start() : hooks.go('sign');
  }
  async function makeForm() {
    let s = null; try { s = await session() } catch {}
    ready = null; $('mf').reset(); $('m-pre').hidden = true; $('m-err').textContent = $('m-dmsg').textContent = '';
    $('mf').hidden = !s; $('m-sign').hidden = !!s; $('ms-err').textContent = ''; $('m-done').hidden = true; $('m-by').value = hooks.name(); mine(); open('make');
  }
  const copy = async (b, text, src) => {
    try { await navigator.clipboard.writeText(text) }
    catch { const r = document.createRange(); r.selectNodeContents(src); getSelection().removeAllRanges(); getSelection().addRange(r); try { document.execCommand('copy') } catch {} }
    const t = 'Copy'; b.textContent = 'Copied'; setTimeout(() => b.textContent = t, 1800);
  };

  function showLikes() {
    const n = likes?.count;
    document.querySelectorAll('.like').forEach(b => { b.querySelector('span').textContent = n == null ? 'Like' : n === 1 ? '1 like' : `${n} likes`; b.classList.toggle('mine', !!likes?.mine) });
    if (!likes) { $('l-h').textContent = 'Likes'; return }
    $('l-h').textContent = n === 0 ? 'Be the first to like Word Puzzle' : n === 1 ? '1 person likes Word Puzzle' : `${n} people like Word Puzzle`;
    $('l-names').replaceChildren(...likes.names.map(x => el('li', { textContent: x })));
    const more = n - likes.names.length; $('l-anon').textContent = more ? `${likes.names.length ? 'and ' : ''}${more} anonymous` : '';
    $('lf').hidden = likes.mine; $('l-mine').hidden = !likes.mine;
  }
  const refresh = async () => { likes = await rpc('likes_summary'); showLikes() };
  async function like(name) { likes = await rpc('like_site', { p_name: name }); showLikes() }

  function init(h) {
    hooks = h;
    if (!on) return;
    document.querySelectorAll('.com').forEach(e => e.hidden = false);
    document.querySelectorAll('dialog').forEach(d => {
      d.querySelector('.x').onclick = () => d.close();
      d.addEventListener('click', e => { if (e.target === d) d.close() });
    });

    // LINE、IG、Facebook 等 App 內建的瀏覽器，Google 會擋登入
    const inApp = /\bLine\/|Instagram|FBAN|FBAV|FB_IAB|Threads|MicroMessenger|; wv\)/i.test(navigator.userAgent);
    if (inApp) document.querySelectorAll('.tip').forEach(t => {
      const b = t.querySelector('button'), p = t.querySelector('p'); t.classList.add('app'); b.hidden = false;
      p.textContent = 'You opened this page inside another app, so Google sign-in may be blocked. Copy the link and open it in Chrome or Safari.';
      b.onclick = async () => {
        const url = location.origin + location.pathname;
        try { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy the link', 1800) }
        catch { p.textContent = `Copy this link and open it in Chrome or Safari: ${url}` }
      };
    });
    $('s-go').onclick = e => toGoogle(e.target, $('s-err'), { do: 'start' });
    $('s-skip').onclick = () => hooks.start();
    $('ms-go').onclick = e => toGoogle(e.target, $('ms-err'), { do: 'make' });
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
      const by = $('m-by').value.trim(), pub = $('m-pub').checked;
      if (pub && !by) return err(TEXT.NO_AUTHOR);
      if (!$('m-ok').checked) return err('Please confirm that everyone in the picture agrees.');
      err('');
      await busy($('m-go'), 'Making your puzzle…', async () => {
        try {
          const l = await rpc('create_level', { p_title: title, p_image: ready.data, p_author: by, p_public: pub });
          store.set(MINE, [{ code: l.code, del: l.delete_code, title: l.title, exp: l.expires_at }, ...(store.get(MINE) || [])]);
          $('m-url').textContent = location.host + location.pathname.replace(/\/$/, ''); $('m-name').textContent = l.title; $('m-code').textContent = l.code; $('m-del').textContent = l.delete_code;
          $('m-exp').textContent = new Date(l.expires_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
          $('m-all').hidden = !pub; $('mf').hidden = true; $('m-done').hidden = false; mine(); $('make').scrollTop = 0; $('m-play').focus();
        } catch (x) { if (x.message === 'SIGN_IN') { $('mf').hidden = true; $('m-sign').hidden = false; $('ms-err').textContent = message(x) } else err(message(x)) }
      });
    };
    $('m-pcopy').onclick = e => copy(e.target, $('m-prompt').textContent, $('m-prompt'));
    $('m-copy').onclick = e => copy(e.target, $('m-code').textContent, $('m-code'));
    $('m-play').onclick = () => { $('make').close(); hooks.play($('m-code').textContent) };
    $('m-more').onclick = makeForm;
    $('df').onsubmit = async e => {
      e.preventDefault(); if (!$('d-code').value.trim() || !$('d-del').value.trim()) return void ($('m-dmsg').textContent = 'Please type both codes.');
      $('m-dmsg').textContent = await busy($('d-go'), 'Deleting…', () => remove($('d-code').value, $('d-del').value));
    };

    document.querySelectorAll('.like').forEach(b => b.onclick = async () => {
      $('l-name').value ||= hooks.name(); $('l-err').textContent = ''; showLikes(); open('likes');
      try { await refresh() } catch (x) { $('l-err').textContent = message(x) }
    });
    $('lf').onsubmit = async e => {
      e.preventDefault(); const pub = $('l-pub').checked, name = pub ? $('l-name').value.trim() : null;
      if (pub && !name) return void ($('l-err').textContent = 'Please type a name, or stay anonymous.');
      $('l-err').textContent = '';
      let s = null; try { s = await session() } catch {}
      if (!s) return toGoogle($('l-go'), $('l-err'), { do: 'like', name });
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

    (async () => {                            // 從 Google 回來後，接著完成剛才的事
      const came = back(); let todo = null;
      try { todo = JSON.parse(sessionStorage.getItem(PENDING)); sessionStorage.removeItem(PENDING) } catch {}
      if (!came) return refresh();
      const q = new URLSearchParams(location.search); why = [q.get('error'), q.get('error_description')].filter(Boolean).join(': ');
      const s = await account();
      if (!s && !why) try { why = (await (await auth()).auth.initialize()).error?.message || 'no session' } catch (x) { why = x.message || 'the sign-in program did not load' }
      history.replaceState(null, '', location.pathname + location.hash);
      if (todo?.do === 'start') { s ? hooks.start() : hooks.go('sign'); if (!s) $('s-err').textContent = notDone() }
      if (todo?.do === 'make') { await hooks.back(todo); await makeForm(); if (!s) $('ms-err').textContent = notDone() }
      if (todo?.do === 'like') {
        await hooks.back(todo); open('likes');
        try { s ? await like(todo.name) : await refresh(); if (!s) $('l-err').textContent = notDone() } catch (x) { $('l-err').textContent = message(x) }
      } else await refresh();
    })().catch(() => {});
  }
  const report = code => { $('report').dataset.code = code; $('rf').reset(); $('r-body').hidden = false; $('r-msg').textContent = ''; open('report') };
  return { on, init, begin, rpc, session, signIn, signOut, getLevel, thumb, report, message, twice, el, mine: () => (store.get(MINE) || []).map(m => m.code), pool: () => rpc('public_levels'), live: codes => rpc('live_levels', { p_codes: codes }) };
})();
