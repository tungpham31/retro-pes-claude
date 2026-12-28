// Every sound is synthesised with Web Audio, including the menu tune.
class Sound {
  constructor() { this.on = true; this.level = 0; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), m = this.m = c.createGain(); m.gain.value = this.on ? .8 : 0; m.connect(c.destination);
    const n = c.sampleRate * 4, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = l * .96 + w * .04; d[i] = l * 3 + w * .12; } for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[n - 4000 + i] * (1 - i / 4000);
    this.bed = [[420, .9, .32], [980, 1.4, .16]].map(([f, q, g]) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const k = c.createBiquadFilter(); k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; const a = c.createGain(); a.gain.value = 0; s.connect(k).connect(a).connect(m); s.start(0, Math.random() * 3); return { a, g, k, f }; }); this.setCrowd(.2);
  }
  toggle() { this.on = !this.on; if (this.m) this.m.gain.value = this.on ? .8 : 0; return this.on; }
  setCrowd(v) { if (!this.c) return; for (const b of this.bed) { b.a.gain.setTargetAtTime(b.g * (.35 + v * 2.4), this.c.currentTime, .25); b.k.frequency.setTargetAtTime(b.f * (1 + v * .35), this.c.currentTime, .3); } }
  tone(f, d, v, type = 'sine', to, at = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(this.m); o.start(t); o.stop(t + d + .02); }
  hiss(f, d, v, q = 1, at = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(k).connect(g).connect(this.m); s.start(t, Math.random() * 3, d + .05); }
  kick(p) { const v = clamp(p / 26, .15, 1); this.tone(150, .11, .5 * v, 'sine', 55); this.hiss(1700, .05, .5 * v); }
  whistle(n = 1) { if (!this.c) return; const c = this.c; for (let i = 0; i < n; i++) { const t = c.currentTime + i * .42, d = i === n - 1 ? .55 : .28, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 2350; l.frequency.value = 38; lg.gain.value = 130; l.connect(lg).connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .02); g.gain.setValueAtTime(.16, t + d - .06); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g).connect(this.m); o.start(t); l.start(t); o.stop(t + d); l.stop(t + d); } }
  post() { this.tone(880, .5, .35, 'triangle', 820); this.tone(1430, .3, .2, 'sine'); }
  net() { this.hiss(3200, .3, .5, .6); }
  roar(v = 1) { this.hiss(700, 3.6 * v, 1.6 * v, .7); this.hiss(1300, 2.6 * v, .9 * v, 1); }
  gasp() { this.hiss(520, 1.1, .9, 1.4); }
  blip(hi) { this.tone(hi ? 660 : 440, .09, .12, 'square'); }
  music(on) {
    if (!this.c) return; clearInterval(this.mt); this.mt = null; if (!on) return; let i = 0, next = this.c.currentTime + .05; const bass = [45, 0, 45, 57, 0, 45, 52, 0, 41, 0, 41, 53, 0, 41, 48, 0, 38, 0, 38, 50, 0, 38, 45, 0, 40, 0, 40, 52, 0, 47, 44, 0], ch = [[69, 72, 76], [69, 72, 77], [69, 74, 77], [68, 71, 76]], mel = [81, 0, 0, 79, 76, 0, 0, 0, 77, 0, 76, 0, 72, 0, 0, 0, 74, 0, 0, 77, 81, 0, 79, 0, 80, 0, 0, 0, 76, 0, 0, 0], hz = n => 440 * 2 ** ((n - 69) / 12);
    this.mt = setInterval(() => { while (next < this.c.currentTime + .25) { const s = i % 32, at = next - this.c.currentTime; if (bass[s]) this.tone(hz(bass[s]), .2, .16, 'triangle', 0, at); if (s % 8 === 2 || s % 8 === 5) for (const n of ch[s >> 3]) this.tone(hz(n), .13, .025, 'sawtooth', 0, at); if (mel[s] && (i >> 5) % 4 > 1) this.tone(hz(mel[s]), .28, .045, 'square', 0, at); if (s % 4 === 0) this.tone(120, .1, .2, 'sine', 45, at); if (s % 8 === 4) this.hiss(1900, .11, .2, .8, at); if (s % 2) this.hiss(7000, .03, .09, 1, at); next += .132; i++; } }, 60);
  }
}
