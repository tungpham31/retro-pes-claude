// How the ball and the players move. Every number that decides it is in PHYS; the two classes below turn those numbers into movement.
// Units: metres, seconds, metres per second, radians. No drawing and no match rules in here.
const PHYS = {
  // ---------- ball in the air ----------
  gravity: 9.81,
  airDrag: 0.0148, dragFast: 0.45, dragFrom: 18, dragTo: 27,   // each metre costs airDrag of the speed; a fast ball slips through the air and only pays dragFast of that
  lift: 0.013,                                                 // backspin holds the ball up, topspin makes it dip
  curlAir: 0.25, curlGrass: 1.6, curlHop: 0.02, curlKeep: 0.55, // swerve fades slowly in flight, faster on grass, and kicks the ball sideways at each bounce
  // ---------- bounce ----------
  bounceLow: 0.52, bounceHigh: 0.62, bounceHard: 8,            // height kept: soft landing, firm landing, and the landing speed above which turf starts to swallow it
  gripFlat: 0.045, gripSteep: 0.155, spinGrip: 0.085, spinTurn: 0.5, deadBounce: 0.55,   // speed lost to a skidding or a steep landing; how much spin checks the ball or runs it on
  // ---------- on the grass ----------
  skid: 1.4, skidSpin: 3.0,                                    // a struck ball slides until it is turning as fast as it travels
  grassSlow: 0.62, grassFast: 0.16, grassFrom: 4, grassTo: 13, grassRub: 1.0,   // a quick ball skims, a slow one digs in and dies
  // ---------- running ----------
  jog: 5.5, sprintBase: 6.5, sprintSkill: 1.5, withBall: 0.94,
  accel: 10.5, accelSkill: 3.5, accelLate: 0.55, accelKnee: 5.0,   // speed builds steadily, then at accelLate of that rate above accelKnee
  brake: 17, plant: 30,                                         // slowing down; planting a foot to go back the other way
  turnFree: 0.39, turnKeep: 1.9, turnBack: 2.35, plantSpeed: 0.9,  // up to 22 degrees costs nothing; beyond that the top speed is turnKeep / (turnKeep + angle over); past 135 degrees he must stop first
  turnRateSlow: 11, turnRateFast: 3.0,                          // how fast the run bends round, standing and at 7 m/s
  // ---------- running with the ball ----------
  reach: 0.95, reachTurn: 1.45, cutReach: 1.8, cutTime: 0.12, cutLead: 0.5, cutPull: 85, loseAt: 3.8,
  pushJog: 0.9, pushSprint: 2.5, pushSkill: 1.3, pushLeast: 1.12, // each touch sends the ball this much faster than the run; good dribblers push it less
  touchGap: 0.14, touchBack: 0.72, touchClose: 0.20, leadClose: 0.30, closeSpeed: 3.6,
  // ---------- first touch ----------
  touchBase: 0.07, touchFast: 0.027, touchEasy: 9, touchTurn: 0.10, touchStride: 0.55,   // share of the ball's speed that escapes: always, per m/s above touchEasy, and when it comes from behind
  // ---------- the ball off a body ----------
  bodyWide: 0.52, block: 0.45, stretch: 0.37, offFoot: 0.34, offThigh: 0.22, offChest: 0.16, offKeep: 0.74, offMax: 20,
  // ---------- kick error added by the situation ----------
  errSprint: 0.45, errPressure: 0.55, errTwist: 0.8, errWeakFoot: 0.35, errTired: 0.3, errBalance: 0.6,
  // ---------- contact between players ----------
  shoulder: 0.55, jostleReach: 1.0, leanWeak: 2.6, leanStrong: 0.35, leanPush: 2.2, balanceDrain: 0.26, balanceBack: 0.45, tackleWait: 0.85, tackleBase: 0.27,
  // ---------- kicks ----------
  passArrive: 7.2, throughArrive: 2.4, passMax: 25, passSpin: 0.25, loftSpeed: 17, loftSpin: -0.18,
  shotMin: 18.8, shotPower: 10.5, shotSkill: 3, shotRise: 0.35, windupPass: 0.10, windupLoft: 0.18, windupShot: 0.22,
  chargeShot: 0.95, chargePass: 0.85    // seconds from empty to full bar
};

// The ball: { x, y, z, vx, vy, vz, curl, roll }.
// roll = speed of the ball's surface along its path: equal to its speed when it rolls cleanly, less when it slides, below zero with backspin.
// curl = how sharply the path bends, as the sideways push at 20 m/s. The ball follows an arc and keeps its speed.
const BallMotion = {
  R: 0.11,
  step(b, dt) {
    const P = PHYS, R = this.R; let s = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (b.curl) { this.bend(b, b.curl * s / 400 * dt); }
    if (b.y > R + .01 || b.vy > .01) {
      const v = Math.sqrt(s * s + b.vy * b.vy), k = Math.min(1, Math.max(0, (v - P.dragFrom) / (P.dragTo - P.dragFrom))), dr = Math.max(0, 1 - P.airDrag * (1 - (1 - P.dragFast) * k) * v * dt);
      b.vx *= dr; b.vz *= dr; b.vy = b.vy * dr - (P.gravity + P.lift * s * b.roll) * dt; b.curl *= 1 - P.curlAir * dt; b.y += b.vy * dt;
      if (b.y < R) this.land(b);
    } else {
      b.y = R; b.vy = 0;
      if (s > 0) {
        const slip = s - b.roll, u = Math.min(1, Math.max(0, (s - P.grassFrom) / (P.grassTo - P.grassFrom))); let n = s - ((P.grassSlow + (P.grassFast - P.grassSlow) * u) * s + P.grassRub) * dt;
        if (Math.abs(slip) > .05) { n -= P.skid * slip * dt; const t = (P.skidSpin * s + 20) * dt; b.roll += Math.max(-t, Math.min(t, slip)); }
        n = Math.max(0, n); b.vx *= n / s; b.vz *= n / s; if (b.roll > n) b.roll = Math.max(n, b.roll - 40 * dt); b.curl *= 1 - P.curlGrass * dt;
      } else b.roll = 0;
    }
    b.x += b.vx * dt; b.z += b.vz * dt;
  },
  land(b) {
    const P = PHYS, hit = -b.vy, s = Math.sqrt(b.vx * b.vx + b.vz * b.vz); b.y = this.R; b.bounced = hit;
    if (hit < P.deadBounce) { b.vy = 0; return; }
    const e = P.bounceLow + (P.bounceHigh - P.bounceLow) * Math.min(1, hit / 6); b.vy = hit * e - Math.max(0, hit - P.bounceHard) * .3;
    if (s < .01) return;
    const flat = Math.min(1, s / (14 * hit)), firm = Math.min(1, hit / 3), slip = s - b.roll;
    const n = Math.max(s * .25, s * (1 - (P.gripSteep + (P.gripFlat - P.gripSteep) * flat) * (.4 + .6 * firm)) - slip * P.spinGrip * firm);   // backspin bites, topspin runs on
    b.vx *= n / s; b.vz *= n / s; b.roll += slip * P.spinTurn * firm;
    if (b.curl) { this.bend(b, b.curl * P.curlHop * firm); b.curl *= P.curlKeep; }
  },
  bend(b, a) { const c = Math.cos(a), n = Math.sin(a), x = b.vx; b.vx = x * c - b.vz * n; b.vz = x * n + b.vz * c; },
  // a ball played along the grass: launch speed that brings it to d metres still moving at va, and the time it takes
  along(d, va) {
    let lo = va, hi = 34, t = 0; const s = { x: 0, y: this.R, z: 0, vx: 0, vy: 0, vz: 0, curl: 0, roll: 0 }, dt = 1 / 60;
    for (let i = 0; i < 11; i++) { const v = (lo + hi) / 2; s.x = 0; s.vx = v; s.vz = 0; s.roll = v * PHYS.passSpin; t = 0; while (s.x < d && s.vx > va) { this.step(s, dt); t += dt; } if (s.x < d) lo = v; else hi = v; }
    return { v: hi, t };
  },
  // a ball striking a body at (px, pz) that moves at (qx, qz): it leaves off the surface it met, so a square hit comes back and a glancing one flies on
  offBody(b, px, pz, qx, qz, give) {
    const P = PHYS, rx = b.vx - qx, rz = b.vz - qz, s = Math.sqrt(rx * rx + rz * rz) || 1, ux = rx / s, uz = rz / s, side = Math.max(-1, Math.min(1, (-(b.x - px) * uz + (b.z - pz) * ux) / P.bodyWide)), back = Math.sqrt(1 - side * side);
    const nx = -ux * back - uz * side, nz = -uz * back + ux * side, e = (b.y < .55 ? P.offFoot : b.y < 1 ? P.offThigh : P.offChest) * give, into = s * back;
    let vx = (rx + nx * into * (1 + e)) * P.offKeep + qx, vz = (rz + nz * into * (1 + e)) * P.offKeep + qz; const n = Math.sqrt(vx * vx + vz * vz); if (n > P.offMax) { vx *= P.offMax / n; vz *= P.offMax / n; }
    return { vx, vz, into };
  }
};

// A runner has a speed and a direction, not a free-floating velocity: he speeds up steadily, bends his run at a limited rate, and pays for the angle.
const RunMotion = {
  // what is left of his top speed while he still has angle a to turn through
  keep(a) { return a <= PHYS.turnFree ? 1 : PHYS.turnKeep / (PHYS.turnKeep + a - PHYS.turnFree); },
  step(p, tx, tz, dt, top) {
    const P = PHYS, want = Math.sqrt(tx * tx + tz * tz), acc = P.accel + P.accelSkill * (p.spd || .7); let s = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    if (want < .05) { const n = Math.max(0, s - P.brake * dt); if (s > 0) { p.vx *= n / s; p.vz *= n / s; } return; }
    if (s < P.plantSpeed) { const n = Math.min(want, s + acc * dt); p.vx = tx / want * n; p.vz = tz / want * n; return; }   // from a standstill he simply sets off
    let h = Math.atan2(p.vz, p.vx), a = Math.atan2(tz, tx) - h; if (a > Math.PI) a -= Math.PI * 2; else if (a < -Math.PI) a += Math.PI * 2; const A = Math.abs(a);
    if (A > P.turnBack) s = Math.max(P.plantSpeed * .99, s - P.plant * dt);                      // going back the other way: stop, then turn
    else {
      const lim = Math.min(want, Math.max(want, top || want) * this.keep(A));
      if (s > lim) s = Math.max(lim, s - P.brake * dt); else s = Math.min(lim, s + acc * (s > P.accelKnee ? P.accelLate : 1) * dt);
      const slow = Math.max(0, 1 - s / 7), r = (P.turnRateFast + (P.turnRateSlow - P.turnRateFast) * slow * slow) * dt; h += Math.max(-r, Math.min(r, a));
    }
    p.vx = Math.cos(h) * s; p.vz = Math.sin(h) * s;
  }
};
if (typeof module !== 'undefined') module.exports = { PHYS, BallMotion, RunMotion };
