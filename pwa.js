// 安裝成 App：離線快取、安裝邀請、iPhone 圖文說明，以及把學習進度帶進 iPhone 主畫面的 App。
const PWA = (() => {
  const { rpc, el } = Community, $ = i => document.getElementById(i), K = 'word-puzzle-app', KEY = 'vocab-puzzle-1';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, st = get(K) || {}, put = o => { Object.assign(st, o); try { localStorage.setItem(K, JSON.stringify(st)) } catch {} };
  const V = new URL(document.currentScript.src).searchParams.get('v'), ua = navigator.userAgent;
  const app = matchMedia('(display-mode:standalone)').matches || matchMedia('(display-mode:minimal-ui)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, inApp = /\bLine\/|Instagram|FBAN|FBAV|MicroMessenger|Threads|Barcelona/i.test(ua), android = /Android/.test(ua);
  const mac = !ios && /Macintosh/.test(ua) && /Version\/(1[7-9]|[2-9]\d)[\d.]* Safari/.test(ua), safari = ios && !/CriOS|FxiOS|EdgiOS|OPT\/|GSA\//.test(ua), chrome = /Chrome\//.test(ua) && !android && !ios;
  const LATER = 7 * 864e5; let h = {}, timer = 0;
  if (app) put({ done: 1 });
  if (self.isSecureContext && 'serviceWorker' in navigator && Community.on) addEventListener('load', () => navigator.serviceWorker.register('sw.js?v=' + V, { updateViaCache: 'none' }).catch(() => {}));
  addEventListener('appinstalled', () => { put({ done: 1 }); self.bip = null; if ($('pwa').open) $('pwa').close() });
  const kind = () => self.bip ? 'native' : ios ? (inApp ? 'leave' : safari ? 'ios' : 'iosx') : inApp && android ? 'leave' : mac ? 'mac' : android ? 'android' : chrome ? 'chrome' : '';
  const due = () => !app && !st.done && !st.never && !(st.later > Date.now()) && !!kind();

  /* 拼完一張時呼叫。total = 這位玩家累計完成的張數；等特效和其他視窗結束才跳出來 */
  function finished(total) {
    put({ n: Math.max((st.n || 0) + 1, total || 0) }); if (st.n < 2 || !due()) return; clearInterval(timer); const end = Date.now() + 25000, from = Date.now() + 5500; let calm = 0;
    timer = setInterval(() => { if (Date.now() > end || !h.won()) return clearInterval(timer); if (Date.now() < from || !h.quiet()) return void (calm = 0); if (++calm < 3) return; clearInterval(timer); if (due()) show() }, 500);
  }
  const btn = (t, f, c = '') => el('button', { type: 'button', textContent: t, className: c, onclick: f });
  const later = () => { if (!asked && !st.done && !st.never) put({ later: Date.now() + LATER }) };
  let asked = false;                          // 玩家自己按按鈕打開的：關掉後不算「稍後再說」
  function show(own) {
    const d = $('pwa'); asked = own === true; $('pw-h').textContent = 'Play Word Puzzle like an app';
    $('pw-b').replaceChildren(el('p', { textContent: `Add Word Puzzle to your ${ios || android ? 'home screen' : 'computer'} and open it with one tap. It is free, and you do not need an app store.` }),
      el('div', { className: 'col' }, btn('Add to Home Screen', add, 'main'), btn('Maybe Later', () => d.close()), ...(asked ? [] : [btn('Don’t Show Again', () => { put({ never: 1 }); d.close() })])));
    d.onclose = later; if (!d.open) d.showModal(); d.scrollTop = 0;
  }
  const open = () => show(true);              // 首頁、鈴鐺選單和頁尾的「Get the app」
  async function add() {
    if (self.bip) { const e = self.bip; self.bip = null; $('pwa').close(); e.prompt(); const c = (await e.userChoice).outcome; if (c === 'accepted') put({ done: 1 }); else later(); return }
    const k = kind() || 'other'; if (k === 'android' && await had()) return found(); self.bip ? add() : guide(k);
  }
  const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, SHARE = I('<path d="M12 15V3.500M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>'), PLUS = I('<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'), DOTS = I('<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.600"/>'), OK = I('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), GLOBE = I('<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>'), IN = I('<path d="M12 4v10M8 10.500l4 4 4-4M5 19h14"/>'), FILE = I('<path d="M4 7h16M4 12h10M4 17h7"/>');
  const STEP = {
    ios: [[SHARE, 'Tap the Share button in Safari. It is at the bottom of the screen, or at the top on an iPad. If you cannot see it, tap the ••• button first.'], [PLUS, 'Scroll down and tap “Add to Home Screen”. In Chinese it is 「加入主畫面」.'], [OK, 'Tap “Add”. Then open Word Puzzle from your home screen.']],
    iosx: [[GLOBE, 'Open this page in Safari. That is the most reliable way on an iPhone.'], [SHARE, 'Tap the Share button in Safari.'], [PLUS, 'Tap “Add to Home Screen” 「加入主畫面」, then “Add”.']],
    leave: [[DOTS, 'You are inside another app. Open its menu and choose to open this page in your browser.'], [ios ? SHARE : DOTS, ios ? 'In Safari, tap the Share button.' : 'In Chrome, open the ⋮ menu.'], [PLUS, `Tap “Add to Home ${ios ? 'S' : 's'}creen” 「加入主畫面」.`]],
    android: [[DOTS, 'Open your browser menu (⋮ or ≡).'], [PLUS, 'Swipe up inside the menu to see the rest of it. Near the bottom, tap “Install and create shortcut”, “Install app” or “Add to Home screen” 「加到主畫面」. The name depends on your browser.'], [OK, 'Tap “Install” or “Add”.']],
    chrome: [[IN, 'Look for the install icon at the right end of the address bar.'], [DOTS, 'If you cannot see it, open the browser menu and look for “Install page as app”.'], [OK, 'Click “Install”.']],
    other: [[GLOBE, 'This browser cannot install the app. Open this page in Chrome, Edge or Safari, or on your phone.'], [DOTS, 'Press “Get the app” again there.'], [OK, 'Follow the steps to add it.']],
    mac: [[FILE, 'Open the File menu in Safari.'], [PLUS, 'Choose “Add to Dock”.'], [OK, 'Click “Add”.']],
  };
  /* Android 的 Chrome 查得到這台手機是不是已經裝過（裝過就不會再給安裝選項） */
  const had = async () => { try { return (await navigator.getInstalledRelatedApps?.())?.length > 0 } catch { return false } };
  function found() {
    const d = $('pwa'); put({ done: 1 }); $('pw-h').textContent = 'Word Puzzle is already on this phone';
    $('pw-b').replaceChildren(el('p', { textContent: 'Look for the Word Puzzle icon on your home screen or in your list of apps. You can also open the browser menu (⋮), swipe up, and tap “Open Word Puzzle”.' }), el('div', { className: 'col' }, btn('OK', () => d.close(), 'main'))); d.scrollTop = 0;
  }
  /* 說明開著的時候瀏覽器才准許安裝：補上一鍵安裝 */
  addEventListener('beforeinstallprompt', () => setTimeout(() => { const c = $('pw-b')?.querySelector('ol ~ .col'); if (self.bip && $('pwa').open && c && !c.querySelector('.now')) { c.querySelector('.main')?.classList.remove('main'); c.prepend(btn('Install now', add, 'main now')) } }));
  async function guide(k) {
    const d = $('pwa'), apart = ios || mac, note = el('p', { className: 'hint' }); $('pw-h').textContent = 'Add it in three steps';
    $('pw-b').replaceChildren(el('ol', {}, ...STEP[k].map(([i, t], n) => { const li = el('li', { innerHTML: i }); li.append(el('span', {}, el('b', { textContent: `${n + 1}. ` }), t)); return li })), note, el('div', { className: 'col' }, btn('I have added it', () => { put({ done: 1 }); d.close() }, 'main'), btn('Maybe Later', () => d.close())));
    d.scrollTop = 0; if (!apart) return; const n = Community.name();
    if (!n) return void (note.textContent = 'The app keeps its own progress. To bring your progress with you, create an account or sign in here first, and then sign in again in the app.');
    note.textContent = 'Getting your progress ready…'; note.textContent = await pack(n) ? `Your progress is ready to move. Open the app within 7 days, sign in as ${n}, and your maps and words will be there.` : 'We could not get your progress ready. Please check your connection and try again before you add the app.';
  }
  /* iPhone 的 App 和 Safari 各自存資料，所以先把進度暫放在自己的帳號裡，在 App 登入後取回 */
  const slot = n => KEY + ':' + n.toLowerCase();
  async function pack(n) { const s = get(slot(n)); if (!s) return true; try { await rpc('app_save', { p_data: JSON.stringify(s) }); return true } catch { return false } }
  async function unpack() {
    const n = Community.name(); if (!app || !n || get(slot(n)) || unpack.on) return; unpack.on = true;
    try { const s = JSON.parse(await rpc('app_take', { p_keep: true })); if (!s || typeof s !== 'object' || !Array.isArray(s.wrong) || !Array.isArray(s.met) || get(slot(n))) return; s.name = n; localStorage.setItem(slot(n), JSON.stringify(s)); localStorage.setItem(KEY + '-last', JSON.stringify(n)); await rpc('app_take').catch(() => {}); location.reload() } catch {} finally { unpack.on = false }
  }
  /* App 放在背景很久後再打開：有新版而且停在首頁，就換成新版 */
  let hid = 0; document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return void (hid = Date.now()); if (!hid || Date.now() - hid < 36e5) return; hid = 0;
    try { const t = await (await fetch('./', { cache: 'no-cache' })).text(), n = t.match(/pwa\.js\?v=(\d+)/)?.[1]; if (n && n !== V && h.cover?.() && !document.querySelector('dialog[open]')) location.reload() } catch {}
  });
  return { init: x => { h = x; for (const b of document.querySelectorAll('.getapp')) { b.hidden = app || !Community.on; if (b.id !== 'mn-a') b.onclick = open } unpack() }, finished, account: unpack, show, open, app: () => app };
})();
