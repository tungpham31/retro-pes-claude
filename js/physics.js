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
  brake: 19, turnCost: 1.6, turnFree: 0.55,             // speed bled off in sharp turns; turnFree 0.55 = up to about 65 degrees is free
  // running with the ball: it is knocked ahead and rolls free between touches
  reach: 0.95, reachTurn: 1.45, cutReach: 1.8, cutTime: 0.12, cutLead: 0.5, cutPull: 85, touchJog: 0.24, touchSprint: 0.42, leadJog: 0.42, leadSprint: 1.3, loseAt: 3.6, 
  touchClose: 0.20, leadClose: 0.30, closeSpeed: 3.6,          // close control (hold E)
  // first touch: share of the ball's speed that escapes = touchBase + touchFast * (speed above touchEasy), less for skilled players
  touchBase: 0.10, touchFast: 0.035, touchEasy: 11,
  // kick error multipliers added by the situation
  errSprint: 0.45, errPressure: 0.55, errTwist: 0.8, errWeakFoot: 0.35, errTired: 0.3,
  // contact
  shoulder: 0.55, jostleReach: 1.15, jostleDrag: 0.55, tackleWait: 0.85, tackleBase: 0.27,     // share of closing speed lost when two players collide
  // kicks
  passArrive: 6.5, throughArrive: 2.6, passMax: 25, loftSpeed: 17, shotMin: 18, shotPower: 11, shotSkill: 3, windupPass: 0.10, windupLoft: 0.18, windupShot: 0.22,
  chargeShot: 0.95, chargePass: 0.85    // seconds from empty to full bar
};
if (typeof module !== 'undefined') module.exports = { PHYS };
