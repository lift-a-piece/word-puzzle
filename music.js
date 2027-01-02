// 背景音樂：預設開啟、小聲，第一次點畫面才開始（手機不允許自動播放）。答題和唸單字時自動變小聲。
// 和音效分開開關，記在這台裝置。要加新的音樂：把檔案放進 music/，在 FILE 加一行，再讓 tense() 之類的條件選它。
const Music = (() => {
  const KEY = 'word-puzzle-music', FILE = { main: 'music/main.mp3' }, FULL = .3, LOW = .13, TALK = .04;
  let on = true, h = {}, au = null, ac = null, g = null, now = '', level = 0, timer = 0, woke = false;
  try { on = localStorage.getItem(KEY) !== '0' } catch {}
  const pick = () => { const k = h.track?.(); return FILE[k] ? k : 'main' };
  const aim = () => 'speechSynthesis' in self && speechSynthesis.speaking ? TALK : h.quiz?.() ? LOW : FULL;
  // iPhone 不能直接改 <audio> 的音量，所以音量交給 Web Audio
  function set(v, s = .5) { if (v === level) return; level = v; if (g) { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, s / 3) } else if (au) au.volume = v }
  function build() {
    au = new Audio(); au.loop = true; au.preload = 'auto';
    try { ac = new (self.AudioContext || self.webkitAudioContext)(); g = ac.createGain(); g.gain.value = 0; ac.createMediaElementSource(au).connect(g).connect(ac.destination) } catch { ac = g = null; au.volume = 0 }
  }
  function play() {
    if (!on || document.hidden || !woke) return;
    // 手機開靜音時跟著安靜，也不會打斷正在聽的音樂
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}
    if (!au) build(); const k = pick(); if (k !== now) { now = k; au.src = FILE[k] }
    if (ac && ac.state !== 'running') ac.resume().catch(() => {});
    if (au.paused) au.play().catch(() => {});
    set(aim(), 1.5); clearInterval(timer); timer = setInterval(tick, 300);
  }
  function tick() { if (!au || au.paused) return; const k = pick(); if (k !== now) { if (level) return set(0, .6); now = k; au.src = FILE[k]; au.play().catch(() => {}) } set(aim()) }
  function stop() { clearInterval(timer); level = 0; if (g) { g.gain.cancelScheduledValues(ac.currentTime); g.gain.value = 0 } au?.pause(); ac?.suspend?.().catch(() => {}) }
  // 恐怖音效共用同一個聲音裝置；音樂關著、還沒點過畫面就沒有
  const audio = () => on && !document.hidden && ac && ac.state === 'running' ? ac : null;
  function draw() { document.querySelectorAll('.mus').forEach(b => { b.setAttribute('aria-pressed', on); b.title = 'Music: ' + (on ? 'on' : 'off') }) }
  function init(hooks) {
    h = hooks; draw();
    document.querySelectorAll('.mus').forEach(b => { b.onclick = () => { on = !on; woke = true; try { localStorage.setItem(KEY, on ? '1' : '0') } catch {} draw(); on ? play() : stop() } });
    for (const e of ['pointerup', 'keydown']) addEventListener(e, x => { if (x.target.closest?.('.mus')) return; woke = true; if (!au || au.paused || ac && ac.state !== 'running') play() }, true);
    document.addEventListener('visibilitychange', () => document.hidden ? stop() : play()); addEventListener('pagehide', stop);
  }
  return { audio, init, state: () => ({ on, playing: !!au && !au.paused, level, now }) };
})();
