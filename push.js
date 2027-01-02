// 手機通知：玩家自己打開才會有。設定跟著裝置走；信件和留言的內容不會出現在通知裡。
const Push = (() => {
  const { rpc, el } = Community, $ = i => document.getElementById(i), ua = navigator.userAgent, K = 'word-puzzle-push';
  const ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, app = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
  const can = () => self.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in self && 'Notification' in self;
  let pub = null, seq = 0;
  const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), wait = (p, ms) => Promise.race([p, new Promise((_, n) => setTimeout(() => n(Error('SLOW')), ms))]);
  const sub = async () => { const r = await navigator.serviceWorker.getRegistration(); return r?.pushManager?.getSubscription() || null };
  const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return 'Asia/Taipei' } };
  const args = (s, o) => { const k = s.toJSON().keys; return { p_endpoint: s.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_events: o.events, p_news: o.news, p_daily: o.daily, p_hour: o.hour, p_tz: zone() } };
  const clock = h => `${h > 12 ? h - 12 : h}:00 ${h < 12 ? 'a.m.' : 'p.m.'}`, btn = (t, f, c = '') => el('button', { type: 'button', textContent: t, className: c, onclick: f });
  const mine = () => { try { const o = JSON.parse(localStorage.getItem(K)); return o && typeof o === 'object' ? o : null } catch { return null } };   // 這台裝置開著時的設定；'no' = 說過不用
  const note = t => { $('pu-t').textContent = t };

  async function open() {
    const d = $('push'), me = ++seq, box = $('pu-b'); box.replaceChildren(); note('Loading…'); if (!d.open) d.showModal(); d.scrollTop = 0;
    const who = await Community.session().catch(() => null); if (me !== seq) return;
    if (!who) return note('Please sign in first. Then we know which letters and likes are yours.');
    if (!can()) {
      if (ios && !app) { note('On an iPhone or iPad, notifications only work in the app. Add Word Puzzle to your home screen first. You need iOS 16.4 or later.'); return box.append(btn('Show me how', () => { d.close(); PWA.open() }, 'main')) }
      return note('This browser cannot show notifications. Please open Word Puzzle in Chrome, Edge or Safari.');
    }
    if (Notification.permission === 'denied') return note('Notifications are blocked on this device. To turn them on, open the settings for this site or app, and allow notifications.');
    let s = null, o = null; try { s = await sub(); if (s) o = await rpc('push_mine', { p_endpoint: s.endpoint }) } catch { if (me === seq) note('We could not load your settings. Please try again.'); return }
    if (me === seq) form(o);
  }
  function form(o) {
    const on = !!o; o ||= { events: true, news: true, daily: false, hour: 20 }; note(on ? 'Notifications are on for this device.' : 'Get a message on this device, even when the game is closed.');
    const tick = (k, t, h) => { const i = el('input', { type: 'checkbox', checked: o[k] }); i.onchange = () => { o[k] = i.checked; if (k === 'daily') pick.hidden = !i.checked }; return el('label', { className: 'pu-o' }, i, el('span', {}, el('b', { textContent: t }), el('small', { textContent: h }))) };
    const time = el('select', { id: 'pu-h' }, ...Array.from({ length: 17 }, (_, i) => el('option', { value: i + 6, textContent: clock(i + 6), selected: i + 6 === o.hour }))); time.onchange = () => { o.hour = +time.value };
    const pick = el('label', { className: 'pu-h', hidden: !o.daily }, 'Remind me at ', time), err = el('p', { className: 'err' }); err.setAttribute('role', 'alert');
    const save = btn(on ? 'Save' : 'Turn on notifications', async () => {
      if (!o.events && !o.news && !o.daily) { err.textContent = 'Please choose at least one.'; return } err.textContent = ''; const t = save.textContent; save.disabled = true; save.textContent = 'Saving…';
      try { await turnOn(o); form(o); note('All set! Notifications are on for this device.') }
      catch (e) { save.disabled = false; save.textContent = t; err.textContent = e.message === 'NO' ? 'You did not allow notifications, so nothing was turned on.' : 'We could not turn on notifications. Please try again.' }
    }, 'main');
    $('pu-b').replaceChildren(tick('events', 'Letters, likes and comments', 'We show who it is from, never what it says.'), tick('news', 'News from the game', 'For example, when a new map opens.'), tick('daily', 'Daily word reminder', 'Only on days when you have not learned a new word yet.'), pick, err,
      el('div', { className: 'col' }, save, ...(on ? [btn('Turn off on this device', async e => { e.target.disabled = true; try { await drop(true); form(null); note('Notifications are off for this device.') } catch { e.target.disabled = false; err.textContent = 'We could not turn them off. Please try again.' } })] : [])));
  }
  // 一定要在玩家按下按鈕時才問系統權限
  async function turnOn(o) {
    if (await Notification.requestPermission() !== 'granted') throw Error('NO');
    const r = await wait(navigator.serviceWorker.ready, 10000); let s = await r.pushManager.getSubscription();
    const same = s && (() => { const k = s.options?.applicationServerKey; return !k || btoa(String.fromCharCode(...new Uint8Array(k))) === btoa(String.fromCharCode(...raw(pub))) })();
    if (s && !same) { await s.unsubscribe(); s = null }
    s ||= await wait(r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw(pub) }), 20000);
    await rpc('push_save', args(s, o)); try { localStorage.setItem(K, JSON.stringify(o)) } catch {}
  }
  // 登出或關掉：這台裝置不再收到上一個人的通知
  async function drop(must) {
    try { if (!must && !mine()) return; const s = can() && await sub(); if (s) { await rpc('push_drop', { p_endpoint: s.endpoint }).catch(e => { if (must) throw e }); await s.unsubscribe() } localStorage.removeItem(K) } catch (e) { if (must) throw e }
  }
  // 鈴鐺裡有新消息、還沒開通知時，順便提一次
  function offer(box) { if (!pub || localStorage.getItem(K) || can() && Notification.permission !== 'default' || !can() && !(ios && !app)) return; const p = el('div', { className: 'pu-i' }, el('span', { textContent: 'Want to know right away next time?' }), btn('Turn on notifications', () => { $('bells').close(); open() }), btn('No, thanks', () => { try { localStorage.setItem(K, 'no') } catch {} p.remove() })); box.prepend(p) }
  // 點了通知：信件打開信箱，讚和留言打開鈴鐺
  function jump(k) { if (k === 'letter') Community.letter(); else if (k === 'help') Community.help(); else if (k === 'like' || k === 'comment') Community.news(k === 'comment') }
  async function init() {
    if (!Community.on) return;
    const m = location.hash.match(/^#n-(\w+)$/); if (m) { try { history.replaceState(null, '', location.pathname + location.search) } catch {} }
    navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.push) jump(e.data.push) });
    try { pub = await rpc('push_key') } catch {}
    if (pub) $('mn-p').hidden = false;
    const s = m || pub && mine() ? await Community.session().catch(() => null) : null; if (!s) return;
    if (m) jump(m[1]);
    try { if (pub && mine() && can() && Notification.permission === 'granted' && !await sub()) await turnOn(mine()) } catch {}   // 瀏覽器自己清掉時補回來
  }
  return { init, open, offer, drop, ready: () => !!pub };
})();
