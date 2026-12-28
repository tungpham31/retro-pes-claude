// Match simulation. No drawing and no DOM in here, so it can also be run in Node for testing.
// Pitch: x runs goal to goal, z runs touchline to touchline (+z is nearest the camera), y is up. Metres and seconds.
if (typeof require !== 'undefined' && typeof PHYS === 'undefined') Object.assign(globalThis, require('./physics.js'));
const HL = 52.5, HW = 34, GW = 3.66, GH = 2.44, BR = 0.11;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// role, u = 0 own goal line .. 1 opposite goal line, w = -1..1 across
const FORMATION = [
  ['GK', 0.03, 0], ['RB', 0.24, 0.74], ['CB', 0.19, 0.25], ['CB', 0.19, -0.25], ['LB', 0.24, -0.74],
  ['RM', 0.50, 0.78], ['CM', 0.42, 0.22], ['CM', 0.47, -0.24], ['LM', 0.50, -0.78], ['CF', 0.72, 0.18], ['CF', 0.76, -0.2]
];
// other shapes move the same eleven places: 1-4 stay the back line, 5 and 8 the flanks, 9 and 10 the front
const FORMS = [
  { name: '4-4-2', set: {} },
  { name: '4-3-3', set: { 5: ['RW', .68, .68], 6: ['DM', .38, .02], 7: ['CM', .47, .34], 8: ['CM', .46, -.36], 9: ['CF', .77, .02], 10: ['LW', .71, -.62] } },
  { name: '4-5-1', set: { 5: ['RM', .5, .72], 6: ['CM', .38, .3], 7: ['CM', .38, -.3], 8: ['LM', .5, -.72], 9: ['CF', .76, 0], 10: ['AM', .57, 0] } },
  { name: '4-1-3-2', set: { 5: ['RM', .54, .7], 6: ['DM', .34, .02], 7: ['AM', .56, -.02], 8: ['LM', .54, -.7], 9: ['CF', .74, .22], 10: ['CF', .76, -.22] } }
];
const BENCH = ['GK', 'CB', 'CM', 'WM', 'CF'], MAX_SUBS = 3, WHO = ['name', 'num', 'spd', 'pas', 'sho', 'dri', 'tac', 'air', 'str', 'foot', 'cond', 'yellow'];
const NUMS = [1, 2, 5, 6, 3, 7, 4, 8, 11, 9, 10];
const LEVELS = [
  { name: 'Friendly', think: 0.76, err: 2.5, tackle: 0.42, speed: 0.92, press: 0.48, gk: 0.86 },
  { name: 'League', think: 0.53, err: 1.5, tackle: 0.64, speed: 0.96, press: 0.7, gk: 0.94 },
  { name: 'Cup final', think: 0.38, err: 1.08, tackle: 0.84, speed: 0.99, press: 0.86, gk: 1 }
];

const CROSS = { back: 4, late: .12, lead: .5, pull: 0 };   // crosses: how far strikers hang back, defenders' extra pause, how far in front of the man the ball is aimed
class Match {
  constructor(o) {
    this.teams = o.teams; this.hum = [o.human !== false, !!o.duo]; this.view = o.view || 0; this.remote = !!o.remote; this.level = LEVELS[o.level ?? 1];
    this.halfSec = (o.halfMin || 4) * 60; this.seed = o.seed || (Date.now() & 0xffffff);
    this.dir = [1, -1]; this.half = 1; this.clock = 0; this.added = 1 + Math.floor(this.rnd() * 3);
    this.score = [0, 0]; this.goals = []; this.events = []; this.t = 0;
    this.stats = [0, 1].map(() => ({ shots: 0, onTarget: 0, poss: 0, corners: 0, fouls: 0, passes: 0, passOk: 0, offside: 0 }));
    this.ball = { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, curl: 0, roll: 0, owner: null, last: null, spin: 0, ox: 0, oy: BR, oz: 0, bounced: 0, shot: null, tried: {} };
    this.players = []; this.form = [0, 0]; this.subs = [0, 0]; this.queue = [[], []];
    // form on the day, from -2 (poor) to 2 (excellent), and how a club's own strengths and that form shift a player's ratings
    const fit = (m, T) => { const [at, df, sp, ps, st] = T.axes || [0, 0, 0, 0, 0], d = this.rnd(), k = (m.cond = d < .08 ? -2 : d < .28 ? -1 : d < .72 ? 0 : d < .92 ? 1 : 2) * .025, add = (f, v) => { m[f] = clamp(m[f] + v + k, .25, 1); }; add('sho', at); add('dri', at); add('tac', df); add('spd', sp); add('pas', ps); add('str', st); add('air', st); return m; };
    this.bench = [0, 1].map(tm => (this.teams[tm].bench || []).map((name, i) => { const T = this.teams[tm], q = T.rating - .02, r = (up = 0) => clamp(q + (this.rnd() - .5) * .16 + up, .25, 1); return fit({ name, num: 12 + i, role: BENCH[i], gk: !i, spd: r(i > 2 ? .06 : 0), pas: r(i === 2 ? .06 : 0), sho: r(i > 2 ? .06 : 0), dri: r(i > 2 ? .07 : 0), tac: r(i === 1 ? .08 : 0), air: r(i === 1 || i === 4 ? .08 : 0), str: r(i === 1 ? .08 : 0), foot: this.rnd() < .22 ? -1 : 1, yellow: 0, used: false }, T); }));
    for (let tm = 0; tm < 2; tm++) FORMATION.forEach(([role, u, w], i) => {
      const T = this.teams[tm], q = T.rating, r = () => (this.rnd() - 0.5) * 0.16, att = i >= 8 ? .07 : 0, def = i > 0 && i < 5 ? .08 : 0;
      this.players.push({
        id: tm * 11 + i, i, team: tm, role, u, w, num: NUMS[i], name: T.players[i], gk: i === 0,
        x: 0, z: 0, y: 0, ox: 0, oz: 0, oy: 0, vx: 0, vz: 0, h: 0, phase: this.rnd() * 6, st: 'run', stT: 0, stD: 0, side: 1,
        spd: clamp(q + r() + (role[1] === 'M' || role === 'CF' ? .05 : 0), .3, 1), pas: clamp(q + r() + (i > 4 && i < 9 ? .06 : 0), .3, 1), sho: clamp(q + r() + att, .25, 1),
        dri: clamp(q + r() + att, .25, 1), tac: clamp(q + r() + def, .25, 1), air: clamp(q + r() + (role === 'CB' || role === 'CF' ? .1 : 0), .25, 1),
        foot: this.rnd() < .22 ? -1 : 1, str: clamp(q + r() + def, .25, 1), stam: 1, fit: 1, noTouch: 0, tackCd: 0, thinkT: 0, runT: 0, yellow: 0, off: false, kick: null, dx: 0, dz: 0, reactT: 0,
        sx: 0, sz: 0, jump: 0, hold: 0, touch: 0, quick: false, cut: 0, lean: 0, side: 1, press: false, trap: 0, kk: '', wx: 0, wz: 0, runZ: 0, offT: 0, offX: 0, offZ: 0, kpow: 0, bal: 1, gotBall: false, hitMan: false, setThrow: false, footed: false, wall: false, close: false   // all fields up front keeps the engine fast
      });
      fit(this.players[this.players.length - 1], T);
    });
    for (const tm of [0, 1]) this.setForm(tm, (o.forms || [0, 0])[tm]);
    // one set of controls for each side: the man in control, the kick being charged, a kick asked for early, the last buttons
    this.me = [0, 1].map(tm => ({ ctrl: this.hum[tm] ? this.players[tm * 11 + 9] : null, charge: null, buffer: null, prevIn: {}, tried: [], lastQ: -9, swCd: 0, idle: 0 }));
    this.pass = null; this.offs = []; this.traj = []; this.chase = [null, null];
    this.possTeam = 0; this.tick = 0; this.firstKick = 0;
    this.setPiece('kickoff', 0, 0, 0);
  }
  rnd() { let t = this.seed = (this.seed + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }
  emit(type, data) { this.events.push({ type, ...data }); }
  squad(tm) { return this.players.filter(p => p.team === tm && !p.off); }
  all() { return this.players.filter(p => !p.off); }
  // view = the side sitting at this screen. In a one-player match that is always side 0.
  get human() { return this.hum[0] || this.hum[1]; }
  set human(v) { this.hum = [!!v, false]; }
  get ctrl() { return this.me[this.view].ctrl; }
  get charge() { return this.me[this.view].charge; }
  cpu(tm) { return this.human && !this.hum[tm]; }     // a computer side facing a person plays to the chosen difficulty
  isHuman(p) { return p === this.me[p.team].ctrl; }
  dropKicks() { for (const m of this.me) m.charge = m.buffer = null; }
  gkOf(tm) { return this.players[tm * 11]; }
  own(tm, x) { return x * this.dir[tm]; }            // x in a team's own frame: + is towards the goal it attacks
  minute() { return Math.floor(this.clock / 60) + 1; }
  setState(p, st, d, side) { p.st = st; p.stT = 0; p.stD = d; if (side) p.side = side; }

  // ---------- main step ----------
  step(dt, inp, inp2) {   // inp = side 0's buttons, inp2 = side 1's when a second person plays
    this.t += dt; this.tick++;
    for (const p of this.players) { p.ox = p.x; p.oz = p.z; p.oy = p.y; }
    const b = this.ball; b.ox = b.x; b.oy = b.y; b.oz = b.z;
    if (this.phase === 'half' || this.phase === 'full') return;
    if (this.phase === 'play') this.clock += dt * 2700 / this.halfSec;
    if (this.phase === 'play') { const tm = b.owner ? b.owner.team : this.possTeam; this.stats[tm].poss += dt; }
    if ((this.tick % 4 === 0 && !b.owner) || !this.traj.length) this.predict();
    this.analyse();
    const ins = [inp || {}, inp2 || {}]; for (const tm of [0, 1]) if (this.hum[tm]) this.handleInput(tm, ins[tm], dt);
    for (const p of this.players) if (!p.off) this.updatePlayer(p, dt, ins[p.team]);
    this.collide();
    this.updateBall(dt);
    if (this.phase === 'play') { this.contacts(dt); if (this.phase === 'play') this.bounds(); if (this.phase === 'play') this.checkTime(); }
    else if (this.phase === 'set') { this.sp.t += dt; this.updateSet(dt, ins[this.sp.team]); }
    else if (this.phase === 'dead' || this.phase === 'goal') { this.wait -= dt; if (this.wait <= 0 && !this.remote) this.next(); }
  }
  checkTime() {
    const end = this.half * 2700 + this.added * 60, b = this.ball;
    if (this.clock < end || this.remote) return;
    const hot = Math.abs(b.x) > 28 && this.clock < end + 60;
    if (hot) return;
    this.emit('whistle', { n: this.half === 1 ? 2 : 3 }); this.dropKicks();
    this.phase = this.half === 1 ? 'half' : 'full'; this.emit(this.phase, {});
  }
  secondHalf() {
    this.half = 2; this.clock = 2700; this.added = 2 + Math.floor(this.rnd() * 3); this.dir = [-1, 1];
    for (const p of this.players) p.fit = p.stam = Math.min(1, p.fit + .07);
    this.setPiece('kickoff', 1, 0, 0);
  }

  // ---------- ball prediction ----------
  predict() {   // the same steps the ball itself will take, so what players read is what happens
    const b = this.ball, tr = this.traj = [], s = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, curl: b.curl, roll: b.roll || 0 };
    for (let i = 0; i < 64; i++) { tr.push({ x: s.x, y: s.y, z: s.z, t: i * .05 }); for (let k = 0; k < 3; k++) BallMotion.step(s, 1 / 60); }
  }
  // every kick, touch and rebound sets the ball off through here
  hit(vx, vy, vz, roll = 0, curl = 0) { const b = this.ball; b.vx = vx; b.vy = vy; b.vz = vz; b.roll = roll; b.curl = curl; }
  // launch speed that carries the ball to (tx, h, tz) in T seconds, allowing for drag, spin and curl
  solve(tx, h, tz, T, curl, roll = 0) {
    const b = this.ball, v = [(tx - b.x) / T, (h - b.y) / T + PHYS.gravity * T / 2, (tz - b.z) / T], n = Math.max(6, Math.round(T * 60)), dt = T / n;
    for (let i = 0; i < 5; i++) {
      const s = { x: b.x, y: 1000 + b.y, z: b.z, vx: v[0], vy: v[1], vz: v[2], curl, roll }; for (let j = 0; j < n; j++) BallMotion.step(s, dt);
      v[0] += (tx - s.x) / T; v[1] += (h + 1000 - s.y) / T; v[2] += (tz - s.z) / T;
    } return v;
  }
  top(p, sprint) {
    const L = this.cpu(p.team) ? this.level.speed : 1;
    return (sprint ? (PHYS.sprintBase + PHYS.sprintSkill * p.spd) * (.86 + .14 * p.stam) : PHYS.jog) * L * (p === this.ball.owner && !(p.gk && !p.footed) ? PHYS.withBall : 1);
  }
  interceptTime(p) {
    const s = this.top(p, true) * .93, reach = p.gk ? 1 : .6;
    for (const q of this.traj) { if (q.y > (p.gk ? 2.5 : this.pass && this.pass.loft && Math.abs(q.x) > 34 ? 2.25 : 1.5)) continue; if (hyp(q.x - p.x, q.z - p.z) - reach <= s * Math.max(0, q.t - .12)) return q; }
    const q = this.traj[this.traj.length - 1]; return { x: q.x, y: q.y, z: q.z, t: 3 + hyp(q.x - p.x, q.z - p.z) / s };
  }
  inBox(tm, x, z, m = 0) { return -this.own(tm, x) > HL - 16.5 - m && Math.abs(x) <= HL + .5 && Math.abs(z) < 20.15 + m; }   // tm's own box

  // ---------- team analysis ----------
  analyse() {
    const b = this.ball; this.lineOf = [0, 0]; this.near = [[], []];
    if (b.owner) this.possTeam = b.owner.team; else if (this.pass) this.possTeam = this.pass.team;
    for (let tm = 0; tm < 2; tm++) {
      const sq = this.squad(tm);
      const xs = sq.map(p => this.own(1 - tm, p.x)).sort((a, c) => c - a);   // depth of tm's defenders, seen by the attackers
      this.lineOf[1 - tm] = Math.max(xs[1] ?? 40, this.own(1 - tm, b.x), 0);
      const list = [];
      for (const p of sq) {
        if (b.owner) { const px = b.x - this.dir[tm] * 1.2; list.push({ p, t: hyp(px - p.x, b.z - p.z) / this.top(p, true), q: b }); }
        else { const q = this.interceptTime(p); if (p.gk && !this.inBox(tm, q.x, q.z)) continue; list.push({ p, t: q.t, q }); }
      }
      list.sort((a, c) => a.t - c.t); this.near[tm] = list;
      let c = list.find(e => !e.p.gk) || null;
      if (!b.owner && this.pass && this.pass.team === tm) { const e = list.find(e => e.p === this.pass.to); if (e && c && e.t < c.t + .7) c = e; }
      this.chase[tm] = c;
    }
  }
  spot(p) {   // where a player wants to be when not involved
    const tm = p.team, b = this.ball, bu = clamp((this.own(tm, b.x) + HL) / 105, 0, 1), poss = this.possTeam === tm;
    let u, w;
    if (poss) { u = p.u * .66 + bu * .44 - .03; w = p.w * .9 + b.z / HW * .16; }
    else { u = p.u * .52 + bu * .46 - .04; w = p.w * .62 + b.z / HW * .34; if (p.i < 5) u = Math.min(u, Math.max(.1, bu - .06)); }
    if (p.i > 0 && p.i < 5) u = clamp(u, .085, .62);
    let x = clamp(u, .06, .93) * 105 - HL, z = clamp(w, -.93, .93) * HW;
    if (poss && p.i >= 5) x = Math.min(x, this.lineOf[tm] - .8);
    return { x: x * this.dir[tm], z };
  }

  // ---------- human control ----------
  attackMode(tm = this.view) { const b = this.ball; if (this.phase === 'set') return this.sp.team === tm; if (b.owner) return b.owner.team === tm; return !this.pass || this.pass.team === tm || !this.pass.to; }
  handleInput(tm, inp, dt) {
    const me = this.me[tm], prev = me.prevIn, edge = k => inp[k] && !prev[k], b = this.ball;
    if (this.phase === 'set' && this.sp.team === tm) me.ctrl = this.sp.taker;
    else if (this.phase === 'play') {
      if (b.owner && b.owner.team === tm && !b.owner.gk) me.ctrl = b.owner;
      if (edge('switch') && !(b.owner && b.owner.team === tm) && this.t - (me.autoT ?? -9) > .35) {   // the game has only just moved you: this press wanted the same thing
        const l = this.defenders(tm), again = this.t - (me.lastQ ?? -9) < 1.2; me.tried = again ? [...me.tried, me.ctrl] : [me.ctrl]; let n = l.slice(0, 4).find(e => !me.tried.includes(e.p)); if (!n) { me.tried = [me.ctrl]; n = l.find(e => e.p !== me.ctrl); }   // tapping again walks through the nearest four
        if (n) me.ctrl = n.p; me.lastQ = this.t; me.swCd = 2;
      } else { me.swCd = Math.max(0, (me.swCd || 0) - dt); this.keepUseful(tm, dt, this.replan === tm); if (this.replan === tm) this.replan = -1; }
      if (me.ctrl.off || (me.ctrl.gk && b.owner !== me.ctrl)) me.ctrl = (this.near[tm].find(e => !e.p.gk) || { p: this.players[tm * 11 + 9] }).p;
    }
    const kinds = ['pass', 'through', 'loft', 'shoot'];
    if ((this.phase === 'play' || this.phase === 'set') && this.attackMode(tm)) {
      const keeper = this.gkOf(tm) === b.owner;
      for (const k of kinds) if (edge(k) && !me.charge) { me.charge = { k, t: 0 }; me.ctrlKeeper = keeper; }
    }
    if (me.charge) {
      me.charge.t += dt; const full = me.charge.k === 'shoot' ? PHYS.chargeShot : PHYS.chargePass;
      if (!inp[me.charge.k] || me.charge.t >= full) {
        const c = me.charge, pw = clamp((c.t - .05) / (full - .05), 0, 1), cmd = { k: c.k, pw, mx: inp.ax ?? inp.mx ?? 0, mz: inp.az ?? inp.mz ?? 0, exp: this.t + .9 }; me.charge = null;
        if (this.phase === 'set' && this.sp.team === tm) this.takeSet(cmd);
        else if (b.owner && b.owner.team === tm) this.startKick(b.owner, cmd);
        else if (this.attackMode(tm)) me.buffer = cmd;
      } else if (this.phase === 'play' && !this.attackMode(tm)) me.charge = null;
    }
    if (me.buffer && this.t > me.buffer.exp) me.buffer = null;
    if (this.phase === 'play' && edge('loft') && !this.attackMode(tm) && me.ctrl.st === 'run') {
      const c = me.ctrl, tx = b.x + b.vx * .25 - c.x, tz = b.z + b.vz * .25 - c.z, mv = hyp(inp.mx || 0, inp.mz || 0) > .3;
      const a = mv ? Math.atan2(inp.mz, inp.mx) : Math.atan2(tz, tx); this.slide(c, Math.abs(angDiff(a, Math.atan2(tz, tx))) < .7 ? Math.atan2(tz, tx) : a);
    }
    me.prevIn = { ...inp };
  }
  slide(p, a) { p.h = a; p.vx = Math.cos(a) * 9; p.vz = Math.sin(a) * 9; p.gotBall = false; p.hitMan = false; this.setState(p, 'slide', .95); this.emit('slide', {}); }

  // ---------- players ----------
  steer(p, tvx, tvz, dt, boost = 0) {
    const b = this.ball, want = hyp(tvx, tvz); p.wx = tvx; p.wz = tvz; let top = want;
    if (b.owner === p && this.phase === 'play' && b.y < .9 && !(p.gk && !p.footed)) {   // turning or stopping with the ball out of reach: go and get it first, then cut
      const dx = b.x + b.vx * .12 - p.x, dz = b.z + b.vz * .12 - p.z, d = hyp(dx, dz), far = hyp(b.x - p.x, b.z - p.z);
      if (far > PHYS.reach && (want <= 1 || (dx * tvx + dz * tvz) / (d * want || 1) < .8)) { const v = Math.max(want, this.top(p, true)); tvx = dx / d * v; tvz = dz / d * v; top = v; }
    }
    if (boost) { let ax = tvx - p.vx, az = tvz - p.vz; const l = hyp(ax, az), m = boost * dt; if (l > m) { ax *= m / l; az *= m / l; } p.vx += ax; p.vz += az; return; }   // a keeper's side-steps
    RunMotion.step(p, tvx, tvz, dt, top);
  }
  goTo(p, x, z, sprint, dt, stop = .25) {
    const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d < stop) { this.steer(p, 0, 0, dt); return d; }
    const v = Math.min(this.top(p, sprint), d * 2.6 + .4); this.steer(p, dx / d * v, dz / d * v, dt); p.spr = sprint && d > 3; return d;
  }
  updatePlayer(p, dt, inp) {
    const b = this.ball; p.noTouch = Math.max(0, p.noTouch - dt); p.tackCd = Math.max(0, p.tackCd - dt); p.trap = Math.max(0, p.trap - dt); p.jab = Math.max(0, (p.jab || 0) - dt); p.shield = Math.max(0, (p.shield || 0) - dt * 4); p.lean = Math.max(0, p.lean - dt * 5); p.bal = Math.min(1, p.bal + PHYS.balanceBack * dt * (p.lean > 0 ? 0 : 1)); p.stT += dt; p.spr = false;
    if (p.st !== 'run') {
      if (p.st === 'slide') { const k = Math.exp(-2.6 * dt); p.vx *= k; p.vz *= k; if (this.phase === 'play' && p.stT < .6) this.slideHit(p); }
      else if (p.st === 'dive') { const k = Math.exp((p.stT > .55 ? -7 : -.4) * dt); p.vx *= k; p.vz *= k; }
      else if (p.st === 'smother') { const k = Math.exp(-3 * dt); p.vx *= k; p.vz *= k; if (this.phase === 'play' && p.stT < .5) this.smotherHit(p); }
      else if (p.st === 'head') { p.vx *= .985; p.vz *= .985; }
      else if (p.st === 'kick' || p.st === 'throw') { p.vx *= .96; p.vz *= .96; }
      else { const k = Math.exp(-6 * dt); p.vx *= k; p.vz *= k; }
      if (p.stD && p.stT >= p.stD) { p.wall = false; const down = p.st === 'slide' || p.st === 'dive' || p.st === 'fall' || p.st === 'smother'; if (down && !(p === b.owner && p.gk && p.st !== 'dive')) this.setState(p, 'getup', .3); else this.setState(p, 'run', 0); }
    }
    p.y = p.st === 'head' ? Math.max(0, 1.0 * Math.sin(Math.min(1, p.stT / .6) * Math.PI)) * p.jump : p.st === 'dive' ? Math.sin(Math.min(1, p.stT / .6) * Math.PI) * p.jump : 0;
    if (p.kick) { p.kick.t -= dt; const far = b.owner === p && !(p.gk && !p.footed) && hyp(b.x - p.x, b.z - p.z) > 1.2; if (b.owner !== p && this.phase === 'play') p.kick = null; else if (far && p.kick.t <= 0 && p.kick.t > -.45) { p.vx += (b.x - p.x) * 14 * dt; p.vz += (b.z - p.z) * 14 * dt; p.stT = Math.min(p.stT, .1); } else if (p.kick.t <= 0) { const k = p.kick; p.kick = null; this.execute(p, k); } }
    if (p.st === 'run') {
      if (this.phase === 'set') this.moveSet(p, dt, inp);
      else if (this.phase === 'goal') this.celebrate(p, dt);
      else if (this.phase === 'dead') this.steer(p, 0, 0, dt, 6);
      else if (p.gk) this.keeper(p, dt);
      else if (this.isHuman(p)) this.humanMove(p, dt, inp);
      else if (b.owner === p) this.carrier(p, dt);
      else this.offBall(p, dt);
    }
    if (p === b.owner && !(p.gk && !p.footed) && p.st === 'run') { const dx = b.x - p.x, dz = b.z - p.z, v = hyp(p.vx, p.vz) || 1, f = Math.max(0, (dx * p.vx + dz * p.vz) / v), sx = dx - p.vx / v * f, sz = dz - p.vz / v * f; if (hyp(sx, sz) > .3) { p.vx += sx * 9 * dt; p.vz += sz * 9 * dt; } } const s = hyp(p.vx, p.vz);
    p.x += p.vx * dt; p.z += p.vz * dt; p.x = clamp(p.x, -HL - 3.5, HL + 3.5); p.z = clamp(p.z, -HW - 3, HW + 3);
    if (p.st === 'run' || p.st === 'kick') {
      let want = null; const def = this.phase === 'play' && b.owner && b.owner.team !== p.team && !p.gk;
      // off the ball and not running hard: keep the chest to the ball and side-step or back-pedal, defenders up to a jog, team-mates only at a walk
      p.watch = this.phase === 'play' && b.owner !== p && !p.spr && !(this.chase[p.team] && !b.owner && this.chase[p.team].p === p) && s < (def ? 4.4 : 2.2) + (p.watch ? .6 : 0) && hyp(b.x - p.x, b.z - p.z) > 1; p.ready = !!def && p.watch && hyp(b.x - p.x, b.z - p.z) < 22;
      if (s > 1.2 && !p.watch) want = Math.atan2(p.vz, p.vx); else if (b.owner !== p && this.phase !== 'goal') want = Math.atan2(b.z - p.z, b.x - p.x);
      if (want !== null && p.st === 'run') { const w = p.watch ? 8 : 11; p.h += clamp(angDiff(want, p.h), -w * dt, w * dt); }
    }
    p.phase += s * dt * lerp(2.5, 1.6, clamp((s - 2) / 5.5, 0, 1)) * (.93 + (p.id * 7 % 11) * .014);   // short steps at a jog, long ones at a sprint
    // two kinds of tired: legs that recover after a sprint, and a match that wears everyone down and only half-time or a change can mend
    if (this.phase === 'play') p.fit = Math.max(.35, p.fit - s * s * dt * .0115 / this.halfSec);
    p.stam = p.spr && s > 6 ? Math.max(.2, p.stam - .032 * dt) : Math.min(p.fit, p.stam + .024 * dt);
  }
  humanMove(p, dt, inp) {
    const b = this.ball, mx = inp.mx || 0, mz = inp.mz || 0, m = Math.min(1, hyp(mx, mz)), mine = b.owner === p, tm = p.team;
    let auto = false;
    if (!mine && !this.attackMode(tm) && inp.pass && b.owner) { // close down
      const o = b.owner, g = -this.dir[tm] * HL, d = hyp(o.x - p.x, o.z - p.z), k = clamp(d * .12, 0, 1);
      const ux = g - o.x, uz = -o.z, ul = hyp(ux, uz) || 1;
      this.goTo(p, b.x + o.vx * k * .6 + ux / ul * .5, b.z + o.vz * k * .6 + uz / ul * .5, true, dt, .1); this.tryTackle(p, 1.12); return;
    }
    if (!mine && !b.owner && this.near[tm].length) {
      const e = this.near[tm].find(e => e.p === p), incoming = (this.pass && this.pass.to === p) || (this.chase[tm] && this.chase[tm].p === p);
      if (e && incoming && (m < .3 || (this.pass && this.pass.to === p))) {
        const v = hyp(e.q.x - p.x, e.q.z - p.z); auto = true;
        if (m < .3) this.goTo(p, e.q.x, e.q.z, v > 2, dt, .1);
        else { const dx = (e.q.x - p.x) / (v || 1), dz = (e.q.z - p.z) / (v || 1), sp = this.top(p, true) * Math.min(1, v / 1.5 + .2); this.steer(p, (dx * .72 + mx / m * .28) * sp, (dz * .72 + mz / m * .28) * sp, dt); }
      }
    }
    if (!auto) {
      p.close = mine && !!inp.close && !inp.sprint; const sp = (p.close ? PHYS.closeSpeed : this.top(p, inp.sprint)) * m * (mine && this.me[tm].charge ? .85 : 1); p.spr = !!inp.sprint && m > .3;
      if (m > .15) this.steer(p, mx / (hyp(mx, mz) || 1) * sp, mz / (hyp(mx, mz) || 1) * sp, dt); else this.steer(p, 0, 0, dt);
    }
    if (!mine) this.tryTackle(p, .8);
  }
  offBall(p, dt) {
    const b = this.ball, tm = p.team, c = this.chase[tm], ai = !this.hum[tm], L = ai && this.human ? this.level : LEVELS[1];
    if (!b.owner) {
      const cp = c && c.p === p, second = this.near[tm].filter(e => !e.p.gk)[0];
      const ln = this.pass && this.pass.loft && this.pass.team === tm && c && this.own(tm, c.q.x) > 34 && p.i >= 5 ? c.q : null;   // attack the cross: near post, far post, edge
      if (ln && !cp && hyp(ln.x - p.x, ln.z - p.z) < 10) { const o = p.i % 3 - 1; this.goTo(p, ln.x - this.dir[tm] * (.6 + Math.abs(o)), ln.z + o * 1.7, true, dt, .1); return; }
      if (cp || (second && second.p === p && second.t < c.t - .1)) {
        const oppPass = this.pass && this.pass.team !== tm && this.pass.age < .12 + L.think * .6 + (this.pass.loft && this.inBox(tm, c.q.x, c.q.z) ? CROSS.late : 0);
        if (!oppPass) { const e = cp ? c : second; this.goTo(p, e.q.x, e.q.z, true, dt, .1); return; }
      }
    } else if (b.owner.team !== tm) {
      const o = b.owner, list = this.near[tm].filter(e => !e.p.gk && !this.isHuman(e.p)), me = this.me[tm], userPress = !ai && me.prevIn.shoot;
      const first = list[0] && list[0].p === p, g = -this.dir[tm] * HL;
      const active = ai ? first : first && (userPress || (hyp(me.ctrl.x - b.x, me.ctrl.z - b.z) > 9 && this.own(tm, b.x) < -8));
      if (active && !o.gk) {
        const ux = g - o.x, uz = -o.z, ul = hyp(ux, uz) || 1, d = hyp(p.x - b.x, p.z - b.z);
        const hold = ai ? lerp(2.6, .9, L.press) : userPress ? .3 : 1.8, off = d > 5 ? 2.2 : (this.tick % 240 < 150 * L.press ? .35 : hold);
        this.goTo(p, b.x + o.vx * .35 + ux / ul * off, b.z + o.vz * .35 + uz / ul * off, d > 2.5 || hyp(o.vx, o.vz) > 5, dt, .15);
        this.tryTackle(p, ai ? L.tackle : userPress ? .9 : .6);
        if (ai && d < 2.6 && d > 1.4 && p.tackCd <= 0 && this.rnd() < dt * .05 * L.press && !this.inBox(tm, b.x, b.z, 2)) { p.tackCd = 2; this.slide(p, Math.atan2(b.z + o.vz * .3 - p.z, b.x + o.vx * .3 - p.x)); }
        return;
      }
    }
    const s = this.spot(p); let { x, z } = s, sprint = false;
    if (this.possTeam !== tm) {      // mark whoever is loose in our zone
      if (p.i < 9) {
        let best = null, bd = 13; for (const q of this.players) if (q.team !== tm && !q.off && !q.gk && q !== b.owner) { const d = hyp(q.x - x, q.z - z); if (d < bd && this.own(tm, q.x) < 6) { bd = d; best = q; } }
        if (best) { const g = -this.dir[tm] * HL, dx = g - best.x, dz = -best.z, l = hyp(dx, dz) || 1, k = this.inBox(tm, b.x, b.z, 12) ? .62 : .32; const kx = p.i < 5 && !this.inBox(tm, b.x, b.z, 8) ? .12 : k; x = lerp(x, best.x + dx / l * 1.6, kx); z = lerp(z, best.z + dz / l * 1.6, k); }
      }
      if (this.own(tm, p.x) > this.own(tm, x) + 8) sprint = true;
    } else {
      p.runT -= dt;
      if (p.i >= 5 && p.runT < -3 && this.rnd() < dt * (p.role === 'CF' ? .8 : .4) && b.owner && b.owner.team === tm) { p.runT = 1.5 + this.rnd() * 1.4; p.runZ = clamp(p.z + (this.rnd() - .5) * 12, -28, 28); }
      if (p.runT > 0 && this.own(tm, p.x) < this.lineOf[tm] - .3) { x = this.dir[tm] * Math.min(this.lineOf[tm] - .2, this.own(tm, p.x) + 12); z = p.runZ; sprint = true; }
      else if (this.own(tm, b.x) > 24 && Math.abs(b.z) > 11 && (p.i >= 9 || (p.i === 5 && b.z < 0) || (p.i === 8 && b.z > 0) || p.i === 7)) {
        const pts = { 9: [8, 3], 10: [6.5, -3], 7: [16, -4], 5: [10, 8], 8: [10, -8] }[p.i]; x = this.dir[tm] * Math.min(HL - pts[0], Math.max(this.lineOf[tm] - .4, HL - 17)); z = pts[1]; sprint = hyp(x - p.x, z - p.z) > 4;
        const go = b.owner && b.owner.kick && b.owner.kick.k === 'loft';   // hang back a stride, then burst across the marker as the crosser's leg swings
        if (go) { x += this.dir[tm] * 5; z -= Math.sign(pts[1]) * 1.5; sprint = true; } else if (p.i >= 9) x -= this.dir[tm] * CROSS.back;
      }
      else if (this.own(tm, b.x) > 18 && p.i >= 7 && p.runT <= 0) { // ball central near the box: strikers sit on the last man's shoulder, others fill in behind
        const pts = { 9: [0, 5], 10: [0, -5], 7: [9, 1], 8: [4, -13] }[p.i]; if (pts) { x = this.dir[tm] * (Math.max(this.lineOf[tm] - .5, 30) - pts[0]); z = pts[1] + b.z * .25; sprint = hyp(x - p.x, z - p.z) > 5; }
      }
      const o = b.owner;                 // the two nearest team-mates offer a short pass into open grass
      if (o && o.team === tm && o !== p && p.runT <= 0 && p.i > 0) {
        const mine = hyp(p.x - o.x, p.z - o.z); let closer = 0; for (const q of this.players) if (q.team === tm && q !== p && q !== o && !q.gk && !q.off && hyp(q.x - o.x, q.z - o.z) < mine) closer++;
        if (closer < 2 && mine < 26 && !(p.i >= 9 && this.own(tm, b.x) > 18)) {
          if (!(p.offT > this.t)) { p.offT = this.t + .45; let bv = -9; for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 3.6, r = 12, X = o.x + this.dir[tm] * Math.cos(a) * r, Z = o.z + Math.sin(a) * r; if (Math.abs(Z) > HW - 2 || Math.abs(X) > HL - 3 || this.own(tm, X) > this.lineOf[tm] - .5) continue; const v = Math.min(this.space(tm, X, Z), 7) * .16 - this.laneRisk(tm, o.x, o.z, X, Z) + Math.cos(a) * .25 - hyp(X - p.x, Z - p.z) * .05; if (v > bv) { bv = v; p.offX = X; p.offZ = Z; } } if (bv === -9) { p.offX = x; p.offZ = z; } }
          x = p.offX; z = p.offZ; sprint = hyp(x - p.x, z - p.z) > 6;
        }
      }
      let cx = 0, cz = 0; for (const q of this.players) if (q.team !== tm && !q.off) { const dx = p.x - q.x, dz = p.z - q.z, d = hyp(dx, dz); if (d < 4 && d > .1) { cx += dx / d * (4 - d) * .5; cz += dz / d * (4 - d) * .5; } } x += cx; z += cz;
    }
    const d = hyp(x - p.x, z - p.z); this.goTo(p, x, z, sprint || d > 14, dt, .8);
  }

  // ---------- computer on the ball ----------
  laneRisk(tm, x0, z0, x1, z1, speed = 14) {
    const dx = x1 - x0, dz = z1 - z0, l = hyp(dx, dz) || 1; let r = 0;
    for (const q of this.players) if (q.team !== tm && !q.off) {
      const s = ((q.x - x0) * dx + (q.z - z0) * dz) / l; if (s < 1 || s > l + 1) continue;
      const d = Math.abs((q.x - x0) * dz - (q.z - z0) * dx) / l, can = .8 + (s / speed) * 4.2; if (d < can) r = Math.max(r, 1 - d / can * .8);
    } return r;
  }
  space(tm, x, z) { let m = 99; for (const q of this.players) if (q.team !== tm && !q.off) m = Math.min(m, hyp(q.x - x, q.z - z)); return m; }
  carrier(p, dt) {
    const tm = p.team, L = this.cpu(tm) ? this.level : LEVELS[1], d = this.dir[tm], gx = d * HL, ox = this.own(tm, p.x), press = this.space(tm, p.x, p.z);
    p.thinkT -= dt;
    if (p.thinkT <= 0 && !p.kick) {
      p.thinkT = L.think * (.7 + this.rnd() * .6);
      const gd = hyp(gx - p.x, p.z), ang = Math.abs(Math.atan2(p.z, gx - p.x) * 1);
      let shot = -1;
      if (gd < 27 && Math.abs(p.z) < 22) { shot = 2.3 - gd / 17.5 - Math.max(0, ang - .75) * .8 - this.laneRisk(tm, p.x, p.z, gx, clamp(p.z, -2, 2), 24) * .35 + (p.sho - .7) * .4; if (gd < 12) shot += .35; }
      if (shot > .02 + this.rnd() * .36) { this.startKick(p, { k: 'shoot', pw: clamp(.42 + gd / 60 + this.gauss() * .13 * L.err, .2, .95), ai: true, aim: (this.rnd() < .5 ? -1 : 1) * (1.6 + this.rnd() * 1.7), mx: d, mz: 0 }); return; }
      const inBoxMates = ox > 26 && Math.abs(p.z) > 13 ? this.squad(tm).filter(q => q !== p && this.own(tm, q.x) > HL - 19 && Math.abs(q.z) < 12).length : 0; if (ox > 26 && Math.abs(p.z) > 13 && inBoxMates && this.rnd() < .4 + inBoxMates * .22) { this.startKick(p, { k: 'loft', pw: .5, ai: true, mx: d, mz: 0 }); return; }
      if (ox < -30 && press < 2.2 && this.rnd() < .45) { this.startKick(p, { k: 'loft', pw: .9, ai: true, mx: d, mz: p.z > 0 ? .5 : -.5 }); return; }
      let best = null, bs = -9;
      for (const q of this.squad(tm)) {
        if (q === p) continue; const dx = q.x - p.x, dz = q.z - p.z, D = hyp(dx, dz); if (D < 5 || D > 38) continue;
        const offs = this.own(tm, q.x) > this.lineOf[tm] + .2 && this.own(tm, q.x) > 0; if (offs) continue;
        const risk = this.laneRisk(tm, p.x, p.z, q.x + q.vx * .6, q.z + q.vz * .6), sp = Math.min(this.space(tm, q.x, q.z), 9);
        let sc = (this.own(tm, q.x) - ox) * .042 + sp * .085 - risk * 1.7 - D * .006 + (ox > -5 && Math.abs(q.z) > 17 && sp > 4 ? .45 : 0) + (this.own(tm, q.x) > HL - 20 && Math.abs(q.z) < 14 && sp > 1.6 ? .75 : 0) - (q.gk ? .9 : 0) + this.rnd() * .3, k = 'pass';
        const room = HL - this.own(tm, q.x); if (q.runT > 0 && ox > -20 && room > 17 && risk < .45) { sc += .55; k = 'through'; } else if (risk > .5 && D > 20 && sp > 5) { sc += .75; k = 'loft'; }
        if (sc > bs) { bs = sc; best = { q, k }; }
      }
      const need = press < 1.8 ? -.05 : press < 3.5 ? .35 : .75;
      if (best && bs > need) { this.startKick(p, { k: best.k, pw: .4, ai: true, to: best.q, mx: 0, mz: 0 }); return; }
      let ba = 0, bv = -9;                       // dribble towards the most open direction
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), X = p.x + cx * 5, Z = p.z + cz * 5;
        if (Math.abs(X) > HL - 1 || Math.abs(Z) > HW - 3) continue;
        const tz = Math.abs(p.z) > 14 && ox < 38 ? p.z : 0, gl = hyp(gx - p.x, tz - p.z) || 1, f = (cx * (gx - p.x) + cz * (tz - p.z)) / gl; let v = f * (ox > 20 ? 1.45 : .95) + Math.min(this.space(tm, X, Z), 6) * .16 + Math.min(this.space(tm, p.x + cx * 2.2, p.z + cz * 2.2), 3) * .16 + (Math.abs(angDiff(a, p.h)) < .8 ? .15 : 0);
        if (v > bv) { bv = v; ba = a; }
      }
      p.dx = Math.cos(ba); p.dz = Math.sin(ba);
    }
    const spr = press > 3 || this.space(tm, p.x + p.dx * 5, p.z + p.dz * 5) > 4, v = this.top(p, spr) * .97; p.spr = spr; this.steer(p, p.dx * v, p.dz * v, dt);
  }

  // ---------- goalkeepers ----------
  keeper(p, dt) {
    const b = this.ball, tm = p.team, d = this.dir[tm], gx = -d * HL, skill = (.55 + p.tac * .4) * (this.cpu(tm) ? this.level.gk : 1);
    if (b.owner === p) {
      p.hold = (p.hold || 0) + dt; const user = this.hum[tm], btn = this.me[tm].prevIn, mx = btn.mx || 0, mz = btn.mz || 0;
      if (user && hyp(mx, mz) > .3 && p.hold > .4) { const s = 4; this.steer(p, mx * s, mz * s, dt); if (!this.inBox(tm, p.x + p.vx * .3, p.z + p.vz * .3, -1)) { p.vx = p.vz = 0; } }
      else { this.goTo(p, gx + d * 11, clamp(p.z, -7, 7), false, dt, .3); if (hyp(p.vx, p.vz) < 1) p.h += clamp(angDiff(d > 0 ? 0 : Math.PI, p.h), -6 * dt, 6 * dt); }
      if (p.kick) return;
      if (p.hold > (user ? 6 : 1.7)) { let to = null, bs = 0; for (const q of this.squad(tm)) if (!q.gk) { const D = hyp(q.x - p.x, q.z - p.z), s = this.space(tm, q.x, q.z) * (D < 32 ? 1 : .2) * (1 - this.laneRisk(tm, p.x, p.z, q.x, q.z)); if (s > bs) { bs = s; to = q; } }
        this.startKick(p, bs > 5 && this.rnd() < .6 ? { k: 'pass', pw: .4, ai: true, to, mx: d, mz: 0 } : { k: 'loft', pw: .8, ai: true, mx: d, mz: this.gauss() }); } return;
    }
    p.hold = 0;
    if (!b.owner) {
      const inc = -d * b.vx > 5;   // moving at our goal
      if (inc) {
        let hit = null; for (const q of this.traj) if ((q.x - p.x) * d <= .25) { hit = q; break; }
        let end = null; for (const q of this.traj) if ((q.x - gx) * d <= 0) { end = q; break; }
        if (hit && end && Math.abs(end.z) < GW + .9 && end.y < GH + .6) {
          p.reactT += dt; const react = lerp(.4, .28, skill);
          if (p.reactT > react) {
            const dz = hit.z - p.z, need = Math.abs(dz), tl = Math.max(.05, hit.t);
            if (need < .75 || (tl > .75 && need / tl < 4.5)) { this.steer(p, 0, clamp(dz * 6, -6, 6), dt, 32); if (hit.y > 1.9 && tl < .3) { p.jump = .55; this.setState(p, 'head', .6); } }
            else if (tl < Math.max(.34, Math.min(.6, (need - .7) / 5.2))) {   // launch as late as the distance allows
              const sp = clamp((need - .7) / tl, 2, 3.6 + skill * 2); p.vz = Math.sign(dz) * sp; p.vx = d * .6; p.jump = clamp((hit.y - .9) * .75, .12, 1.0); p.h = d > 0 ? 0 : Math.PI; this.setState(p, 'dive', .95, Math.sign(dz) * d); }
            else this.steer(p, 0, Math.sign(dz) * 5.5, dt, 25);
          } else this.steer(p, 0, 0, dt);
          return;
        }
      }
      p.reactT = 0;
      const me = this.near[tm].find(e => e.p === p), opp = this.near[1 - tm][0], mate = this.near[tm].find(e => e.p !== p);
      const air = this.pass && this.pass.loft && this.pass.team !== tm, reachable = !air || (HL - Math.abs(me ? me.q.x : 0) < 6.2 && Math.abs(me ? me.q.z : 0) < 7.5);   // stay home unless the cross is really his
      if (me && reachable && this.inBox(tm, me.q.x, me.q.z, -1) && me.t < (opp ? opp.t : 9) + (this.pass && this.pass.loft ? -.25 : .12) && (!mate || me.t < mate.t + .3 || !opp || opp.t < 1.2)) { this.goTo(p, me.q.x, me.q.z, true, dt, .1); return; }
    } else p.reactT = 0;
    const o = b.owner, bd = hyp(b.x - gx, b.z), rushKey = this.hum[tm] && this.me[tm].prevIn.through && !this.attackMode(tm);
    if (o && o.team !== tm) {
      const closest = Math.min(...this.near[tm].filter(e => !e.p.gk).map(e => hyp(e.p.x - b.x, e.p.z - b.z)));
      if ((bd < 17 && closest > 2.6 && Math.abs(b.z) < 13) || (rushKey && bd < 34) || (bd < 7 && this.inBox(tm, b.x, b.z))) { const q = hyp(b.x - p.x, b.z - p.z); if (q < 2.3 && p.tackCd <= 0 && this.inBox(tm, b.x, b.z)) { const a = Math.atan2(b.z + o.vz * .15 - p.z, b.x + o.vx * .15 - p.x); p.tackCd = 1.7; p.hitMan = false; p.h = a; p.vx = Math.cos(a) * 6.5; p.vz = Math.sin(a) * 6.5; this.setState(p, 'smother', .9, this.rnd() < .5 ? 1 : -1); return; } this.goTo(p, b.x + o.vx * .15, b.z + o.vz * .15, true, dt, .1); return; }
    }
    const out = clamp(bd * .13, .8, 9), l = bd || 1; this.goTo(p, gx + (b.x - gx) / l * out, clamp(b.z / l * out, -GW, GW), bd < 30, dt, .15);
  }

  smotherHit(p) {   // down at the attacker's feet: one honest try for the ball
    const b = this.ball, o = b.owner; if (p.hitMan || o === p || b.y > .9 || hyp(b.x - p.x, b.z - p.z) > 1.15 || !this.inBox(p.team, b.x, b.z)) return; p.hitMan = true;
    const lead = o ? hyp(b.x - o.x, b.z - o.z) : 2; if (this.rnd() < clamp(.3 + lead * .28 + (p.tac - .7) * .5 - (o && o.close ? .15 : 0), .2, .92)) { if (o) { o.kick = null; o.noTouch = .6; } b.shot = null; this.emit('save', { team: p.team, p }); this.offs = []; this.gain(p); p.footed = false; }
  }

  // ---------- kicking ----------
  // how awkward this kick is: running flat out, being crowded, facing away, wrong foot, tired. 1 = comfortable.
  strain(p, tx, tz) {
    const b = this.ball, near = this.space(p.team, p.x, p.z), a = Math.atan2(tz - b.z, tx - b.x), twist = Math.max(0, Math.abs(angDiff(a, p.h)) - .5), side = Math.sin(angDiff(Math.atan2(b.z - p.z, b.x - p.x), p.h)) * p.foot;
    return 1 + (hyp(p.vx, p.vz) > 6.3 ? PHYS.errSprint : 0) + clamp((2 - near) / 1.2, 0, 1) * PHYS.errPressure + twist * PHYS.errTwist + (side < -.25 ? PHYS.errWeakFoot : 0) + (1 - p.stam) * PHYS.errTired + (1 - p.bal) * PHYS.errBalance;
  }
  startKick(p, c) { if (p.kick || (p.st !== 'run' && p.st !== 'getup')) return; const T = { pass: PHYS.windupPass, through: PHYS.windupPass, loft: PHYS.windupLoft, shoot: PHYS.windupShot }[c.k]; p.kick = { ...c, t: T }; this.setState(p, p.gk && c.k !== 'loft' ? 'throw' : 'kick', T + .24); p.kpow = c.pw; p.kk = c.k; }
  release(p, vx, vy, vz, curl = 0, roll = 0) {
    const b = this.ball; b.owner = null; this.hit(vx, vy, vz, roll, curl); b.last = p; p.noTouch = .4; b.shot = null; b.tried = {}; this.traj = []; this.me[0].buffer = this.me[1].buffer = null; this.predict();
    this.emit('kick', { pow: hyp(vx, vy, vz) });
  }
  markOffside(p) {
    this.offs = []; if (this.phase === 'set' || this.noOff) { this.noOff = false; return; } const tm = p.team, line = this.squad(1 - tm).map(q => this.own(tm, q.x)).sort((a, c) => c - a)[1] ?? HL;
    for (const q of this.squad(tm)) if (q !== p) { const x = this.own(tm, q.x); if (x > 0 && x > line + .35 && x > this.own(tm, this.ball.x) + .2) this.offs.push(q); }
  }
  receiver(p, dx, dz, pw, kind, cone = 1) {
    const a = Math.atan2(dz, dx), want = 9 + pw * 34; let best = null, bs = 1e9;
    for (const q of this.squad(p.team)) {
      if (q === p) continue; const D = hyp(q.x - p.x, q.z - p.z); if (D < 2.5) continue; const da = Math.abs(angDiff(Math.atan2(q.z - p.z, q.x - p.x), a)); if (da > cone) continue;
      let s = da * 20 + Math.max(0, da - .39) * 36 + Math.abs(D - want) * (pw < .12 ? .3 : .42) + (q.gk ? 9 : 0) + this.laneRisk(p.team, p.x, p.z, q.x, q.z) * 4;
      if (kind === 'through') s -= (this.own(p.team, q.x) - this.own(p.team, p.x)) * .25; if (s < bs) { bs = s; best = q; }
    } return best || (cone < 1.3 ? this.receiver(p, dx, dz, pw, kind, 1.3) : null);
  }
  execute(p, c) {
    const b = this.ball, tm = p.team, d = this.dir[tm]; let mx = c.mx, mz = c.mz; if (hyp(mx, mz) < .3) { mx = Math.cos(p.h); mz = Math.sin(p.h); }
    const L = c.ai && this.cpu(tm) ? this.level.err : .8, thr = p.setThrow; p.setThrow = false;
    b.y = thr ? 2.1 : p.gk && c.k !== 'loft' ? 1 : Math.max(b.y, BR); this.stats[tm].passes += c.k === 'shoot' ? 0 : 1;
    if (c.k === 'shoot' && !thr) return this.shoot(p, c, mx, mz, L, false);
    this.markOffside(p);
    let to = c.to || null, tx, tz; let load = 1; const err = () => this.gauss() * (1.05 - p.pas) * .85 * L * load;
    if (c.k === 'loft' && !thr) {
      const wide = this.own(tm, p.x) > 24 && Math.abs(p.z) > 11;
      if (!to && wide) {
        let bs = 1e9; const far = -Math.sign(p.z) * lerp(-3, 6, c.pw), sx = d * (HL - 9.5);
        for (const q of this.squad(tm)) if (q !== p && !q.gk) { const s = hyp(q.x - sx, q.z - far); if (s < bs && s < 16) { bs = s; to = q; } }
        tx = to ? lerp(to.x + to.vx * .9 + d * CROSS.lead, sx, CROSS.pull) : sx; tz = to ? lerp(to.z + to.vz * .9, far, .3) : far;
        if (Math.abs(tx) > HL - 7.5) tx = d * (HL - 7.5);
      } else {
        if (!to) { to = this.receiver(p, mx, mz, clamp(c.pw * .8 + .35, 0, 1.1), 'loft'); }
        if (to) { tx = to.x + to.vx * 1.4; tz = to.z + to.vz * 1.4; } else { const l = hyp(mx, mz), D = 20 + 32 * c.pw; tx = p.x + mx / l * D; tz = p.z + mz / l * D; }
      }
      load = this.strain(p, tx, tz); const D0 = hyp(tx - b.x, tz - b.z); tx += err() * D0 * .11; tz += err() * D0 * .11; tx = clamp(tx, -HL + 1, HL - 1); tz = clamp(tz, -HW + 1, HW - 1);
      const D = hyp(tx - b.x, tz - b.z) || 1, T = clamp(D / PHYS.loftSpeed, .95, 2.7), h = wide ? 1.9 : .3, curl = wide ? Math.sign(p.z) * d * 1.6 : 0;
      const roll = D / T * PHYS.loftSpin, v = this.solve(tx, h, tz, T, curl, roll); this.release(p, v[0], v[1], v[2], curl, roll); this.pass = { team: tm, to, age: 0, loft: true };
    } else {
      if (!to) to = this.receiver(p, mx, mz, c.pw, c.k);
      const maxD = thr ? 20 : 48;
      if (!to) { const l = hyp(mx, mz), D = 12 + 22 * c.pw; tx = b.x + mx / l * D; tz = b.z + mz / l * D; }
      else if (c.k === 'through' && !thr) {
        const lead = Math.min(7 + 9 * c.pw, Math.max(3, (HL - this.own(tm, to.x)) * .36)); let lx = d * .88, lz = hyp(c.mx, c.mz) > .3 ? c.mz * .45 : 0; tx = to.x + lx * lead + to.vx * .3; tz = to.z + lz * lead + to.vz * .3; tx = clamp(tx, -HL + 5, HL - 5); to.runT = 2.2; to.runZ = tz;
      } else { tx = to.x; tz = to.z; for (let i = 0; i < 3; i++) { const t = BallMotion.along(hyp(tx - b.x, tz - b.z), 5.5).t; tx = to.x + to.vx * t * .8; tz = to.z + to.vz * t * .8; } }
      load = thr ? 1 : this.strain(p, tx, tz); let ux = tx - b.x, uz = tz - b.z, D = hyp(ux, uz) || 1; const a = Math.atan2(uz, ux) + err() * .16; ux = Math.cos(a); uz = Math.sin(a); D = Math.min(D, maxD);
      if (thr) { const T = clamp(D / 13, .45, 1.3); this.release(p, ux * D / T, (.5 - b.y + PHYS.gravity * T * T / 2) / T, uz * D / T); }
      else { const r = BallMotion.along(D, c.k === 'through' ? PHYS.throughArrive : PHYS.passArrive); const v = Math.min(r.v * (1 + err() * .1), PHYS.passMax); this.release(p, ux * v, 0, uz * v, 0, v * PHYS.passSpin); }
      this.pass = { team: tm, to, age: 0 };
    }
    if (this.hum[tm] && this.pass.to && !this.pass.to.gk) this.me[tm].ctrl = this.pass.to;
    if (this.hum[1 - tm] && this.pass.to) this.replan = 1 - tm;
  }
  // defenders in order of usefulness: soon at the ball, and between it and our goal
  // who can do most about the attack, best first: whoever cuts out the pass, or gets goal side of the ball or of the man about to receive it
  defenders(tm) {
    const b = this.ball, f = this.dir[tm], o = b.owner, th = this.pass && this.pass.team !== tm && this.pass.to && !o ? this.near[1 - tm].find(e => e.p === this.pass.to) : null;
    let X = b.x, Z = b.z; if (o) { X += o.vx * .35; Z += o.vz * .35; } else if (th) { X = th.q.x; Z = th.q.z; } const gx = -f * HL - X, l = hyp(gx, Z) || 1, k = Math.min(l * .5, o ? 2 : 1.2), bx = X + gx / l * k, bz = Z - Z / l * k;   // the spot to stand on
    return this.near[tm].filter(e => !e.p.gk && e.p.st !== 'fall').map(e => { const p = e.p; if (!o && !th) return { p, s: e.t };
      const run = hyp(bx - p.x - p.vx * .2, bz - p.z - p.vz * .2) / this.top(p, true) + clamp(f * (p.x - X) / 4, 0, 1) * 1.1; return { p, s: th && e.t < th.t - .1 ? Math.min(run, e.t * .6 - .2) : run }; }).sort((a, c) => a.s - c.s);
  }
  // without the ball, control moves by itself to the man best placed to stop the attack: at once when a pass is played, otherwise when he has been
  // clearly better for a moment. Never out of a tackle, and the harder you are working with your man, the longer you keep him
  keepUseful(tm, dt, now) {
    const u = this.me[tm], b = this.ball, c = u.ctrl, inp = u.prevIn; if (b.owner ? b.owner.team === tm || b.owner.gk : this.pass && (this.pass.team === tm || !this.pass.to)) { u.idle = 0; return; }
    if (c.st !== 'run' || c.jab > 0 || c.lean > .3) { if (c.st !== 'fall' && !c.off) { u.idle = 0; return; } }
    const l = this.defenders(tm); if (!l[0] || l[0].p === c) { u.idle = 0; return; }
    const me = l.find(e => e.p === c), d = hyp(c.x - b.x, c.z - b.z), beaten = this.dir[tm] * (c.x - b.x) > 1.5, gap = me ? me.s - l[0].s : 9, m = hyp(inp.mx || 0, inp.mz || 0);
    const at = d < 9 && (inp.pass || (m > .3 && ((b.x - c.x) * inp.mx + (b.z - c.z) * inp.mz) / (m * (d || 1)) > .5)); let need = .5; if (at && !beaten) need += d < 4 ? 1.1 : .45;
    if (me && d < 2 && !beaten || gap < need || u.swCd > 0 && gap < (u.swCd > 1.2 || u.swCd > .4 && u.swCd <= .9 ? 9 : 1.6)) { u.idle = 0; return; }
    if (u.idle0 !== l[0].p.id) { u.idle0 = l[0].p.id; u.idle = 0; } u.idle = (u.idle || 0) + dt; if (now || u.idle > .2) { u.ctrl = l[0].p; u.swCd = .9; u.idle = 0; u.autoT = this.t; }
  }
  shoot(p, c, mx, mz, L, header) {
    const b = this.ball, tm = p.team, d = this.dir[tm], gx = d * HL, dist = hyp(gx - b.x, b.z); this.markOffside(p);
    let az = c.aim !== undefined ? c.aim : Math.abs(c.mz) > .25 ? Math.sign(c.mz) * 2.75 : (this.gkOf(1 - tm).z > b.z * .2 ? -1 : 1) * 1.7;
        const e = (1.18 - p.sho) * (.5 + dist / 22) * (header ? 1.2 : this.strain(p, gx, az)) * .92 * (c.ai ? L : .75) * (header ? 1.7 + clamp((2.4 - this.space(tm, p.x, p.z)) / 1.4, 0, 1) * 1.8 : 1);
    az += this.gauss() * e * 3.6; const pw = c.pw; let h = pw < .25 ? .25 : pw < .8 ? lerp(.25, 2.0, (pw - .25) / .55) : lerp(2.0, 4.8, (pw - .8) / .2); h = Math.max(.12, h + this.gauss() * e * 1.7);
    const fk = this.phase === 'play' && this.sp.type === 'freekick' && this.sp.taker === p && this.sp.taken === c, bend = fk && c.mx * d < -.3; if (fk && dist > 14) { if (pw > .8) h = lerp(2.0, 2.75, (pw - .8) / .2) + this.gauss() * e; az += this.gauss() * .9 * (1.45 - p.sho); h = Math.max(.12, h + this.gauss() * .5 * (1.45 - p.sho)); } const v = header ? 11.5 + 4 * p.air : (bend ? .86 : 1) * (PHYS.shotMin + PHYS.shotPower * pw + PHYS.shotSkill * p.sho), D = hyp(gx - b.x, az - b.z) || 1, rise = Math.max(0, h + D * D / v / v * PHYS.gravity / 2 - b.y) / D, T = D / (v * (1 - PHYS.shotRise * rise) * (1 - .006 * Math.min(D, 35))), up = fk && pw > .38 && D > 14 ? 9.15 / D : 0, clear = up ? Math.sqrt(Math.max(0, 2 * (2.34 + this.gauss() * .3 * (1.5 - p.sho) - .11 - (h - .11) * up) / (PHYS.gravity * up * (1 - up)))) : 0, roll = header ? 0 : pw < .5 ? v * .12 : -v * .06, curl = header ? 0 : clamp((az - b.z * .4) * .7, -3, 3) * d * Math.min(1, D / 18) * (bend ? 2.4 : 1), V = this.solve(gx, h, az, Math.max(T, clear), curl, roll);   // clear: slow enough to rise over a wall and still dip under the bar
    this.release(p, V[0], clamp(V[1], -6, 11), V[2], curl, roll);
    b.shot = { p, t: this.t, counted: false }; this.pass = { team: tm, to: null, age: 0, shot: true }; this.stats[tm].shots++; if (Math.abs(az) < GW && h < GH) this.stats[tm].onTarget++;
    this.emit('shot', { team: tm, dist });
  }

  // ---------- ball ----------
  updateBall(dt) {
    const b = this.ball, o = b.owner; if (this.pass) { this.pass.age += dt; if (this.pass.age > 4) this.pass = null; }
    if (o && !(o.gk && !o.footed)) this.dribble(o, dt);
    else if (o) {
      const c = Math.cos(o.h), n = Math.sin(o.h); let r, y = BR;
      { r = .38; y = o.st === 'throw' ? 1.7 : o.st === 'dive' || o.st === 'getup' ? .35 : 1.05; }
      const tx = o.x + c * r, tz = o.z + n * r, k = 1 - Math.exp(-25 * dt), px = b.x, pz = b.z; b.x += (tx - b.x) * k + o.vx * dt * .55; b.z += (tz - b.z) * k + o.vz * dt * .55; b.y = lerp(b.y, y, k);
      this.hit((b.x - px) / dt, 0, (b.z - pz) / dt);
    } else if (this.phase !== 'set') {
      const px = b.x; b.bounced = 0; BallMotion.step(b, dt); if (b.bounced > 2) this.emit('bounce', { pow: b.bounced });
      if (this.phase === 'goal') { const sx = Math.sign(this.goalX), lim = HL + 1.75; if (sx * b.x > lim) { b.x = sx * lim; b.vx *= -.12; b.vz *= .4; } if (sx * b.x < HL + .2) { b.vx = sx * 1; } b.z = clamp(b.z, -GW + .15, GW - .15); if (b.y > GH - .15) { b.y = GH - .15; b.vy = -.5; } }
      else if (Math.abs(b.x) > HL - .35 && Math.abs(b.x) < HL + .35) {
        const pz = Math.abs(Math.abs(b.z) - GW);
        if (pz < .17 && b.y < GH + .1 && Math.sign(b.vx) === Math.sign(b.x) && Math.abs(px) < HL) { b.vx *= -.62; b.vz = (Math.abs(b.z) > GW ? 1 : -1) * Math.sign(b.z) * (2 + Math.abs(b.vz)); b.x = Math.sign(b.x) * (HL - .36); this.emit('post', {}); this.predict(); this.pass = null; }
        else if (Math.abs(b.y - GH) < .16 && Math.abs(b.z) < GW && Math.sign(b.vx) === Math.sign(b.x) && Math.abs(px) < HL) { b.vx *= b.y > GH + .04 ? .6 : -.55; b.vy = b.y > GH ? 4 : -4; if (b.vx * b.x < 0) b.x = Math.sign(b.x) * (HL - .36); this.emit('post', {}); this.predict(); this.pass = null; }
      }
    }
    b.spin += hyp(b.vx, b.vz) * dt / BR * .5;
  }
  dribble(o, dt) {   // the ball is never attached: it rolls freely and the runner knocks it on when he catches it up
    const b = this.ball; BallMotion.step(b, dt); o.touch = (o.touch || 0) - dt; const dx = b.x - o.x, dz = b.z - o.z, d = hyp(dx, dz), s = hyp(o.vx, o.vz);
    if (d > PHYS.loseAt) { b.owner = null; o.kick = null; o.noTouch = 0; b.tried = {}; this.pass = null; this.traj = []; this.predict(); return; }
    if (b.y > .9 || d > PHYS.cutReach || (o.trap > 0 && o.touch > 0)) return;   // still getting away from his first touch
    const w = hyp(o.wx || 0, o.wz || 0), moving = w > .6, ux = moving ? o.wx / w : Math.cos(o.h), uz = moving ? o.wz / w : Math.sin(o.h), bs = hyp(b.vx, b.vz), run = s > 1.2 ? (o.vx * ux + o.vz * uz) / s : 1;
    if (moving ? s > 1.2 && (run < .8 || (o.cut > 0 && (b.vx * ux + b.vz * uz) < bs * .85)) : bs > 1.5) {   // cutting or stopping: the foot stays on the ball and drags it round until the body has turned
      const T = PHYS.cutTime, L = moving ? PHYS.cutLead : .4, gx = o.x + o.vx * T + ux * L, gz = o.z + o.vz * T + uz * L; let ax = (gx - b.x) / T - b.vx, az = (gz - b.z) / T - b.vz; const l = hyp(ax, az), m = PHYS.cutPull * dt; if (l > m) { ax *= m / l; az *= m / l; }
      this.hit(b.vx + ax, Math.min(b.vy, 0), b.vz + az); b.roll = hyp(b.vx, b.vz); b.last = o; if (!(o.cut > 0)) this.emit('touch', {}); o.cut = .12; o.touch = .06; o.quick = false; return;
    }
    o.cut = Math.max(0, (o.cut || 0) - dt); if (d > PHYS.reachTurn) return;
    const fwd = dx * ux + dz * uz, turn = moving && bs > 1 && (b.vx * ux + b.vz * uz) / bs < .85, behind = fwd < .12; if (d > PHYS.reach && !turn) return; if (o.touch > 0 && !((turn || behind) && o.touch < .3 && !o.quick)) return;
    let vx, vz, T = PHYS.touchGap;
    if (o.close || !moving || s < 1.5) {   // small touches that keep it at his feet
      T = o.close ? PHYS.touchClose : .2; const L = o.close ? PHYS.leadClose : .42; vx = (o.x + (o.vx * .6 + (moving ? o.wx : 0) * .4) * T + ux * L - b.x) / T; vz = (o.z + (o.vz * .6 + (moving ? o.wz : 0) * .4) * T + uz * L - b.z) / T;
    } else {   // a push into space: a little quicker than he runs, so it draws away, slows on the grass and he catches it again
      if (!turn && !behind && fwd > PHYS.touchBack) return;
      const f = o.spr ? clamp((s - 3) / 3, .2, 1) : 0, push = lerp(PHYS.pushJog, PHYS.pushSprint, f) * (1 + (.8 - o.dri) * PHYS.pushSkill), v = Math.max(s * PHYS.pushLeast, (s + w) / 2 + push) + (behind ? 1.2 : 0), tx = o.x + ux * 4 - b.x, tz = o.z + uz * 4 - b.z, a = Math.atan2(tz, tx) + this.gauss() * (1.05 - o.dri) * lerp(.05, .16, f);
      vx = Math.cos(a) * v; vz = Math.sin(a) * v; if (f > .5) this.emit('touch', {});
    }
    const y = b.y < .3 ? 0 : Math.min(b.vy, 0), n = hyp(vx, vz); this.hit(vx, y, vz, n * .8); b.last = o; o.quick = o.touch > 0; o.touch = T * .9;
  }
  gain(p, footed = false) {
    const b = this.ball; if (this.offs.includes(p)) { this.offsideAt(p); return; } this.offs = [];
    if (this.pass && this.pass.team === p.team && b.last && b.last !== p && !this.pass.shot) this.stats[p.team].passOk++;
    if (b.owner && b.owner.team !== p.team) { b.owner.noTouch = .5; b.owner.kick = null; }
    const was = b.last && b.last.team !== p.team; let loose = 0; if (footed && !b.owner) {   // the first touch: a hard ball, or one that comes from behind him, gets away further; the rest he takes in his stride
      const inc = hyp(b.vx - p.vx, b.vz - p.vz), from = Math.abs(angDiff(Math.atan2(-b.vz, -b.vx), p.h)) / Math.PI, k = clamp((PHYS.touchBase + Math.max(0, inc - PHYS.touchEasy) * PHYS.touchFast + clamp((inc - 5) / 8, 0, 1) * from * PHYS.touchTurn) * (1.75 - p.dri), 0, .8), g = PHYS.touchStride, w = hyp(p.wx || 0, p.wz || 0), q = w > 1 ? g : 0;
      this.hit(p.vx * (1 - q) + p.wx * q + (b.vx - p.vx) * k, b.vy * .2, p.vz * (1 - q) + p.wz * q + (b.vz - p.vz) * k); b.roll = hyp(b.vx, b.vz) * .6; loose = k;
    }
    if (footed && !b.owner && hyp(b.vx - p.vx, b.vz - p.vz) < 40 && p.st === 'run') p.trap = .26; p.touch = .1; if (footed && loose) { p.touch = .06 + loose * .7; p.trap = Math.max(p.trap, p.touch); } p.quick = false; b.owner = p; b.last = p; b.curl = 0; this.pass = null; p.thinkT = this.cpu(p.team) ? this.level.think * .55 : .08; p.footed = footed; p.dx = Math.cos(p.h); p.dz = Math.sin(p.h);
    const me = this.me[p.team], op = 1 - p.team; if (this.hum[p.team]) { if (!p.gk) me.ctrl = p; if (me.buffer) { const c = me.buffer; me.buffer = null; this.startKick(p, c); } } if (this.hum[op]) { this.me[op].buffer = null; if (was) this.replan = op; }
  }
  contacts(dt) {
    const b = this.ball; if (b.owner) { const o = b.owner, od = hyp(b.x - o.x, b.z - o.z); if (od > 1 && b.y < .9) for (const p of this.players) if (p.team !== o.team && !p.off && p.noTouch <= 0 && p.st === 'run' && hyp(b.x - p.x, b.z - p.z) < Math.min(.7, od - .2)) { if (p.gk) p.footed = !this.inBox(p.team, b.x, b.z); this.emit('tackle', {}); return this.gain(p, !p.gk || p.footed); } return; } const sp = hyp(b.vx, b.vy, b.vz); b.tried ||= {};
    let cand = null, cd = 9;
    for (const p of this.players) {
      if (p.off || p.noTouch > 0 || p.st === 'fall' || p.st === 'getup') continue; const d = hyp(p.x - b.x, p.z - b.z);
      if (p.gk && this.inBox(p.team, b.x, b.z)) { if (this.gkTouch(p, d, sp)) return; continue; }
      if (p.st === 'slide') continue;
      if (p.wall) { // a man in the wall stops only what strikes his body: over his head, or past his shoulder, it flies on
        if (p.st !== 'head') { p.wall = false; continue; } const v = hyp(b.vx, b.vz) || 1; if (d > .55 || Math.abs((p.x - b.x) * b.vz - (p.z - b.z) * b.vx) / v > .36 || b.y > p.y + 1.88) continue;
        const o = BallMotion.offBody(b, p.x, p.z, 0, 0, .8 + this.rnd() * .5); this.hit(o.vx + this.gauss(), clamp(o.into * (.05 + this.rnd() * .2), .3, 5), o.vz + this.gauss(), -1, this.gauss()); b.last = p; b.shot = null; this.pass = null; for (const q of this.players) if (q.wall) { q.wall = false; q.noTouch = .25; } this.emit('kick', { pow: 8 }); this.predict(); return;
      }
      if (d < cd && d < 1.3) { cand = p; cd = d; }
    }
    if (!cand) return; const p = cand, tm = p.team, intended = this.pass && this.pass.to === p;
    if (b.y > 1.25 && b.y < 2.75 && cd < 1.15) {        // in the air
      const riv = this.players.filter(q => !q.off && q.noTouch <= 0 && !q.gk && q.st === 'run' && hyp(q.x - b.x, q.z - b.z) < 1.5); if (!riv.length) return;
      let w = null, ws = -1; for (const q of riv) { const s = q.air + this.rnd() * .6 + (this.pass && this.pass.to === q ? .4 : 0) + (this.inBox(q.team, b.x, b.z) ? (this.sp.type === 'corner' && this.sp.t < 9 && b.last === this.sp.taker ? .3 : .04) : 0); if (s > ws) { ws = s; w = q; } }
      const ox = this.own(w.team, w.x), me = this.me[w.team], user = this.hum[w.team] && w === me.ctrl, d = this.dir[w.team], jump = () => { w.jump = clamp(b.y - 1.65, .1, .75); this.setState(w, 'head', .6); w.stT = .18; };
      let cmd = user ? me.buffer : null; if (user && !cmd && me.charge && b.y < 2.6) { cmd = { k: me.charge.k, pw: .5, mx: me.prevIn.mx || 0, mz: me.prevIn.mz || 0 }; me.charge = null; }
      if (user && !cmd) { if (b.y < 1.8 && sp < 22) { b.vy = Math.min(0, b.vy); b.y = .9; this.gain(w, true); } return; }
      for (const q of riv) if (q !== w) { q.noTouch = .35; q.jump = .4; this.setState(q, 'head', .6); }
      if (this.offs.includes(w)) return this.offsideAt(w); this.offs = [];
      jump(); w.h = Math.atan2(-w.z, d * HL - w.x);
      if (user ? cmd.k === 'shoot' : ox > HL - 17 && Math.abs(w.z) < 13) this.shoot(w, { k: 'shoot', pw: .3 + this.rnd() * .4, ai: !user, aim: user ? undefined : this.gauss() * 3.4, mx: d, mz: user ? cmd.mz : 0 }, d, 0, 1, true);
      else {
        const to = user || ox > -20 ? this.receiver(w, user && hyp(cmd.mx, cmd.mz) > .3 ? cmd.mx : d, user ? cmd.mz : this.gauss(), .15, 'pass') : null; let tx = to ? to.x : w.x + d * 22, tz = to ? to.z : w.z + Math.sign(w.z || 1) * 9; if (!user && ox < -HL + 12 && this.rnd() < .5) { tx = -d * (HL + 5); tz = Math.sign(w.z || this.gauss()) * (9 + this.rnd() * 8); }   // under pressure, head it behind for a corner
        const D = hyp(tx - b.x, tz - b.z) || 1, T = clamp(D / 11, .6, 1.7);
        this.release(w, (tx - b.x) / T, (.3 - b.y + PHYS.gravity * T * T / 2) / T, (tz - b.z) / T); this.pass = { team: w.team, to, age: 0 }; if (this.hum[w.team] && to && !to.gk) me.ctrl = to;
      } return;
    }
    if (b.y > 1.25 || cd > (intended ? 1.0 : PHYS.block + Math.min(PHYS.stretch, (this.pass ? this.pass.age : 1) * 1.1))) return;   // a ball struck right in front of him only hits what is in its way; a moment later he can stick out a leg
    if (b.tried[p.id] > this.t) return;
    const rel = hyp(b.vx - p.vx, b.vz - p.vz), same = this.pass && this.pass.team === tm;
    let ok = same && !this.pass.shot ? clamp(1.25 - rel * .02 + p.dri * .12, .6, 1) : clamp(1.0 - rel * .06, .06, 1);
    if (this.rnd() < ok) return this.gain(p, true);
    b.tried[p.id] = this.t + .45;
    if (this.rnd() < .55) { const k = .7 + this.rnd() * .7; if (this.offs.includes(p)) return this.offsideAt(p); this.offs = []; const goalside = this.inBox(tm, b.x, b.z, 4) && this.rnd() < .5; const o = BallMotion.offBody(b, p.x, p.z, p.vx, p.vz, k), up = clamp(o.into * (.06 + this.rnd() * .16), .3, 5); this.hit(o.vx + (goalside ? -this.dir[tm] * 2.5 : 0) + this.gauss() * 1.2, up, o.vz + this.gauss() * 1.2, -1 - this.rnd(), this.gauss() * 1.5); b.last = p; this.pass = null; b.shot = null; this.emit('kick', { pow: 8 }); this.predict(); }
  }
  gkTouch(p, d, sp) {
    const b = this.ball, dv = p.st === 'dive', across = Math.abs(b.z - p.z), dx = Math.abs(b.x - p.x), sg = Math.sign(b.z - p.z);
    const reach = dv ? (sg === Math.sign(p.vz || sg) ? 1.45 : .5) : .85, hi = dv ? 1.15 + p.y : 2.35 + p.y; if (dx > .75 || across > reach || b.y > hi || (dv && b.y < p.y - .75)) return false;
    if (b.tried['g' + p.id] > this.t) return false; b.tried['g' + p.id] = this.t + .5;
    const back = b.last && b.last.team === p.team && b.last !== p && this.pass && !this.pass.shot;
    const lk = (this.cpu(p.team) ? this.level.gk : 1), edge = across / reach, q = clamp((1.18 - sp * .0125 - edge * edge * .45 + (p.tac - .7) * .5) * lk, .1, .995), shot = b.shot && b.shot.p.team !== p.team;
    if (this.rnd() > q) return false;
    this.offs = [];
    if (shot) this.emit('save', { team: p.team, p });
    if (sp > 21 || (sp > 14 && edge > .6) || (dv && edge > .6)) {
      const out = this.dir[p.team]; const f = clamp(sp / 24, .6, 1.25); b.last = p; this.hit(edge > .5 && this.rnd() < .8 ? -out * sp * (.15 + .3 * edge * this.rnd()) : out * f * (2 + this.rnd() * 4), 1.5 + this.rnd() * 3.5, sg * f * (4 + this.rnd() * 6), -1); b.shot = null; this.pass = null; p.noTouch = .5; this.predict(); this.emit('kick', { pow: 10 }); return true;
    }
    b.shot = null; this.gain(p, back); if (back && b.owner === p) { p.hold = 0; this.startKick(p, { k: 'loft', pw: .8, ai: true, mx: this.dir[p.team], mz: this.gauss() }); } else this.emit('catch', {}); return true;
  }

  // ---------- challenges ----------
  tryTackle(p, skill) {
    const b = this.ball, o = b.owner; if (!o || o.team === p.team || p.tackCd > 0 || p.st !== 'run' || (o.gk && !o.footed) || this.phase !== 'play') return;
    const d = hyp(b.x - p.x, b.z - p.z); if (d > 1.15) return;
    const behind = Math.abs(angDiff(Math.atan2(o.z - p.z, o.x - p.x), o.h)) < .8, pr = clamp((PHYS.tackleBase + (p.tac - o.dri) * .8 + clamp(hyp(b.x - o.x, b.z - o.z) - .6, 0, .8) * .35 - (behind ? .22 : 0) - this.closeEdge) * skill * (p.lean > .5 ? .8 : 1), .06, .85); p.tackCd = PHYS.tackleWait; if (o.close) this.closeEdge = .1; else this.closeEdge = 0;
    const reach = Math.sin(angDiff(Math.atan2(b.z - p.z, b.x - p.x), p.h)); p.jabSide = Math.abs(reach) < .25 ? p.foot || 1 : Math.sign(reach); p.jabKind = behind ? 2 : d > .8 ? 1 : 0;   // poke, block with the inside of the foot, or hook round from behind
    if (this.rnd() < pr) { p.jab = .34; this.emit('tackle', {}); o.kick = null; this.setState(o, 'stumble', .4); o.bal = Math.max(0, o.bal - .4); o.noTouch = .6; if (this.rnd() < .62) this.gain(p, true); else { b.owner = null; b.last = p; b.tried = {}; this.pass = null; this.offs = []; const a = p.h + this.gauss() * .9; this.hit(Math.cos(a) * 5 + p.vx * .3, 0, Math.sin(a) * 5 + p.vz * .3, 1); this.predict(); } }
    else if (this.rnd() < (behind ? .06 : .015)) this.foul(p, o, false); else if (p.lean < .5) this.setState(p, 'lunge', .28); else p.jab = .34;
  }
  slideHit(p) {
    const b = this.ball, o = b.owner; if (p.noTouch > 0 && !p.gotBall) return;
    if (!p.gotBall && b.y < .7 && !(o && (o.team === p.team || (o.gk && !o.footed)))) {
      const fx = p.x + Math.cos(p.h) * .7, fz = p.z + Math.sin(p.h) * .7;
      if (hyp(b.x - fx, b.z - fz) < .95) { p.gotBall = true; if (o) { o.kick = null; o.noTouch = .9; this.setState(o, this.rnd() < .6 ? 'fall' : 'stumble', .9); } b.owner = null; b.last = p; b.tried = {}; this.pass = null; this.offs = []; b.shot = null; const a = p.h + this.gauss() * .7; this.hit(Math.cos(a) * 7, 1, Math.sin(a) * 7, 0); p.noTouch = .3; this.emit('tackle', {}); this.predict(); return; }
    }
    if (!p.gotBall && !p.hitMan) for (const q of this.players) if (q.team !== p.team && !q.off && q.st !== 'fall' && hyp(q.x - p.x, q.z - p.z) < .8) { p.hitMan = true; this.setState(q, 'fall', 1.1); if (q === b.owner || hyp(q.x - b.x, q.z - b.z) < 3) return this.foul(p, q, true); }
  }
  foul(p, v, hard) {
    const pen = this.inBox(p.team, v.x, v.z); this.stats[p.team].fouls++; this.setState(v, 'fall', 1.2); this.emit('whistle', { n: 1 });
    let card = null; if (this.rnd() < (hard ? .34 : .08)) { p.yellow++; card = p.yellow > 1 ? 'red' : 'yellow'; }
    this.emit(pen ? 'penalty' : 'foul', { p, v, card, team: v.team }); if (card) this.emit('card', { p, card });
    const x = pen ? this.dir[v.team] * (HL - 11) : clamp(v.x, -HL + 1, HL - 1), z = pen ? 0 : clamp(v.z, -HW + 1, HW - 1);
    this.stop(card ? 3 : 1.7, () => { if (card === 'red') { p.off = true; p.x = p.ox = 0; p.z = p.oz = 60; const me = this.me[p.team]; if (me.ctrl === p) me.ctrl = this.squad(p.team)[5]; } this.setPiece(pen ? 'penalty' : 'freekick', v.team, x, z); });
  }
  offsideAt(p) { this.offs = []; this.stats[p.team].offside++; this.emit('whistle', { n: 1 }); this.emit('offside', { p, team: p.team }); const x = p.x, z = p.z; this.stop(1.3, () => this.setPiece('freekick', 1 - p.team, x, z)); }
  stop(t, fn) { this.phase = 'dead'; this.wait = t; this.next = fn; this.dropKicks(); this.pass = null; const b = this.ball; if (b.owner) { b.owner.kick = null; b.owner = null; } }

  // ---------- out of play, goals ----------
  bounds() {
    const b = this.ball;
    if (Math.abs(b.x) > HL + BR) {
      const s = Math.sign(b.x), att = this.dir[0] === s ? 0 : 1, f = clamp((s * HL - b.ox) / ((b.x - b.ox) || 1), 0, 1), z = lerp(b.oz, b.z, f), y = lerp(b.oy, b.y, f);
      if (Math.abs(z) < GW && y < GH) return this.goal(att, s);
      const lt = b.last ? b.last.team : 1 - att, sz = Math.sign(b.z) || 1; this.offs = [];
      if (b.shot && Math.abs(b.z) < 9) this.emit('miss', { team: b.shot.p.team, p: b.shot.p });
      if (lt === att) { this.emit('out', { kind: 'goalkick', team: 1 - att }); this.stop(1.1, () => this.setPiece('goalkick', 1 - att, s * (HL - 5.5), sz * 5)); }
      else { this.stats[att].corners++; this.emit('out', { kind: 'corner', team: att }); this.stop(1.1, () => this.setPiece('corner', att, s * (HL - .4), sz * (HW - .4))); }
    } else if (Math.abs(b.z) > HW + BR) { const tm = b.last ? 1 - b.last.team : 0, x = clamp(b.x, -HL + 1.5, HL - 1.5), z = Math.sign(b.z) * (HW + .15); this.offs = []; this.emit('out', { kind: 'throwin', team: tm }); this.stop(.8, () => this.setPiece('throwin', tm, x, z)); }
  }
  goal(tm, s) {
    if (this.remote) return this.stop(9, () => { });   // only the match that is in charge can award a goal
    const l = this.ball.last, own = l && l.team !== tm, sc = own ? (this.ball.shot ? this.ball.shot.p : l) : l; const og = own && !this.ball.shot; this.score[tm]++; this.goalX = s * HL; this.scorer = og ? this.squad(tm)[9] || this.squad(tm)[1] : sc;
    const g = { team: tm, p: sc, name: sc ? sc.name : '', og, min: Math.min(this.minute(), this.half * 45) }; this.goals.push(g); this.emit('goal', g); this.emit('whistle', { n: 1 });
    this.phase = 'goal'; this.wait = 7.6; this.loser = this.squad(1 - tm).filter(q => !q.gk).sort((a, c) => hyp(a.x - this.ball.x, a.z - this.ball.z) - hyp(c.x - this.ball.x, c.z - this.ball.z))[0]; this.dropKicks(); this.pass = null; this.ball.owner = null; this.next = () => { this.scorer = null; this.setPiece('kickoff', 1 - tm, 0, 0); };
  }
  celebrate(p, dt) {
    const s = this.scorer; if (!s) return; const cx = Math.sign(this.goalX) * (HL - 7), cz = (s.z >= 0 ? 1 : -1) * (HW - 5);
    if (p === s) { if (this.goTo(p, cx, cz, true, dt, 1) < 1.2) this.setState(p, 'cheer', 4); }
    else if (p.team === s.team && !p.gk) { if (this.goTo(p, s.x + Math.cos(p.id * 2) * 1.8, s.z + Math.sin(p.id * 2) * 1.8, true, dt, .9) < 1) this.setState(p, 'cheer', 3); }
    else this.steer(p, 0, 0, dt, 8);
  }

  // ---------- the manager ----------
  setForm(tm, k) { this.form[tm] = k; for (const p of this.players) if (p.team === tm) [p.role, p.u, p.w] = FORMS[k].set[p.i] || FORMATION[p.i]; }
  // asking for a change: it happens at the next stoppage. Asking again takes it back.
  askSub(tm, i, b) {
    const Q = this.queue[tm], at = Q.findIndex(e => e.i === i || e.b === b), p = this.players[tm * 11 + i], m = this.bench[tm][b]; if (at >= 0) Q.splice(at, 1); if (b === undefined) return '';
    if (!m || m.used) return 'Already used'; if (p.off) return 'Sent off'; if (m.gk !== p.gk) return 'Only a keeper can replace a keeper'; if (this.subs[tm] + Q.length >= MAX_SUBS) return 'No changes left'; Q.push({ i, b }); return '';
  }
  makeSubs() {
    for (const tm of [0, 1]) {
      if (!this.hum[tm] && this.half === 2 && this.clock > 3600 && this.subs[tm] < MAX_SUBS && !this.queue[tm].length) {   // the computer rests its most tired outfield player for the nearest like for like
        const tired = this.squad(tm).filter(p => !p.gk && !p.fresh).sort((a, c) => a.fit - c.fit)[0], want = tired && (tired.i < 5 ? [1, 2] : tired.i === 5 || tired.i === 8 ? [3, 2] : tired.i >= 9 ? [4, 3] : [2, 3]), b = tired && tired.fit < .74 ? want.find(k => this.bench[tm][k] && !this.bench[tm][k].used) : undefined; if (b !== undefined) this.askSub(tm, tired.i, b);
      }
      for (const { i, b } of this.queue[tm].splice(0)) { if (!this.players[tm * 11 + i].off) this.swapIn(tm, i, b); }
    }
  }

  swapIn(tm, i, b) { const p = this.players[tm * 11 + i], m = this.bench[tm][b], was = p.name, num = p.num, old = {}; for (const f of WHO) { old[f] = p[f]; p[f] = m[f]; } Object.assign(m, old, { used: true }); p.stam = p.fit = 1; p.fresh = true; this.subs[tm]++; this.emit('sub', { team: tm, p, off: was, offNum: num, i, b }); }

  // ---------- restarts ----------
  setPiece(type, tm, x, z) {
    if (type !== 'penalty') this.makeSubs();
    const b = this.ball; this.phase = 'set'; Object.assign(b, { x, y: BR, z, ox: x, oy: BR, oz: z, vx: 0, vy: 0, vz: 0, curl: 0, roll: 0, owner: null, shot: null, last: null, tried: {} }); this.pass = null; this.offs = []; this.possTeam = tm; this.predict(); this.dropKicks();
    const d = this.dir[tm], gx = d * HL, sq = this.squad(tm).filter(p => !p.gk); this.analyse();
    for (const p of this.players) { p.kick = null; p.runT = 0; if (p.off) continue; const s = type === 'kickoff' ? { x: this.dir[p.team] * (p.u * 52 - HL + (p.u > .6 ? 9 : 0)), z: p.w * HW * .85 } : this.spot(p); p.sx = s.x; p.sz = s.z; if (p.gk) { p.sx = -this.dir[p.team] * (HL - (p.team === tm ? 8 : 1.2)); p.sz = 0; } }
    let tk;
    const nearest = () => sq.slice().sort((a, c) => hyp(a.sx - x, a.sz - z) - hyp(c.sx - x, c.sz - z))[0], by = r => sq.find(p => p.role === r) || sq[0];
    if (type === 'kickoff') { tk = by('CF'); const m = sq.filter(p => p.role === 'CF' && p !== tk)[0] || sq.find(p => p.i === 10 && p !== tk) || sq.find(p => p !== tk); m.sx = -d * 1.2; m.sz = -3.5; tk.sx = -d * .55; tk.sz = 0; for (const p of this.players) if (p.team !== tm && !p.off && hyp(p.sx, p.sz) < 10) { p.sx = -this.dir[p.team] * 10; } }
    else if (type === 'throwin') { tk = nearest(); const o = sq.filter(p => p !== tk).sort((a, c) => hyp(a.sx - x, a.sz - z) - hyp(c.sx - x, c.sz - z)), s = Math.sign(z); [[5, 9], [-7, 8], [13, 5]].forEach(([a, w], i) => { if (o[i]) { o[i].sx = clamp(x + d * a, -HL + 3, HL - 3); o[i].sz = s * (HW - w); } }); }
    else if (type === 'corner') {
      const s = Math.sign(z); tk = sq.find(p => p.i === (s > 0 ? 5 : 8)) || sq[0]; const pts = [[7, 1.5], [9, -3], [11, 4], [6, -5], [15, 0], [12, -9]]; const at = [9, 10, 2, 3, 7, z > 0 ? 8 : 5].map(i => this.players[tm * 11 + i]).filter(p => !p.off && p !== tk); at.forEach((p, i) => { p.sx = gx - d * pts[i][0]; p.sz = pts[i][1] * s; });
      const de = this.squad(1 - tm).filter(p => !p.gk && p.role !== 'CF'); de.forEach((p, i) => { const q = pts[i % 6]; p.sx = gx - d * Math.max(1, q[0] - 1 - (i > 5 ? 2.5 : 0)); p.sz = (q[1] + .5) * s; });
    }
    else if (type === 'goalkick') { tk = this.gkOf(tm); for (const p of this.squad(1 - tm)) if (this.inBox(tm, p.sx, p.sz, 2)) p.sx = -d * (HL - 22); }
    else if (type === 'penalty') { tk = sq.slice().sort((a, c) => c.sho - a.sho)[0]; let i = 0; for (const p of this.all()) if (p !== tk && !p.gk) { p.sx = Math.min(d * p.sx, HL - 19) * d; if (d * p.sx > HL - 26) { p.sx = d * (HL - 18.5 - (i % 2) * 1.5); p.sz = (i++ - 4) * 3; } } const k = this.gkOf(1 - tm); k.sx = gx - d * .3; }
    else {
      tk = nearest(); const gd = hyp(gx - x, z); if (gd < 32 && gd > 9) { const w = this.squad(1 - tm).filter(p => !p.gk).sort((a, c) => c.u - a.u).slice(2, 6), ux = (gx - x) / gd, uz = -z / gd; w.forEach((p, i) => { p.sx = x + ux * 9.15 - uz * (i - 1.5) * .7; p.sz = z + uz * 9.15 + ux * (i - 1.5) * .7; p.wall = true; }); }
    }
    const min = type === 'throwin' ? 2.5 : 9.3; for (const p of this.squad(1 - tm)) if (!p.gk && type !== 'penalty') { const dx = p.sx - x, dz = p.sz - z, D = hyp(dx, dz) || 1; if (D < min) { p.sx = x + dx / D * min; p.sz = clamp(z + dz / D * min, -HW + .5, HW - .5); if (Math.abs(p.sx) > HL) p.sx = Math.sign(p.sx) * (HL - 1); } }
    const face = type === 'throwin' ? Math.atan2(-z, d * 6) : type === 'corner' ? Math.atan2(-z, -d * 6) : Math.atan2(-z * .6, gx - x) , back = type === 'throwin' ? .15 : type === 'penalty' ? 2.2 : 1.1;
    tk.sx = x - Math.cos(face) * back; tk.sz = z - Math.sin(face) * back; if (type === 'kickoff') { tk.sx = -d * .6; tk.sz = .3; }
    for (const p of this.players) if (!p.off) { p.x = p.ox = p.sx; p.z = p.oz = p.sz; p.y = p.oy = 0; p.vx = p.vz = 0; p.noTouch = 0; p.h = Math.atan2(z - p.z, x - p.x); this.setState(p, 'run', 0); }
    tk.h = face; this.sp = { type, team: tm, x, z, taker: tk, t: 0, a: face, base: face, taken: null }; if (type === 'throwin') this.setState(tk, 'hold', 0);
    for (const k of [0, 1]) if (this.hum[k]) this.me[k].ctrl = tm === k ? tk : (this.near[k].find(e => !e.p.gk) || { p: this.players[k * 11 + 9] }).p;
    this.emit('set', { kind: type, team: tm });
  }
  moveSet(p, dt, inp) {
    const s = this.sp; if (p === s.taker) { if (s.taken) { this.goTo(p, s.x, s.z, true, dt, .1); } else { this.steer(p, 0, 0, dt); p.h = s.a; } return; }
    if (p.gk) { this.goTo(p, p.sx, clamp(p.sz + Math.sin(this.t * 2) * .5, -3, 3), false, dt); return; }
    this.goTo(p, p.sx + Math.sin(this.t * .9 + p.id) * (p.wall || s.type === 'kickoff' ? 0 : 1.1), p.sz + Math.cos(this.t * .8 + p.id * 2) * (p.wall || s.type === 'kickoff' ? 0 : 1.1), false, dt, .5);
  }
  takeSet(cmd) { const s = this.sp; if (s.taken || s.t < .25) return; if (s.type === 'throwin' && cmd.k === 'shoot') cmd.k = 'loft'; if (s.type === 'penalty') cmd.k = 'shoot'; s.taken = cmd; s.at = s.t + (s.type === 'throwin' ? .15 : s.type === 'penalty' ? .5 : .24); }
  updateSet(dt, inp) {
    const s = this.sp, b = this.ball, p = s.taker, user = this.hum[s.team], d = this.dir[s.team];
    if (user && !s.taken) {
      if (hyp(inp.mx || 0, inp.mz || 0) > .3) { let a = Math.atan2(inp.mz, inp.mx); if (s.type === 'throwin' && Math.sin(a) * s.z > .2) a = s.base; s.a += clamp(angDiff(a, s.a), -5 * dt, 5 * dt); }
      if (s.t > 14) this.takeSet({ k: s.type === 'penalty' ? 'shoot' : 'pass', pw: .3, mx: 0, mz: 0 });
    } else if (!user && !s.taken && s.t > (s.type === 'throwin' ? 1 : 1.7)) {
      const gd = hyp(d * HL - s.x, s.z), r = this.rnd(), c = { ai: true, mx: d, mz: 0, pw: .5 };
      c.k = s.type === 'penalty' ? 'shoot' : s.type === 'corner' ? (r < .88 ? 'loft' : 'pass') : s.type === 'goalkick' ? (r < .6 ? 'loft' : 'pass') : s.type === 'freekick' ? (gd < 28 && Math.abs(s.z) < 17 ? 'shoot' : gd < 45 && r < .7 ? 'loft' : 'pass') : 'pass';
      if (c.k === 'shoot') { c.aim = (this.rnd() < .5 ? -1 : 1) * (s.type === 'penalty' ? 2 + this.rnd() : 2.5 + this.rnd() * .8); c.pw = s.type === 'penalty' ? .3 + this.rnd() * .4 : .62 + this.rnd() * .12; } if (s.type === 'kickoff') c.mx = -d; this.takeSet(c);
    }
    if (s.type === 'throwin') { b.x = p.x + Math.cos(p.h) * .15; b.z = p.z + Math.sin(p.h) * .15; b.y = 2.05; }
    if (s.taken && s.t >= s.at) {
      const c = s.taken; p.kick = null; b.last = p; if (hyp(c.mx, c.mz) < .3) { c.mx = Math.cos(s.a); c.mz = Math.sin(s.a); }
      if (s.type === 'throwin') { p.setThrow = true; b.z = Math.sign(b.z) * (HW - .05); this.setState(p, 'throw', .4); p.stT = .15; } else this.setState(p, 'kick', .35), p.stT = .1;
      this.noOff = s.type !== 'freekick'; for (const q of this.players) if (q.wall) { q.wall = s.type === 'freekick' && c.k === 'shoot'; if (q.wall) { q.jump = .14 + q.air * .2; this.setState(q, 'head', .62); } } this.phase = 'play';   // the wall jumps as the ball is struck if (s.type === 'penalty') { const k = this.gkOf(1 - s.team); k.reactT = -.12; }
      const gkFoot = p.gk; if (gkFoot && c.k !== 'loft') { p.gk = false; this.execute(p, c); p.gk = true; } else this.execute(p, c); if (p.gk) p.noTouch = 1;
      if (s.type !== 'throwin') this.emit('whistle0', {});
    }
  }
  collide() {
    const P = this.players; for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) {
      const a = P[i], c = P[j]; if (a.off || c.off || a.st === 'slide' || c.st === 'slide' || a.wall && c.wall) continue; const dx = c.x - a.x, dz = c.z - a.z, d = hyp(dx, dz); if (d < .75 && d > .001) { const m = (.75 - d) / 2, ux = dx / d, uz = dz / d; a.x -= ux * m; a.z -= uz * m; c.x += ux * m; c.z += uz * m; const cv = (a.vx - c.vx) * ux + (a.vz - c.vz) * uz; if (cv > 0) { const j = cv * PHYS.shoulder / 2; const w = clamp(.5 + (a.str - c.str) * .9, .2, .8); a.vx -= ux * j * 2 * (1 - w); a.vz -= uz * j * 2 * (1 - w); c.vx += ux * j * 2 * w; c.vz += uz * j * 2 * w; } }
    }
    this.jostle();
  }
  jostle() {   // a defender running beside the man on the ball leans on him: both are dragged towards the same speed, the stronger one less, and pushed apart sideways
    const o = this.ball.owner; if (!o || o.gk || this.phase !== 'play' || o.st !== 'run') return; const so = hyp(o.vx, o.vz);
    if (so < 3.6) { for (const p of this.squad(1 - o.team)) if (!p.gk && hyp(o.x - p.x, o.z - p.z) < 1.7) { const a = angDiff(Math.atan2(p.z - o.z, p.x - o.x), o.h); o.shield = Math.min(1, (o.shield || 0) + .14); o.shieldSide = Math.sign(Math.sin(a)) || 1; } }   // on the ball and nearly still: get the body in between
    if (so < 3) return;
    for (const p of this.squad(1 - o.team)) {
      if (p.gk || p.st !== 'run') continue; const dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz), sp = hyp(p.vx, p.vz); if (d > PHYS.jostleReach || d < .01 || sp < 2.5 || (o.vx * p.vx + o.vz * p.vz) / (so * sp) < .7) continue;
      const w = clamp(.5 + (o.str - p.str) * 1.4 + (o.touch > 0 ? .06 : 0), .15, .85), ux = o.vx / so, uz = o.vz / so, lat = -dx * uz + dz * ux, s = Math.sign(lat || 1);
      const slow = (q, e) => { const v = hyp(q.vx, q.vz) || 1, n = Math.max(0, v - e / 60) / v; q.vx *= n; q.vz *= n; };   // the stronger man hardly notices, the weaker one is held up and gets shoved off his line
      slow(o, lerp(PHYS.leanWeak, PHYS.leanStrong, w)); slow(p, lerp(PHYS.leanStrong, PHYS.leanWeak, w)); const po = PHYS.leanPush * (1 - w) / 60, pp = PHYS.leanPush * w / 60; o.vx -= uz * s * po; o.vz += ux * s * po; p.vx += uz * s * pp; p.vz -= ux * s * pp;
      for (const [q, e] of [[o, 1 - w], [p, w]]) { q.bal = Math.max(0, q.bal - PHYS.balanceDrain * e * 2 / 60); if (q.bal <= 0) { q.bal = .6; this.setState(q, 'stumble', .38); } }   // leaned on for long enough he loses his footing
      for (const [q, x, z, on] of [[o, -dx, -dz, false], [p, dx, dz, true]]) { q.lean = Math.min(1, q.lean + .2); q.side = Math.sign(x * Math.sin(q.h) - z * Math.cos(q.h)) || 1; q.press = on; }
    }
  }
}
if (typeof module !== 'undefined') module.exports = { Match, LEVELS, FORMS, HL, HW, GW, GH };
