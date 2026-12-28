// Two people, one match. No drawing and no DOM in here, so it can also be run in Node for testing.
// The page that starts the match (the host, side 0) is in charge: it runs the real match and keeps sending the state of play.
// The friend's page (the guest, side 1) sends its buttons, one set per step. It does not wait for an answer: it runs the same match ahead
// with its own buttons, and each time a state arrives it goes back to that moment and replays the steps the host had not seen yet.
// Everything travels as "the latest state of me" (the room's presence), which may skip updates, so nothing here relies on every one arriving.
if (typeof require !== 'undefined' && typeof BR === 'undefined') globalThis.Match = require('./sim.js').Match;
const NET = { step: 1 / 60, every: 3, ahead: 45, queue: 3, max: 3900 };

// ---------- the state of play as a few numbers ----------
// field, steps per unit. Stored in 16 bits each.
const PF16 = [['x', 400], ['z', 400], ['sx', 400], ['sz', 400], ['offX', 400], ['offZ', 400], ['runZ', 400], ['vx', 1000], ['vz', 1000], ['wx', 1000], ['wz', 1000], ['dx', 1000], ['dz', 1000], ['y', 1000], ['jump', 1000], ['stT', 1000], ['stD', 1000],
  ['stam', 30000], ['fit', 30000], ['noTouch', 1000], ['tackCd', 1000], ['thinkT', 1000], ['runT', 1000], ['hold', 1000], ['touch', 1000], ['reactT', 1000], ['trap', 1000], ['jab', 1000], ['shield', 1000], ['lean', 1000], ['cut', 1000], ['kpow', 1000], ['bal', 1000]];
const PFB = ['off', 'quick', 'gotBall', 'hitMan', 'setThrow', 'footed', 'wall', 'close', 'press', 'watch', 'ready', 'spr'], STS = ['run', 'kick', 'throw', 'slide', 'dive', 'smother', 'head', 'fall', 'getup', 'stumble', 'lunge', 'hold', 'cheer'], KKS = ['', 'pass', 'through', 'loft', 'shoot'];
const PSIZE = (PF16.length + 3) * 2 + 5, TAU2 = Math.PI * 200, mod = (v, m) => ((v % m) + m) % m;
function packPlayers(M) {
  const v = new DataView(new ArrayBuffer(PSIZE * 22)); let o = 0; const i16 = n => { v.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(n) || 0))); o += 2; };
  for (const p of M.players) {
    for (const [f, k] of PF16) i16((p[f] || 0) * k); i16(mod(p.h, Math.PI * 2) * 5000); i16(mod(p.phase, TAU2) * 50); i16(((p.offT || 0) - M.t) * 1000);
    let b = 0; PFB.forEach((f, i) => { if (p[f]) b |= 1 << i; }); v.setUint16(o, b); o += 2;
    const s3 = n => (Math.sign(n || 0) + 1); v.setUint8(o++, Math.max(0, STS.indexOf(p.st)) * 16 + Math.max(0, KKS.indexOf(p.kk))); v.setUint8(o++, s3(p.side) * 27 + s3(p.shieldSide) * 9 + s3(p.jabSide) * 3 + (p.jabKind || 0)); v.setUint8(o++, Math.min(9, p.yellow));
  }
  let s = ''; const u = new Uint8Array(v.buffer); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s);
}
function unpackPlayers(M, str) {
  const s = atob(str); if (s.length !== PSIZE * 22) return false; const v = new DataView(new ArrayBuffer(s.length)); for (let i = 0; i < s.length; i++) v.setUint8(i, s.charCodeAt(i)); let o = 0; const i16 = () => { o += 2; return v.getInt16(o - 2); };
  for (const p of M.players) {
    for (const [f, k] of PF16) p[f] = i16() / k; p.h = i16() / 5000; p.phase = i16() / 50; p.offT = M.t + i16() / 1000;
    const b = v.getUint16(o); o += 2; PFB.forEach((f, i) => { p[f] = !!(b & 1 << i); });
    const a = v.getUint8(o++), c = v.getUint8(o++); p.st = STS[a >> 4] || 'run'; p.kk = KKS[a & 15] || ''; p.side = (c / 27 | 0) - 1 || 1; p.shieldSide = (c / 9 | 0) % 3 - 1; p.jabSide = (c / 3 | 0) % 3 - 1; p.jabKind = c % 3; p.yellow = v.getUint8(o++); p.ox = p.x; p.oy = p.y; p.oz = p.z;
  } return true;
}
// plain values, with every player replaced by a number
const refs = (M, v) => { if (v === undefined || v === null) return null; if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0; if (typeof v !== 'object') return v; if (v.id !== undefined && M.players[v.id] === v) return { $: v.id }; if (Array.isArray(v)) return v.map(e => refs(M, e)); const r = {}; for (const k in v) if (v[k] !== undefined && typeof v[k] !== 'function') r[k] = refs(M, v[k]); return r; };
const deref = (M, v) => { if (v === null || typeof v !== 'object') return v; if (v.$ !== undefined) return M.players[v.$] || null; if (Array.isArray(v)) return v.map(e => deref(M, e)); const r = {}; for (const k in v) if (k !== '__proto__') r[k] = deref(M, v[k]); return r; };
const BALL = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'curl', 'roll', 'bounced', 'owner', 'last', 'shot', 'tried'], MISC = ['t', 'tick', 'clock', 'half', 'added', 'seed', 'score', 'phase', 'wait', 'goalX', 'scorer', 'loser', 'pass', 'offs', 'possTeam', 'closeEdge', 'noOff', 'dir', 'sp'];
function packState(M) {
  const b = {}, m = {}; for (const k of BALL) b[k] = refs(M, M.ball[k]); for (const k of MISC) m[k] = refs(M, M[k]); m.t = M.t; m.seed = M.seed;
  return { p: packPlayers(M), b, m, u: M.me.map(e => refs(M, e)), k: M.players.filter(p => p.kick).map(p => [p.id, refs(M, p.kick)]) };
}
function unpackState(M, s) {
  for (const k of MISC) if (s.m[k] !== undefined) M[k] = deref(M, s.m[k]); if (!unpackPlayers(M, s.p)) return false; const spin = M.ball.spin; for (const k of BALL) M.ball[k] = deref(M, s.b[k]); const b = M.ball; b.spin = spin; b.ox = b.x; b.oy = b.y; b.oz = b.z; b.tried ||= {};
  for (const p of M.players) p.kick = null; for (const [id, k] of s.k) M.players[id].kick = deref(M, k); s.u.forEach((e, i) => { M.me[i] = deref(M, e); M.me[i].prevIn ||= {}; M.me[i].tried ||= []; }); M.traj = []; M.offs ||= []; return true;
}

// ---------- buttons ----------
const BTN = ['pass', 'through', 'loft', 'shoot', 'switch', 'sprint', 'close'], q2 = v => Math.round((v || 0) * 100);
const packIn = i => { let b = 0; BTN.forEach((k, n) => { if (i[k]) b |= 1 << n; }); const r = [b, q2(i.mx), q2(i.mz)]; if (i.ax !== undefined && (q2(i.ax) !== r[1] || q2(i.az) !== r[2])) r.push(q2(i.ax), q2(i.az)); return r; };
const unit = v => Math.max(-1, Math.min(1, (+v || 0) / 100)), unpackIn = r => { const i = { mx: unit(r[1]), mz: unit(r[2]) }; BTN.forEach((k, n) => { i[k] = !!(r[0] & 1 << n); }); i.ax = r.length > 3 ? unit(r[3]) : i.mx; i.az = r.length > 3 ? unit(r[4]) : i.mz; return i; };

// ---------- messages that must arrive, over a channel that may skip ----------
// Everything not yet confirmed is sent again each time; the other side drops what it has seen.
class Post {
  constructor() { this.out = []; this.n = 0; this.seen = 0; this.id = Math.random().toString(36).slice(2, 8); this.their = null; }
  send(m) { this.out.push([++this.n, m]); }
  pack(room = 1200) { const o = []; let l = 0; for (const e of this.out) { l += JSON.stringify(e).length; if (l > room && o.length) break; o.push(e); } return { o, a: this.seen, i: this.id, u: this.their }; }
  take(box, fn) { if (!box || !Array.isArray(box.o)) return; if (box.i !== this.their) { this.their = box.i; this.seen = 0; } if (box.u === this.id) this.out = this.out.filter(e => e[0] > box.a);   // a page that was reloaded starts counting again
    for (const [n, m] of box.o) if (n === this.seen + 1) { this.seen = n; fn(m); } }
}

// ---------- the page in charge ----------
class NetHost {
  constructor(M) { this.M = M; this.q = []; this.got = 0; this.ack = 0; this.last = [0, 0, 0]; this.mine = [0, 0, 0]; this.steps = 0; this.waited = 0; }
  receive(f) {   // f = { s: number of the first step, r: [[how many steps, ...buttons], ...] }
    if (!f || !Array.isArray(f.r)) return; let n = f.s; if (n > this.got + 1) this.got = n - 1; for (const [c, ...b] of f.r) for (let i = 0; i < Math.min(c, 200); i++, n++) if (n > this.got) { this.got = n; this.q.push([n, b]); }
    if (this.q.length > 90) this.q.splice(0, this.q.length - 90);
  }
  resume() { if (this.q.length > NET.queue) this.q.splice(0, this.q.length - NET.queue); }   // after a pause: old buttons are of no use
  step(inp) {
    const Q = this.q; while (Q.length > 8 && String(Q[0][1]) === String(Q[1][1])) Q.shift();   // fell behind: skip steps where nothing changed
    if (Q.length) { const [n, b] = Q.shift(); this.ack = n; this.last = b; this.waited = 0; } else this.waited++;
    this.mine = packIn(inp); this.M.step(NET.step, unpackIn(this.mine), unpackIn(this.waited > 40 ? [0, 0, 0] : this.last)); this.steps++;
  }
  state() { return { n: this.ack, q: this.q.length, i: this.mine, ...packState(this.M) }; }
}

// ---------- the friend's page ----------
class NetGuest {
  constructor(M) { this.M = M; M.remote = true; this.n = 0; this.run = []; this.host = [0, 0, 0]; this.err = new Float64Array(23 * 3); this.rate = 1; this.miss = 0; this.snaps = 0; this.seenT = -1; this.live = false; }
  frames(g) { const r = []; for (const [, b] of this.run) { const l = r[r.length - 1]; if (l && String(l.slice(1)) === String(b)) l[0]++; else r.push([1, ...b]); } return { s: this.run.length ? this.run[0][0] : this.n + 1, r, g }; }
  step(inp) {   // returns what was heard in this step, or null when too far ahead of the host to go on
    if (!this.live || this.run.length >= NET.ahead) return null; const b = packIn(inp); this.run.push([++this.n, b]); this.M.step(NET.step, unpackIn(this.host), unpackIn(b)); return this.M.events.splice(0);
  }
  receive(s) {
    if (!s || !s.m || s.m.t === undefined || s.m.t < this.seenT || (s.m.t === this.seenT && s.n === this.seenN)) return; const M = this.M, first = !this.live, E = this.err, P = M.players, old = first ? null : [...P, M.ball].map(p => [p.x, p.y, p.z]), was = M.phase;
    if (!unpackState(M, s)) return; this.seenT = s.m.t; this.seenN = s.n; this.live = true; this.snaps++; this.host = s.i; const lag = this.run.length; this.run = this.run.filter(e => e[0] > s.n); this.lag = this.run.length;
    const phase = M.phase; for (const [, b] of this.run) M.step(NET.step, unpackIn(this.host), unpackIn(b)); M.events.length = 0;
    this.rate = Math.max(.94, Math.min(1.06, 1 + (NET.queue - s.q) * .012));   // keep a few steps of buttons waiting at the host: fewer and they run dry, more and they arrive late
    if (old) { let worst = 0; [...P, M.ball].forEach((p, i) => { const j = i * 3; for (let a = 0; a < 3; a++) E[j + a] += old[i][a] - [p.x, p.y, p.z][a]; const d = Math.hypot(E[j], E[j + 1], E[j + 2]); if (d > (i < 22 ? 2.5 : 5) || (phase === 'set' && was !== 'set')) E[j] = E[j + 1] = E[j + 2] = 0; else worst = Math.max(worst, d); }); this.miss = worst; }
  }
  settle(dt) { const k = Math.exp(-9 * dt), kb = Math.exp(-14 * dt); for (let i = 0; i < 69; i++) this.err[i] *= i < 66 ? k : kb; }   // corrections are eased in, not jumped
  // the players and ball as they should be drawn
  shown() {
    const E = this.err, V = this.view ||= [...this.M.players, this.M.ball].map(p => Object.create(p)); [...this.M.players, this.M.ball].forEach((p, i) => { const v = V[i], j = i * 3; v.x = p.x + E[j]; v.y = p.y + E[j + 1]; v.z = p.z + E[j + 2]; v.ox = p.ox + E[j]; v.oy = p.oy + E[j + 1]; v.oz = p.oz + E[j + 2]; });
    return { players: V.slice(0, 22), ball: V[22] };
  }
}
if (typeof module !== 'undefined') module.exports = { NET, NetHost, NetGuest, Post, packState, unpackState, packIn, unpackIn, refs, deref };
