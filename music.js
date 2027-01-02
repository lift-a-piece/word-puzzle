// 背景音樂：預設開啟、小聲，第一次點畫面才開始（手機不允許自動播放）。答題和唸單字時自動變小聲。
// 和音效分開開關，記在這台裝置。緊張的時候（h.tense()）換成 music/tense.mp3，開場故事（h.story()）換成夢幻的 music/dream.mp3，結束後主音樂從剛才停的地方接著播。
const Music = (() => {
  const KEY = 'word-puzzle-music', EDGE = .1, LOOP = { tense: 39.9988, dream: 48 }, FULL = .3, LOW = .13, TALK = .04, UNDER = .1;
  let on = true, h = {}, au = null, ac = null, g = null, level = 0, timer = 0, woke = false;
  const buf = {}, loading = {}; let now = '', src = null, tg = null, tl = 0, pause = 0, at = 0, stuck = 0;      // 緊張音樂：整段解碼後循環，接頭才不會斷
  try { on = localStorage.getItem(KEY) !== '0' } catch {}
  const aim = () => h.talk?.() ? now === 'dream' ? UNDER : TALK : 'speechSynthesis' in self && speechSynthesis.speaking ? TALK : h.quiz?.() ? LOW : FULL;
  const fade = (p, v, s) => { const t = ac.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, s / 3) };
  // iPhone 不能直接改 <audio> 的音量，所以音量交給 Web Audio
  function set(v, s = .5) { if (v === level) return; level = v; if (g) { fade(g.gain, v, s) } else if (au) au.volume = v }
  function build() {
    au = new Audio(); au.loop = true; au.preload = 'auto';
    try { ac = new (self.AudioContext || self.webkitAudioContext)(); g = ac.createGain(); g.gain.value = 0; ac.createMediaElementSource(au).connect(g).connect(ac.destination) } catch { ac = g = null; au.volume = 0 }
  }
  function play() {
    if (!on || document.hidden || !woke) return;
    // 手機開靜音時跟著安靜，也不會打斷正在聽的音樂
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}
    if (!au) { build(); au.src = 'music/main.mp3' }
    if (ac) ac.resume().catch(() => {});      // 剛停下來時狀態還沒更新，所以一律再叫醒一次
    if (au.paused && !src) au.play().catch(() => {});
    set(src ? 0 : aim(), 1.5); clearInterval(timer); timer = setInterval(tick, 300);
  }
  const load = k => loading[k] ??= fetch(`music/${k}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).then(b => ac.decodeAudioData(b)).then(b => { buf[k] = b }).catch(() => { setTimeout(() => { loading[k] = null }, 2e4) });
  function rush(k) {
    if (src) ease(); now = k; src = ac.createBufferSource(); src.buffer = buf[k]; src.loop = true; src.loopStart = EDGE; src.loopEnd = EDGE + LOOP[k]; tg = ac.createGain(); tg.gain.value = 0; src.connect(tg).connect(ac.destination); src.start(0, EDGE);
    tl = aim(); fade(tg.gain, tl, k === 'dream' ? 1.5 : .5); set(0, .7); clearTimeout(pause); pause = setTimeout(() => { if (src) au.pause() }, 1200);
  }
  function ease(fast) { now = ''; if (!src) return; const s = src, x = tg; src = tg = null; clearTimeout(pause); try { if (fast) { s.stop(); x.disconnect() } else { fade(x.gain, 0, 1.2); s.stop(ac.currentTime + 3) } } catch {} }
  // iPhone 有時說「正在播放」，其實時間沒有前進。連續約 1 秒沒動就算卡住，下次點畫面時整個重新打開
  function pulse() { if (!ac) return; stuck = ac.currentTime === at ? stuck + 1 : 0; at = ac.currentTime }
  function wake() {
    woke = true; if (stuck > 2 && ac) { const o = ac; stop(); au = ac = g = null; stuck = 0; now = ''; o.close?.().catch(() => {}); return play() }
    if (!au || au.paused && !src || ac && ac.state !== 'running') play();
  }
  function tick() {
    pulse();
    if (!au || !on || document.hidden) return; const k = ac && ac.state === 'running' ? h.story?.() ? 'dream' : h.tense?.() ? 'tense' : '' : ''; if (k && !buf[k]) load(k);
    if (k && buf[k]) { if (!src || now !== k) return rush(k); const v = aim(); if (v !== tl) fade(tg.gain, tl = v, .5); return }
    if (src) { ease(); au.play().catch(() => {}); return set(aim(), 2) } if (!au.paused) set(aim());
  }
  function stop() { clearInterval(timer); ease(true); level = 0; if (g) { g.gain.cancelScheduledValues(ac.currentTime); g.gain.value = 0 } au?.pause(); ac?.suspend?.().catch(() => {}) }
  // 恐怖音效共用同一個聲音裝置；音樂關著、還沒點過畫面就沒有
  const audio = () => on && !document.hidden && ac && ac.state === 'running' ? ac : null;
  function draw() { document.querySelectorAll('.mus').forEach(b => { b.setAttribute('aria-pressed', on); b.title = 'Music: ' + (on ? 'on' : 'off') }) }
  function init(hooks) {
    h = hooks; draw();
    document.querySelectorAll('.mus').forEach(b => { b.onclick = () => { on = !on; woke = true; try { localStorage.setItem(KEY, on ? '1' : '0') } catch {} draw(); on ? play() : stop() } });
    // iPhone 只承認 click 和 touchend 可以開始播放，不承認 pointerup
    for (const e of ['touchend', 'click', 'pointerup', 'keydown']) addEventListener(e, x => { if (!x.target.closest?.('.mus')) wake() }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => document.hidden ? stop() : play()); addEventListener('pagehide', stop);
  }
  return { audio, init, state: () => ({ on, playing: !!au && !au.paused, level, tense: now === 'tense', track: now || 'main', tl }) };
})();
