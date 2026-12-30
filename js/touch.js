// Playing with fingers: a stick under the left thumb and buttons under the right one, laid out like the PES pad.
// Held upright, the match is drawn sideways, so it fills the screen even where the phone or the app does not turn it.
class TouchPad {
  constructor({ change, skip, pause, attack }) {
    Object.assign(this, { change, skip, pause, attack, on: false, turned: false, mx: 0, mz: 0, held: {}, tap: {}, ids: new Map(), stick: null, label: '' });
    this.el = document.getElementById('pad'); this.base = document.getElementById('stick'); this.knob = this.base.firstElementChild; this.btn = [...this.el.querySelectorAll('[data-b]')];
    const o = { passive: false }; for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) this.el.addEventListener(t, e => { e.preventDefault(); this[t](e); }, o);
  }
  start() {   // once the rest of the page's script is ready
    if (matchMedia('(hover: none) and (pointer: coarse)').matches) this.use(true);
    addEventListener('touchstart', () => this.use(true), { passive: true, capture: true }); this.layout(false);
  }
  use(v) { if (v === this.on) return; this.on = v; this.clear(); this.layout(this.wasMatch); this.change(); }
  // the game's own width and height: swapped while the match is drawn sideways
  size() { return this.turned ? [innerHeight, innerWidth] : [innerWidth, innerHeight]; }
  layout(match) {
    this.wasMatch = match; const was = this.turned; this.turned = this.on && !!match && innerHeight > innerWidth; if (was !== this.turned) this.clear();
    const b = document.body, [w, h] = this.size(), s = document.documentElement.style; b.classList.toggle('touch', this.on); b.classList.toggle('turned', this.turned); b.classList.toggle('narrow', w <= (this.on ? 600 : 820)); b.classList.toggle('short', h <= 760);
    if (this.on) { s.setProperty('--vw', w / 100 + 'px'); s.setProperty('--vh', h / 100 + 'px'); } else { s.removeProperty('--vw'); s.removeProperty('--vh'); } return was !== this.turned;
  }
  clear() { this.ids.clear(); this.held = {}; this.tap = {}; this.drop(); for (const b of this.btn) b.classList.remove('on'); }
  at(t) { return this.turned ? [t.clientY, innerWidth - t.clientX] : [t.clientX, t.clientY]; }
  // the nearest button counts, a little outside its edge too: thumbs are not exact
  hit(x, y) { let best = null, bd = 1; for (const b of this.btn) { const r = b.getBoundingClientRect(), [cx, cy] = this.at({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }), d = Math.hypot(x - cx, y - cy) / (r.width / 2 * 1.3); if (d < bd) { bd = d; best = b; } } return best; }
  down(id, b) { const k = b.dataset.b; if (k === 'pause') return this.pause(); const as = k !== 'extra' ? k : this.attack() ? 'close' : 'through'; this.ids.set(id, { b, k: as }); this.held[as] = this.tap[as] = true; b.classList.add('on'); }
  up(id) { const f = this.ids.get(id); if (!f) return; this.ids.delete(id); if (![...this.ids.values()].some(o => o.k === f.k)) this.held[f.k] = false; if (![...this.ids.values()].some(o => o.b === f.b)) f.b.classList.remove('on'); }
  touchstart(e) {
    const live = [...e.touches].map(t => t.identifier); for (const id of [...this.ids.keys()]) if (!live.includes(id)) this.up(id); if (this.stick && !live.includes(this.stick.id)) this.drop();   // a finger whose lifting was never reported
    for (const t of e.changedTouches) {
      const [x, y] = this.at(t), b = this.hit(x, y); if (b?.dataset.b !== 'pause' && this.skip()) continue; if (b) { this.down(t.identifier, b); continue; }
      if (!this.stick && x < this.size()[0] * .45) { this.stick = { id: t.identifier, x, y }; this.base.classList.add('on'); this.move(x, y); }
    }
  }
  touchmove(e) {
    for (const t of e.changedTouches) { const [x, y] = this.at(t); if (this.stick?.id === t.identifier) { this.move(x, y); continue; }
      const f = this.ids.get(t.identifier); if (f?.k !== 'sprint') continue; const b = this.hit(x, y); if (b && b !== f.b && b.dataset.b !== 'pause') { this.up(t.identifier); this.down(t.identifier, b); } }   // a thumb may roll from Sprint onto a kick
  }
  touchend(e) { for (const t of e.changedTouches) { if (this.stick?.id === t.identifier) { this.drop(); } else this.up(t.identifier); } }
  drop() { this.stick = null; this.mx = this.mz = 0; this.run = false; this.base.classList.remove('on', 'run'); this.base.style.left = this.base.style.top = ''; this.knob.style.transform = ''; }
  touchcancel(e) { this.touchend(e); }
  move(x, y) {
    const s = this.stick; let dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy); if (d > 84) { const k = 1 - 84 / d; s.x += dx * k; s.y += dy * k; dx = x - s.x; dy = y - s.y; d = 84; }   // the stick follows a thumb that wanders off
    // 32 directions and three paces: as fine as a thumb is, and light to send in an online match
    const a = Math.round(Math.atan2(dy, dx) * 16 / Math.PI) * Math.PI / 16, m = d < 9 ? 0 : d < 20 ? .45 : d < 34 ? .75 : 1; this.mx = m && Math.round(Math.cos(a) * m * 100) / 100; this.mz = m && Math.round(Math.sin(a) * m * 100) / 100;
    this.run = d > (this.run ? 58 : 68); this.base.classList.toggle('run', this.run); this.base.style.left = s.x + 'px'; this.base.style.top = s.y + 'px'; this.knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  get(k) { return !!(this.held[k] || this.tap[k] || (k === 'sprint' && this.run)); }
  read() { this.tap = {}; }
  // the words on the buttons follow the ball
  names() { const a = this.attack(), l = a ? 1 : 0; if (l === this.label) return; this.label = l; for (const b of this.btn) if (b.dataset.a) b.textContent = a ? b.dataset.a : b.dataset.d; this.el.classList.toggle('def', !a); }
}
