// 背景音樂：預設開啟、小聲，第一次點畫面才開始（手機不允許自動播放）。答題和唸單字時自動變小聲。
// 三首：calm（首頁、Letters、Words）、rush（緊張的時候，h.tense()）、story（開場故事，h.story()）。換回 calm 時從剛才停的地方接著播。
// 整個遊戲只用一個普通的 <audio>，不經過 Web Audio：iPhone 的 Web Audio 常常顯示正在播放卻沒有聲音。
// iPhone 不能改音量，所以檔案本身就已經調成小聲（原本的 0.3 倍）；其他裝置再用 volume 調更小聲。
const Music = (() => {
  const KEY = 'word-puzzle-music', FULL = .3, LOW = .13, TALK = .04, UNDER = .1;
  let on = true, h = {}, au = null, ac = null, now = 'calm', level = 0, goal = 0, timer = 0, woke = false, was = 0, still = 0;
  const pos = {};
  try { on = localStorage.getItem(KEY) !== '0' } catch {}
  const aim = () => h.talk?.() ? now === 'story' ? UNDER : TALK : 'speechSynthesis' in self && speechSynthesis.speaking ? TALK : h.quiz?.() ? LOW : FULL;
  const want = () => h.story?.() ? 'story' : h.tense?.() ? 'rush' : 'calm';
  const go = () => au.play().catch(() => {});
  function put(k) {
    if (au.src) pos[now] = au.currentTime; now = k; still = 0; au.src = `music/${k}.mp3`; const t = k === 'calm' ? pos.calm || 0 : 0;
    if (t) { const a = au; a.addEventListener('loadedmetadata', () => { if (now === k) a.currentTime = t }, { once: true }) }
    level = 0; try { au.volume = 0 } catch {}
  }
  function play() {
    if (!on || document.hidden || !woke) return;
    // 手機開靜音時跟著安靜，也不會打斷正在聽的音樂
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}
    if (!au) { au = new Audio(); au.loop = true; au.preload = 'auto'; put(want()) }
    if (au.paused) go(); clearInterval(timer); timer = setInterval(tick, 100);
  }
  function tick() {
    if (!au || !on || document.hidden) return;
    const k = want(); if (k !== now) { if (level > .02 && !au.paused) { level = Math.max(0, level - .06); au.volume = level / FULL; return } const p = au.paused; put(k); if (!p) go(); return }
    still = !au.paused && au.currentTime === was ? still + 1 : 0; was = au.currentTime;
    const v = goal = aim(); if (level !== v) { level = Math.abs(v - level) < .012 ? v : level + (v - level) * .22; au.volume = Math.min(1, level / FULL) }
  }
  // 每次點畫面都檢查：沒在播就播；卡住 3 秒沒前進就重新打開同一首
  function wake() {
    woke = true; if (!on) return;
    try { ac ??= new (self.AudioContext || self.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => {}) } catch {}      // 只給恐怖音效用
    if (au && still > 30) { const k = now; put(k); go() }
    if (!au || au.paused) play();
  }
  function stop() { clearInterval(timer); goal = 0; au?.pause(); ac?.suspend?.().catch(() => {}) }
  // 恐怖音效的聲音裝置；音樂關著、還沒點過畫面就沒有
  const audio = () => on && !document.hidden && ac && ac.state === 'running' ? ac : null;
  function draw() { document.querySelectorAll('.mus').forEach(b => { b.setAttribute('aria-pressed', on); b.title = 'Music: ' + (on ? 'on' : 'off') }) }
  function init(hooks) {
    h = hooks; draw();
    document.querySelectorAll('.mus').forEach(b => { b.onclick = () => { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0') } catch {} draw(); on ? wake() : stop() } });
    // iPhone 只承認 click 和 touchend 可以開始播放，不承認 pointerup
    for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, x => { if (!x.target.closest?.('.mus')) wake() }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => document.hidden ? stop() : play()); addEventListener('pagehide', stop); addEventListener('pageshow', () => play());
  }
  // live = 真的有在前進；playing／level 指 calm 那一首，tl = 目前這首要調到的音量
  return { audio, init, state: () => { const c = now === 'calm', a = !!au && !au.paused; return { on, live: a && au.currentTime > 0 && still < 5, time: au?.currentTime || 0, playing: a && c, level: c ? goal : 0, tense: now === 'rush', track: { calm: 'main', rush: 'tense', story: 'dream' }[now], tl: goal } } };
})();
