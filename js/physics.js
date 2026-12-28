// Every number that decides how the ball and the players move. Tune here; nothing else needs to change.
// Units: metres, seconds, metres per second.
const PHYS = {
  // ball
  gravity: 9.81, airDrag: 0.015,        // drag slows the ball by airDrag * speed^2
  bounce: 0.56, bounceGrip: 0.82,       // vertical speed kept, horizontal speed kept, at each bounce
  rollDrag: 0.32, rollFriction: 1.1,    // rolling slowdown = rollDrag * speed + rollFriction
  // players
  jog: 5.2, sprintBase: 6.7, sprintSkill: 1.6, withBall: 0.93,
  accelSlow: 13, accelFast: 10.5,        // change of velocity per second when standing and at full sprint: low = heavy
  brake: 17, turnCost: 1.6, turnFree: 0.55,             // speed bled off in sharp turns; turnFree 0.55 = up to about 65 degrees is free
  // running with the ball: it is knocked ahead and rolls free between touches
  reach: 0.95, reachTurn: 1.45, touchJog: 0.24, touchSprint: 0.42, leadJog: 0.42, leadSprint: 1.5, loseAt: 3.0, heavyTouch: 0.30,
  // contact
  shoulder: 0.55,                       // share of closing speed lost when two players collide
  // kicks
  passArrive: 6.5, throughArrive: 3.5, passMax: 25, loftSpeed: 17, shotMin: 18, shotPower: 11, shotSkill: 3, windupPass: 0.10, windupLoft: 0.18, windupShot: 0.22,
  chargeShot: 0.95, chargePass: 0.85    // seconds from empty to full bar
};
if (typeof module !== 'undefined') module.exports = { PHYS };
