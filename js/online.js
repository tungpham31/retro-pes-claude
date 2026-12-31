// Finding a friend and staying in touch with them. No drawing and no menus in here: main.js shows what this reports.
// Each page keeps one object in the match's own room ("presence"). Only the two players' pages read it. It may be anyone's page, so check it all.
const GAME_LINK = 'https://claude.ai/artifact/8uxZNswLv5j3ZFSmCimvoK', PROTO = 2;
class Online {
  constructor(room, on) { this.lobby = room; this.on = on; this.me = Math.random().toString(36).slice(2, 10); this.post = new Post(); this.friend = null; this.box = {}; this.lostAt = 0; }
  static code() { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(6)); return [...r].map(v => a[v % a.length]).join(''); }
  async open(code, role, mine) { this.code = code; this.role = role; this.view = role === 'host' ? 0 : 1; this.room = await this.lobby.join('match-' + code); if (this.gone) return this.room.leave(); this.set({ role, id: this.me, v: PROTO, ...mine }); this.room.onPeers(c => this.peers(c.peers), () => this.on.lost('closed')); }
  link() { return `${GAME_LINK}#m-${this.code}`; }
  set(patch, now) { Object.assign(this.box, patch); this.dirty = true; if (now || !this.batch) this.push(); }
  push() { if (!this.room || this.gone) return; this.dirty = false; const e = this.post.pack(Math.max(200, NET.max - JSON.stringify({ ...this.box, e: 0 }).length)); this.box.e = e; this.room.presence(this.box).catch(x => { if (x?.code === 'invalid_argument') console.warn('online', x.message); }); }
  tell(m) { this.post.send(m); if (!this.batch) this.push(); }
  peers(list) {
    const want = this.role === 'host' ? 'guest' : 'host', all = list.filter(p => !p.sameTab && p.kind === 'viewer' && p.presence.role === want); let p = this.friend && all.find(q => q.peer === this.friend.peer);
    if (!p) { p = this.friend ? all.find(q => q.by === this.friend.by && cleanName(q.presence.name) === this.friend.name) || (this.locked ? null : all[0]) : all[0]; }
    if (!p) { if (this.friend && !this.friend.away) { this.friend.away = true; this.lostAt = performance.now(); this.on.lost('gone'); } return; }
    const d = p.presence, back = this.friend?.away, anew = !this.friend || this.friend.id !== d.id; if (typeof d.id !== 'string') return;
    if (this.role === 'guest' && d.with && d.with !== this.me && !this.friend) { clearTimeout(this.fullT); this.fullT = setTimeout(() => { if (!this.gone && !this.friend) this.on.full(); }, 5000); return; }   // give the host a moment to notice a reload
    clearTimeout(this.fullT); if (d.bye) { if (this.friend?.id === d.id) { const n = this.friend.name; this.friend = null; this.on.lost('bye', n); } return; }
    if (anew) { this.friend = { id: d.id }; const old = this.post; this.post = new Post(); if (this.keep) for (const [, m] of old.out) this.post.send(m); }
    Object.assign(this.friend, { peer: p.peer, by: p.by, name: cleanName(d.name) || 'Friend', club: clamp(d.club | 0, 0, TEAMS.length - 1), form: clamp(d.form | 0, 0, 3), ready: !!d.ready, away: false, hidden: !!d.hidden, hold: typeof d.hold === 'string' ? d.hold : '', v: d.v, set: d.set, go: d.go }); this.lostAt = 0;
    if (this.role === 'host' && this.box.with !== d.id) this.set({ with: d.id });
    this.on.friend(this.friend, { anew, back }); if (this.gone) return;
    if (d !== this.last) { this.last = d; this.on.data(d); const n = this.post.seen, before = this.post.out.length; if (d.e && (this.role === 'guest' ? d.with === this.me : true)) this.post.take(d.e, m => this.on.told(m)); if (!this.batch && (this.post.seen !== n || (this.post.out.length && this.post.out.length !== before))) this.push(); }
  }
  leave() { if (this.gone) return; this.gone = true; clearTimeout(this.fullT); const r = this.room; if (!r) return; r.presence({ bye: 1, s: null, f: null, go: null, e: null }).catch(() => { }); setTimeout(() => r.leave().catch(() => { }), 2000); }
}
