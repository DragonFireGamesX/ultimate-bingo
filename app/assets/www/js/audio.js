// Music (two looping tracks made by tools/make_music.py) and synthesised sound effects.
(function () {
  'use strict';
  let ctx = null, master = null;
  const tracks = {};
  let current = null, musicOn = true, soundOn = true;

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type, vol, slideTo) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime + start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + start + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, c.currentTime + start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    o.connect(g); g.connect(master);
    o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.05);
  }
  function noise(start, dur, vol, lp) {
    const c = ac(); if (!c) return;
    const len = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp || 3000;
    const g = c.createGain(); g.gain.value = vol || 0.4;
    s.connect(f); f.connect(g); g.connect(master); s.start(c.currentTime + start);
  }
  const N = n => 440 * Math.pow(2, (n - 69) / 12);

  const SFX = {
    click: () => tone(880, 0, 0.06, 'triangle', 0.15),
    draw: () => { noise(0, 0.25, 0.15, 1800); tone(300, 0.05, 0.25, 'triangle', 0.2, 900); tone(1200, 0.3, 0.1, 'sine', 0.2); },
    daub: () => { tone(660, 0, 0.08, 'square', 0.08); tone(990, 0.04, 0.1, 'sine', 0.15); },
    miss: () => tone(180, 0, 0.12, 'square', 0.08),
    coin: () => { tone(N(88), 0, 0.08, 'square', 0.1); tone(N(93), 0.07, 0.25, 'square', 0.1); },
    golden: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(N(84 + s), i * 0.06, 0.3, 'triangle', 0.18)),
    bingo: () => { [0, 4, 7, 12].forEach((s, i) => tone(N(72 + s), i * 0.09, 0.35, 'square', 0.12)); [0, 4, 7].forEach(s => tone(N(84 + s), 0.4, 0.6, 'triangle', 0.15)); },
    level: () => [0, 2, 4, 5, 7, 9, 11, 12].forEach((s, i) => tone(N(72 + s), i * 0.07, 0.25, 'triangle', 0.18)),
    full: () => { tone(400, 0, 0.4, 'sawtooth', 0.08, 1600); tone(1600, 0.35, 0.3, 'sine', 0.15); },
    ability: () => { tone(500, 0, 0.3, 'sine', 0.2, 1500); tone(750, 0.05, 0.3, 'triangle', 0.12, 2000); },
    bomb: () => { noise(0, 0.7, 0.6, 600); tone(120, 0, 0.5, 'sine', 0.5, 40); },
    lightning: () => { noise(0, 0.35, 0.5, 8000); noise(0.12, 0.5, 0.35, 1500); },
    meteor: () => { tone(1400, 0, 0.6, 'sawtooth', 0.06, 200); noise(0.55, 0.8, 0.7, 500); },
    blast: () => { noise(0, 0.3, 0.35, 2500); tone(300, 0, 0.25, 'square', 0.1, 90); },
    buy: () => { tone(N(79), 0, 0.1, 'square', 0.1); tone(N(84), 0.08, 0.1, 'square', 0.1); tone(N(91), 0.16, 0.3, 'triangle', 0.15); },
  };

  function play(name) { if (!soundOn || !SFX[name]) return; try { SFX[name](); } catch (e) {} }

  function music(name, fromStart) {
    if (current === name && tracks[name] && !tracks[name].paused) return;
    if (fromStart && tracks[name] && current !== name) tracks[name].currentTime = 0;
    Object.keys(tracks).forEach(k => { if (k !== name) tracks[k].pause(); });
    current = name;
    if (!musicOn || !name) return;
    if (!tracks[name]) {
      const a = new Audio('audio/' + name + '.ogg'); a.loop = true; a.volume = 0.45; tracks[name] = a;
    }
    const p = tracks[name].play(); if (p && p.catch) p.catch(() => {});
  }
  function setMusic(on) { musicOn = on; if (!on) Object.keys(tracks).forEach(k => tracks[k].pause()); else if (current) { const c = current; current = null; music(c); } }
  function setSound(on) { soundOn = on; }
  function pauseAll() { Object.keys(tracks).forEach(k => tracks[k].pause()); }
  function resume() { if (musicOn && current) { const c = current; current = null; music(c); } }

  window.UBAudio = { play, music, setMusic, setSound, pauseAll, resume, unlock: ac };
})();
