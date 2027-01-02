// 恐怖音效：全部用程式合成，不用下載。跟著背景音樂的開關，音樂關掉就沒有聲音。
// 鬼哭 wail、巨響 boom、撲過來 lunge、打中 hit、鬼消失 gone、火 fire（一直響到停止為止）、天亮 dawn
const Spook = (() => {
  const R = (a, b) => a + Math.random() * (b - a);
  let wet = null, was = null, fireOff = null, hauntT = 0;
  function noise(x, s) { const b = x.createBuffer(1, x.sampleRate * s | 0, x.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = x.createBufferSource(); n.buffer = b; return n }
  function room(x) {                          // 空蕩蕩的舊校舍：兩秒半的回音
    if (was === x) return wet; const c = x.createConvolver(), b = x.createBuffer(2, x.sampleRate * 2.5 | 0, x.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3 }
    c.buffer = b; const g = x.createGain(), dry = x.createGain(), e = x.createGain(), l = x.createDynamicsCompressor(); dry.gain.value = .6; e.gain.value = .55; g.connect(dry).connect(l); g.connect(c).connect(e).connect(l); l.connect(x.destination); was = x; return wet = g;
  }
  const env = (x, t, ...p) => { const g = x.createGain(); g.gain.setValueAtTime(0, t); for (const [s, v] of p) g.gain.linearRampToValueAtTime(v, t + s); return g };
  const S = {
    wail(x, o, t, v = 1, f = R(300, 380)) {   // 兩個聲音差一點點音準，慢慢升上去再滑下來
      for (const [k, w] of [[1, .07], [1.012, .06], [1.5, .018]]) {
        const a = x.createOscillator(), l = x.createOscillator(), lg = x.createGain(), g = env(x, t, [.7, w * v], [1.7, w * v * .8], [3.1, 0]), p = x.createBiquadFilter(); a.type = k === 1.5 ? 'sine' : 'triangle';
        a.frequency.setValueAtTime(f * k, t); a.frequency.exponentialRampToValueAtTime(f * k * 1.55, t + 1.1); a.frequency.exponentialRampToValueAtTime(f * k * .68, t + 3.1); l.frequency.value = 5.3; lg.gain.value = f * .022; l.connect(lg).connect(a.frequency);
        p.type = 'bandpass'; p.frequency.value = f * 1.7; p.Q.value = .8; a.connect(p).connect(g).connect(o); a.start(t); a.stop(t + 3.2); l.start(t); l.stop(t + 3.2);
      }
      const n = noise(x, 3), q = x.createBiquadFilter(), g = env(x, t, [.9, .05 * v], [1.6, .03 * v], [2.9, 0]); q.type = 'bandpass'; q.Q.value = 7; q.frequency.setValueAtTime(700, t); q.frequency.linearRampToValueAtTime(1500, t + 1.2); q.frequency.linearRampToValueAtTime(500, t + 2.9); n.connect(q).connect(g).connect(o); n.start(t);
    },
    boom(x, o, t) {                           // 低沉的撞擊，加上刺耳的弦樂
      const a = x.createOscillator(), g = env(x, t, [.01, .55], [.25, .32], [1.5, 0]); a.frequency.setValueAtTime(115, t); a.frequency.exponentialRampToValueAtTime(32, t + .7); a.connect(g).connect(o); a.start(t); a.stop(t + 1.6);
      const n = noise(x, .5), q = x.createBiquadFilter(), ng = env(x, t, [.005, .3], [.45, 0]); q.type = 'lowpass'; q.frequency.value = 420; n.connect(q).connect(ng).connect(o); n.start(t);
      for (const f of [233, 247, 330, 349, 466, 494]) { const s = x.createOscillator(), p = x.createBiquadFilter(), sg = env(x, t, [.03, .035], [.5, .022], [1.9, 0]); s.type = 'sawtooth'; s.frequency.setValueAtTime(f, t); s.frequency.linearRampToValueAtTime(f * R(.96, 1.04), t + 1.9); p.type = 'lowpass'; p.frequency.value = 2400; s.connect(p).connect(sg).connect(o); s.start(t); s.stop(t + 2) }
    },
    lunge(x, o, t) {                          // 呼的一聲撲過來，伴著低吼
      const n = noise(x, .9), q = x.createBiquadFilter(), g = env(x, t, [.55, .3], [.85, 0]); q.type = 'bandpass'; q.Q.value = 1.6; q.frequency.setValueAtTime(220, t); q.frequency.exponentialRampToValueAtTime(1900, t + .6); n.connect(q).connect(g).connect(o); n.start(t);
      const a = x.createOscillator(), m = x.createOscillator(), mg = x.createGain(), p = x.createBiquadFilter(), ag = env(x, t, [.3, .22], [.7, .12], [1, 0]); a.type = 'sawtooth'; a.frequency.setValueAtTime(62, t); a.frequency.linearRampToValueAtTime(95, t + .6); m.frequency.value = 27; mg.gain.value = 30; m.connect(mg).connect(a.frequency); p.type = 'lowpass'; p.frequency.value = 650; a.connect(p).connect(ag).connect(o); a.start(t); a.stop(t + 1.05); m.start(t); m.stop(t + 1.05);
    },
    hit(x, o, t) { const a = x.createOscillator(), g = env(x, t, [.006, .3], [.28, 0]); a.type = 'triangle'; a.frequency.setValueAtTime(520, t); a.frequency.exponentialRampToValueAtTime(90, t + .22); a.connect(g).connect(o); a.start(t); a.stop(t + .3); const n = noise(x, .15), ng = env(x, t, [.004, .14], [.14, 0]); n.connect(ng).connect(o); n.start(t) },
    gone(x, o, t) {                           // 長長的慘叫往下掉，最後散成一點點亮光
      const a = x.createOscillator(), l = x.createOscillator(), lg = x.createGain(), g = env(x, t, [.05, .12], [.7, .08], [1.5, 0]); a.type = 'triangle'; a.frequency.setValueAtTime(880, t); a.frequency.exponentialRampToValueAtTime(130, t + 1.5); l.frequency.value = 9; lg.gain.value = 26; l.connect(lg).connect(a.frequency); a.connect(g).connect(o); a.start(t); a.stop(t + 1.55); l.start(t); l.stop(t + 1.55);
      [1047, 1319, 1568, 2093].forEach((f, i) => { const s = x.createOscillator(), at = t + .75 + i * .11, sg = env(x, at, [.01, .045], [.9, 0]); s.frequency.value = f; s.connect(sg).connect(o); s.start(at); s.stop(at + 1) });
    },
    dawn(x, o, t) { [262, 392, 523, 659, 784].forEach((f, i) => { const s = x.createOscillator(), at = t + i * .16, g = env(x, at, [.35, .06], [1.4, .04], [3, 0]); s.type = 'triangle'; s.frequency.value = f; s.connect(g).connect(o); s.start(at); s.stop(at + 3.1) }) },
    fire(x, o, t) {                           // 低沉的火焰聲，加上隨機的劈啪
      const n = noise(x, 3), q = x.createBiquadFilter(), g = x.createGain(), l = x.createOscillator(), lg = x.createGain(); n.loop = true; q.type = 'lowpass'; q.frequency.value = 330; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + 1.2); l.frequency.value = .37; lg.gain.value = .06; l.connect(lg).connect(g.gain); n.connect(q).connect(g).connect(o); n.start(t); l.start(t);
      const pop = at => { const c = noise(x, .05), b = x.createBiquadFilter(), cg = env(x, at, [.002, R(.08, .38)], [R(.015, .045), 0]); b.type = 'bandpass'; b.frequency.value = R(900, 4200); b.Q.value = 1.4; c.connect(b).connect(cg).connect(o); c.start(at) };
      const many = () => { for (let i = 0, k = R(3, 9); i < k; i++) pop(x.currentTime + R(.02, .5)) }; many(); const id = setInterval(many, 500);
      return () => { clearInterval(id); const e = x.currentTime; g.gain.cancelScheduledValues(e); g.gain.setTargetAtTime(0, e, .5); lg.gain.setTargetAtTime(0, e, .3); n.stop(e + 3); l.stop(e + 3) };
    },
  };
  function play(k, v) { const x = Music.audio(); if (!x) return; try { return S[k](x, room(x), x.currentTime + .03, v) } catch {} }
  function fire(on) { if (on) { if (!fireOff) fireOff = play('fire') || null } else { fireOff?.(); fireOff = null } }
  // 晚上的校園：打開地圖時哭一聲，之後每隔一陣子從遠處傳來
  function haunt(e) { clearTimeout(hauntT); const go = first => { hauntT = setTimeout(() => { if (!e.isConnected) return; if (e.offsetParent && !document.hidden && !document.querySelector('dialog[open]')) play('wail', first ? .9 : R(.35, .7)); go() }, first ? 500 : R(11000, 20000)) }; go(true) }
  return { play, fire, haunt, sounds: S, room };
})();
