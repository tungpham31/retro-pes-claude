// Recording a match and turning it into videos for X: H.264 and AAC in an .mp4, at most 1280x720, no video over 2:20 (X's limit without Premium).
// The picture is encoded while you play (WebCodecs). The videos are cut from that without encoding it again, so making them is quick.
class Film {
  static MAX = 138; static CODECS = ['avc1.640020', 'avc1.4d0020', 'avc1.42e020', 'avc1.42001f'];   // the tests swap the list for one their browser can encode
  constructor(sound) { Object.assign(this, { sound, state: 'off', videos: [], T: 0, live: false }); this.phone = false; }
  get limit() { return this.phone ? 12 * 60 : 25 * 60; }   // seconds: what a phone and a computer can safely hold
  static lib(name) { return (Film.libs ||= {})[name] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/lib/${name}.js`; s.onload = ok; s.onerror = () => { delete Film.libs[name]; no(new Error('Part of the recorder did not load.')); }; document.head.append(s); }); }
  // w and h: the shape of the game's picture. Throws with a sentence for the player if this browser cannot record
  async start(w, h, phone) {
    this.state = 'starting'; try {
      if (!window.VideoEncoder) throw new Error('This browser can’t record. Use a current Chrome or Safari.');
      this.phone = phone; this.fps = phone ? 30 : 60; const a = clamp(w / h, 1.2, 2.3), even = v => Math.round(v / 2) * 2; this.w = a > 16 / 9 ? 1280 : even(720 * a); this.h = a > 16 / 9 ? even(1280 / a) : 720; this.conf = null;
      for (const codec of Film.CODECS) { const c = { codec, width: this.w, height: this.h, framerate: this.fps, bitrate: phone ? 5e6 : 7e6, latencyMode: 'quality', ...(codec.startsWith('avc') ? { avc: { format: 'avc' } } : {}) }; if ((await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported) { this.conf = c; break; } }
      if (!this.conf) throw new Error('This browser can’t make videos that X accepts. Use a current Chrome or Safari.');
      const c = this.canvas = document.createElement('canvas'); c.width = this.w; c.height = this.h; this.g = c.getContext('2d', { alpha: false });
      Object.assign(this, { T: 0, live: false, gops: [], goals: [], segs: [], pcm: [], pend: [], pendN: 0, wrote: 0, n: -1, keyN: -999, desc: null, fails: 0 }); this.rate = this.sound.c?.sampleRate || 48000; this.open(); this.state = 'on'; Film.lib('mediabunny').catch(() => { });
    } catch (e) { this.state = 'off'; throw e; }
  }
  open() {
    const e = this.enc = new VideoEncoder({ output: (c, m) => this.chunk(c, m), error: () => { if (this.enc === e) { this.enc = null; this.fails++; } } }); e.configure(this.conf); this.keyN = -999;
  }
  chunk(c, meta) {
    if (meta?.decoderConfig && !this.desc) this.desc = meta.decoderConfig; const d = new Uint8Array(c.byteLength); c.copyTo(d); const key = c.type === 'key'; if (key) { this.seal(); this.gops.push({ t: c.timestamp / 1e6, p: [], bufs: [], size: 0 }); }
    const G = this.gops[this.gops.length - 1]; if (!G) return; G.p.push({ t: c.timestamp / 1e6, key, at: G.size, n: d.length }); G.bufs.push(d); G.size += d.length;
  }
  seal() { const G = this.gops[this.gops.length - 1]; if (G?.bufs) { G.blob = new Blob(G.bufs); G.bufs = null; } }   // a blob can live on disk, an array cannot
  // called after every drawn frame. active: play is on screen (not a menu). paint(g, w, h) draws the picture
  frame(active, dt, paint) {
    if (this.state !== 'on') return; const now = window.GHF_MANUAL ? (this.fake = (this.fake || 0) + dt) : performance.now() / 1000, gap = now - this.last; this.last = now; this.tap();
    if (this.live && (!active || gap > .5)) { this.live = false; const s = this.segs[this.segs.length - 1]; if (s) s.c1 = s.seen; } if (!active) return;
    const ct = this.sound.c ? this.sound.c.currentTime : 0; if (!this.live) { this.live = true; this.keyN = -999; if (this.sound.c) this.segs.push({ c0: ct, c1: Infinity, seen: ct, off: this.T }); } else this.T += gap; if (this.sound.c && this.segs.length) this.segs[this.segs.length - 1].seen = ct;
    if (!this.enc) { if (this.fails > 5) return; try { this.open(); } catch { this.fails++; return; } }   // a phone may take the encoder away, for example after a call
    const n = Math.round(this.T * this.fps); if (n > this.n && this.enc.encodeQueueSize < 8) { paint(this.g, this.w, this.h); const f = new VideoFrame(this.canvas, { timestamp: Math.round(n * 1e6 / this.fps), duration: Math.round(1e6 / this.fps) }), key = n - this.keyN >= this.fps; try { this.enc.encode(f, { keyFrame: key }); if (key) this.keyN = n; this.n = n; } catch { this.enc = null; this.fails++; } f.close(); }
    const want = Math.floor(this.T * this.rate); if (this.wrote < want - this.rate * .8) this.silence(want - Math.floor(this.rate * .4));   // sound off or not started
  }
  goal(info) { if (this.state === 'on') this.goals.push({ ...info, t: this.T, end: 0 }); }
  goalEnd() { const g = this.goals?.[this.goals.length - 1]; if (this.state === 'on' && g && !g.end) g.end = this.T; }

  // ---- sound: the game's own mix, kept as plain samples
  async tap() {
    const c = this.sound.c; if (!c || this.tapped === c) return; this.tapped = c; if (!this.wrote) this.rate = c.sampleRate; const out = c.createGain(); out.gain.value = 0; out.connect(c.destination); let node;
    try { const u = URL.createObjectURL(new Blob([`registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const d=i[0][0];if(!this.n)this.t=currentTime;if(d)this.b.set(d,this.n);else this.b.fill(0,this.n,this.n+128);this.n+=128;if(this.n>=2048){this.port.postMessage({t:this.t,d:this.b.slice()});this.n=0}return true}})`], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); URL.revokeObjectURL(u); node = new AudioWorkletNode(c, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); node.port.onmessage = e => this.hear(e.data.t, e.data.d); }
    catch { node = c.createScriptProcessor(2048, 1, 1); node.onaudioprocess = e => this.hear(e.playbackTime - 2048 / c.sampleRate, e.inputBuffer.getChannelData(0)); }
    this.node = node; this.sound.m.connect(node); node.connect(out);
  }
  hear(t, d) {
    if (this.state !== 'on') return; const r = this.rate, s = this.segs.findLast(s => t + d.length / r > s.c0 && t < s.c1); if (!s) return; let at = Math.round((t - s.c0 + s.off) * r); const to = Math.min(d.length, Math.round((s.c1 - t) * r)); let from = 0;
    if (at > this.wrote + 1500) this.silence(at); else if (at < this.wrote - 1500) from = Math.min(to, this.wrote - at); if (to > from) this.put(Int16Array.from(d.subarray(from, to), v => clamp(v, -1, 1) * 32767));
  }
  silence(to) { while (this.wrote < to) this.put(new Int16Array(Math.min(to - this.wrote, 48000))); }
  put(a) { this.pend.push(a); this.pendN += a.length; this.wrote += a.length; if (this.pendN > this.rate * 10) this.pack(); }
  pack() { if (!this.pendN) return; this.pcm.push({ at: this.wrote - this.pendN, n: this.pendN, blob: new Blob(this.pend) }); this.pend = []; this.pendN = 0; }
  async samples(a, b) { const o = new Float32Array(Math.max(0, b - a)); for (const p of this.pcm) { const x = Math.max(a, p.at), y = Math.min(b, p.at + p.n); if (y <= x) continue; const d = new Int16Array(await p.blob.slice((x - p.at) * 2, (y - p.at) * 2).arrayBuffer()); for (let i = 0; i < d.length; i++) o[x - a + i] = d[i] / 32768; } return o; }

  // ---- the videos
  async stop(progress = () => { }) {
    if (this.state !== 'on') return this.videos; this.state = 'making'; this.live = false; let made = [], lost = 0;
    try {
      try { if (this.enc) await this.enc.flush(); } catch { } try { this.enc?.close(); } catch { } this.enc = null; this.seal(); this.pack(); if (this.gops.length && this.gops[this.gops.length - 1].t < this.T - .5 || this.T >= 1) {
        const plan = Film.plan(this.T, this.goals); progress(0, plan.length); await Film.lib('mediabunny'); if (!await Mediabunny.canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: this.rate, bitrate: 128e3 })) { await Film.lib('mediabunny-aac-encoder'); if (!Film.aac) { MediabunnyAacEncoder.registerAacEncoder(); Film.aac = true; } }
        this.clear(); for (let i = 0; i < plan.length; i++) { try { const v = await this.build(plan[i]); if (v) made.push(v); } catch (e) { console.error(e); lost++; } progress(i + 1, plan.length); }
      }
    } finally { this.gops = []; this.pcm = []; this.goals = []; this.segs = []; this.canvas = this.g = null; this.state = 'off'; if (made.length) this.videos = made; }
    if (lost) throw Object.assign(new Error(`${lost} of the videos could not be made.`), { some: made.length > 0 }); return made;
  }
  clear() { for (const v of this.videos) URL.revokeObjectURL(v.url); this.videos = []; }
  // which stretches of the recording go in which video
  static plan(T, goals) {
    const out = [], cut = goals.map(g => [Math.max(0, g.t - 10), Math.min(T, Math.max(g.end || g.t + 9, g.t + 3))]).map(([a, b]) => [a, Math.min(b, a + Film.MAX)]), slug = s => s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (goals.length > 1) { const each = Film.MAX / goals.length, all = cut.reduce((s, [a, b]) => s + b - a, 0), clip = all <= Film.MAX ? cut : goals.map((g, i) => { const a = Math.max(0, g.t - Math.min(10, each * .55)); return [a, Math.min(cut[i][1], a + each - 1.1)]; }); for (let i = 1; i < clip.length; i++) clip[i] = [Math.max(clip[i][0], clip[i - 1][1]), clip[i][1]]; out.push({ title: 'All the goals', file: 'all-the-goals', parts: clip.filter(([a, b]) => b - a > .5) }); }
    goals.forEach((g, i) => out.push({ title: g.title, file: `goal-${i + 1}-${slug(g.name)}`, parts: [cut[i]] })); const n = Math.ceil(T / Film.MAX); for (let i = 0; i < n; i++) out.push({ title: n > 1 ? `Whole recording, part ${i + 1} of ${n}` : 'Whole recording', file: n > 1 ? `match-part-${i + 1}` : 'match', parts: [[T * i / n, T * (i + 1) / n]] }); return out;
  }
  async build(plan) {
    const B = Mediabunny, out = new B.Output({ format: new B.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new B.BufferTarget() }), vs = new B.EncodedVideoPacketSource(this.conf.codec.startsWith('avc') ? 'avc' : 'vp9'), as = new B.AudioSampleSource({ codec: 'aac', bitrate: 128e3 }); out.addVideoTrack(vs, { frameRate: this.fps }); out.addAudioTrack(as);
    // cuts fall on key frames, which come once a second
    let base = 0; const cuts = plan.parts.map(([a, b]) => { let i = this.gops.findLastIndex(G => G.t <= a + .01), j = this.gops.findIndex(G => G.t >= b - .01); if (i < 0) i = 0; if (j < 0) j = this.gops.length; if (j <= i) return null; const t0 = this.gops[i].t, t1 = j < this.gops.length ? this.gops[j].t : Math.max(...this.gops[j - 1].p.map(p => p.t)) + 1 / this.fps, c = { i, j, t0, t1, base }; base += t1 - t0; return c; }).filter(Boolean); if (!cuts.length) return null;
    await out.start(); const pic = async () => {
      let first = true; for (const c of cuts) for (let k = c.i; k < c.j; k++) { const G = this.gops[k], d = new Uint8Array(await G.blob.arrayBuffer()), end = k + 1 < c.j ? this.gops[k + 1].t : c.t1, ts = G.p.map(p => p.t).sort((a, b) => a - b); for (const p of G.p) { const next = ts[ts.indexOf(p.t) + 1] ?? end; await vs.add(new B.EncodedPacket(d.subarray(p.at, p.at + p.n), p.key ? 'key' : 'delta', p.t - c.t0 + c.base, Math.max(.001, next - p.t)), first ? { decoderConfig: this.desc } : undefined); first = false; } } vs.close();
    }, snd = async () => {
      const r = this.rate, fade = r * .03 | 0; for (const c of cuts) { const a = Math.round(c.t0 * r), b = Math.round(c.t1 * r); for (let x = a; x < b; x += r) { const y = Math.min(b, x + r), d = await this.samples(x, y); for (let i = 0; i < d.length; i++) { const k = Math.min(x - a + i, b - 1 - x - i); if (k < fade) d[i] *= k / fade; } const s = new B.AudioSample({ format: 'f32', sampleRate: r, numberOfChannels: 1, timestamp: c.base + (x - a) / r, data: d }); await as.add(s); s.close(); } } as.close();
    }; await Promise.all([pic(), snd()]); await out.finalize(); const blob = new Blob([out.target.buffer], { type: 'video/mp4' }); return { title: plan.title, file: `golden-hour-football-${plan.file}.mp4`, blob, url: URL.createObjectURL(blob), secs: base };
  }
}

// The match as television shows it: the game's picture with the score, names, radar and captions drawn on, and none of the buttons or key hints.
const TV = {
  paint(g, W, H, { canvas, R, teams, low }) {
    const $ = i => document.getElementById(i), k = Math.min(W / 1180, H / 660), seen = i => !$(i).hidden, cw = canvas.width, ch = canvas.height, fit = Math.min(W / cw, H / ch), w = Math.abs(cw * fit - W) < 4 ? W : cw * fit, h = Math.abs(ch * fit - H) < 4 ? H : ch * fit, x0 = (W - w) / 2, y0 = (H - h) / 2;
    g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, x0, y0, w, h);
    const font = (s, f = '"Barlow Semi Condensed",system-ui,sans-serif') => { g.font = `700 ${s * k}px ${f}`; g.textBaseline = 'middle'; }, text = (s, x, y, al = 'left', fill = '#fff', edge = 4) => { g.textAlign = al; g.lineJoin = 'round'; if (edge) { g.strokeStyle = '#000a'; g.lineWidth = edge * k; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); return g.measureText(s).width; }, box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if ($('arms').style.display !== 'none') { this.arms ||= new Path2D($('arms').firstElementChild.getAttribute('d')); g.save(); g.translate(0, H * .56); g.scale(W / 1600, H * .44 / 420); g.fillStyle = '#07060a'; g.fill(this.arms); g.restore(); }
    const m = 34 * k, top = 40 * k; font(27); text(`${$('half').textContent}  ${$('clock').textContent}`, m, top);
    { let x = W - m; const dot = c => { g.beginPath(); g.arc(x - 11 * k, top, 10 * k, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2 * k; g.strokeStyle = '#fff'; g.stroke(); x -= 32 * k; }; dot(teams[1].c1); x -= text(teams[1].code, x, top, 'right') + 14 * k; x -= text($('sc').textContent, x, top, 'right') + 14 * k; x -= text(teams[0].code, x, top, 'right') + 10 * k; dot(teams[0].c1); }
    if (seen('tag')) { font(16); const t = $('tag'); text(t.textContent, x0 + w * parseFloat(t.style.left || 50) / 100, y0 + h * parseFloat(t.style.top || 50) / 100 - 9 * k, 'center'); }
    if (seen('radar')) { const rw = 230 * k, rh = rw * 328 / 500; g.globalAlpha = +$('radar').style.opacity || 1; g.drawImage($('radar'), (W - rw) / 2, H - rh - 20 * k, rw, rh); g.globalAlpha = 1; }
    for (const [id, right] of [['me', 0], ['op', 1]]) if (seen(id)) {
      const e = $(id), pw = 290 * k, ph = 30 * k, x = right ? W - m - pw : m, y = H - 60 * k, bx = right ? x + pw - 34 * k : x, sx = right ? bx - 38 * k : bx + 34 * k, cy = y + ph / 2 + k; box(x, y, pw, ph, '#140a1c8c'); box(bx, y, 34 * k, ph, right ? '#1f8f86' : '#ffb765'); font(21, '"Changa One",Impact,sans-serif'); text(e.querySelector('b').textContent, bx + 17 * k, cy, 'center', right ? '#fff1d0' : '#2b1238', 0);
      const role = { f: '#ff5a48', d: '#4fb4ff', g: '#ffc23c' }[e.dataset.r] || '#4fd06a'; box(sx, y, 38 * k, ph, '#0009'); box(sx, y + ph - 3 * k, 38 * k, 3 * k, role); font(16); text(e.querySelector('small').textContent, sx + 19 * k, cy, 'center', '#fff', 0); font(20); text(e.querySelector('span').textContent, right ? (x + sx + 26 * k) / 2 : (sx + 38 * k + x + pw - 26 * k) / 2, cy, 'center', '#fff', 3); const c = e.querySelector('.cond'); font(17, 'system-ui,sans-serif'); text(c.textContent, right ? x + 14 * k : x + pw - 14 * k, cy, 'center', c.style.color, 0);
      if (!right) { box(x, y + ph, pw, 4 * k, '#0006'); box(x, y + ph, pw * parseFloat(e.querySelector('.st i').style.width || 0) / 100, 4 * k, '#a5e06a'); if ($('pw').style.visibility === 'visible') { const by = y - 22 * k, bh = 15 * k, q = parseFloat($('pw').firstElementChild.style.width || 0) / 100, r = (x, w) => { g.beginPath(); g.roundRect ? g.roundRect(x, by, w, bh, 8 * k) : g.rect(x, by, w, bh); }; r(x, pw); g.fillStyle = '#2b1238c4'; g.fill(); g.save(); g.clip(); const l = g.createLinearGradient(x, 0, x + pw, 0); l.addColorStop(0, '#ffe14a'); l.addColorStop(.55, '#ffe14a'); l.addColorStop(.78, '#ff8f3a'); l.addColorStop(1, '#e4442c'); g.fillStyle = l; g.fillRect(x, by, pw * q, bh); g.restore(); r(x, pw); g.strokeStyle = '#fff1d0'; g.lineWidth = 2 * k; g.stroke(); } }
    }
    if (seen('banner')) {
      const b = $('banner'); if (b.classList.contains('strip')) {
        const bw = Math.min(W * .72, 900 * k), x = (W - bw) / 2, y = H * .8, d = b.firstElementChild, hh = 34 * k, cv = d.querySelector('canvas'), parts = [...d.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' '); box(x, y - 4 * k, bw, 72 * k, '#0a0a10d8'); const l = g.createLinearGradient(0, y, 0, y + hh); l.addColorStop(0, '#fdfdff'); l.addColorStop(1, '#c9c9d2'); g.fillStyle = l; g.fillRect(x, y, bw, hh); const ih = 66 * k; g.drawImage(cv, x + 12 * k, y - 16 * k, ih * cv.width / cv.height, ih); font(17); const role = d.querySelector('i').textContent, rw = g.measureText(role).width + 14 * k; box(x + 96 * k, y + 6 * k, rw, 22 * k, '#17141c'); text(role, x + 96 * k + rw / 2, y + 18 * k, 'center', '#fff', 0); font(23); text(parts, x + 108 * k + rw, y + 18 * k, 'left', '#17141c', 0); font(18); text(d.querySelector('small').textContent, x + bw - 26 * k, y + 18 * k, 'right', '#17141c', 0); font(20); text(b.lastElementChild.textContent, W / 2, y + hh + 17 * k, 'center', '#fff', 0);
      } else { const s = b.textContent.replace(/\. (S|Tap) to skip$/, ''); font(26); const tw = g.measureText(s).width + 128 * k, y = H * .17, l = g.createLinearGradient((W - tw) / 2, 0, (W + tw) / 2, 0); l.addColorStop(0, '#0a0a1000'); l.addColorStop(.12, '#0a0a10c8'); l.addColorStop(.88, '#0a0a10c8'); l.addColorStop(1, '#0a0a1000'); g.fillStyle = l; g.fillRect((W - tw) / 2, y, tw, 42 * k); text(s, W / 2, y + 22 * k, 'center', '#fff', 3); }
    }
    if (seen('goal') && $('goal').firstElementChild) {
      const e = $('goal'), gw = Math.min(W * .62, 860 * k), x = (W - gw) / 2, hh = 132 * k, y = H * .85 - hh - 32 * k, l = g.createLinearGradient(0, y, 0, y + hh); l.addColorStop(0, '#d9d9e0b0'); l.addColorStop(.7, '#a9a9b4a0'); l.addColorStop(.7, '#0a0a10d0'); l.addColorStop(1, '#0a0a10d0'); g.fillStyle = l; g.fillRect(x, y, gw, hh); box(x, y + hh, gw, 32 * k, '#0a0a10d0');
      const cv = e.querySelectorAll('canvas'), nm = e.querySelectorAll('small'); [0, 1].forEach(i => { const cx = x + gw * (i ? .82 : .18), ih = 86 * k, iw = ih * cv[i].width / cv[i].height; g.drawImage(cv[i], cx - iw / 2, y + 4 * k, iw, ih); font(20); text(nm[i].textContent, cx, y + hh - 19 * k, 'center', '#fff', 0); }); font(58); text(e.querySelector('b').textContent, W / 2, y + 50 * k, 'center'); font(21); text(e.querySelector('p').textContent.replace(/\s+/g, ' '), W / 2, y + hh + 17 * k, 'center', '#fff', 0);
    }
    const f = +getComputedStyle($('fade')).opacity; if (f > .01) { g.globalAlpha = f; box(0, 0, W, H, '#000'); g.globalAlpha = 1; }
  }
};
