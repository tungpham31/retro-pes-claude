// Usernames and the leaderboard: goals scored across every match, against the computer or a friend.
// Every match is first kept in this browser, so nothing is lost when the page closes. The shared table can only be written by the
// game's owner and people they made editors, so a friend's matches are handed over through the room and written by the owner's page
// the next time both have the game open. Match ids make sure no match is counted twice.
const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
class Scores {
  constructor(changed) { this.changed = changed; this.rows = null; this.state = 'off'; this.uid = null; this.writes = false; this.busy = false; const g = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }; this.name = cleanName(g('ghf-name', '')); this.log = g('ghf-goals', []); if (!Array.isArray(this.log)) this.log = []; for (const e of this.log) e.open = false; }
  keep() { try { localStorage.setItem('ghf-name', JSON.stringify(this.name)); localStorage.setItem('ghf-goals', JSON.stringify(this.log)); } catch { } }
  // each entry: id, goals, won (1 or 0), open while the match is still going on
  start() { this.cur = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), g: 0, w: 0, open: true }; }
  goal() { if (!this.cur) return; this.cur.g++; if (!this.log.includes(this.cur)) this.log.push(this.cur); this.keep(); }
  end(won, full) { const c = this.cur; this.cur = null; if (!c) return; c.w = won ? 1 : 0; c.open = false; if (full && !this.log.includes(c)) this.log.push(c); this.keep(); this.flush(); }
  waiting() { return this.log.filter(e => !e.open); }
  taken(n) { const k = n.toLowerCase(); return !!this.rows?.some(r => r.id !== this.uid && r.name.toLowerCase() === k); }
  rename(n) { this.name = n; this.keep(); this.renamed = true; this.flush(); }
  async connect(room) {
    const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : null; const [db, user] = await Promise.all([use('db'), use('user')]); if (!db || !user) { this.state = 'off'; this.changed(); return; }
    this.db = db; this.uid = await user.id(); this.writes = !!(await user.canEdit()); this.state = 'loading'; this.changed(); this.room = room;
    setTimeout(() => { if (this.state === 'loading') { this.state = 'slow'; this.changed(); } }, 10000);
    db.collection('scores').onSnapshot(s => {
      this.rows = s.docs.map(d => ({ id: d.id, ...this.read(d.data()) })).sort((a, b) => b.goals - a.goals || a.played - b.played || a.name.localeCompare(b.name)); if (!s.metadata.fromCache) this.state = 'on';
      const mine = this.rows.find(r => r.id === this.uid); if (mine) { if (!this.name && mine.name) { this.name = mine.name; } this.log = this.log.filter(e => e.open || !mine.last.includes(e.id)); this.keep(); }
      this.changed(); this.flush();
    }, () => { this.state = this.rows ? 'on' : 'off'; this.changed(); });
    if (room) room.onPeers(c => { if (this.writes) for (const p of c.peers) if (!p.isMe && p.kind === 'viewer' && p.by && p.presence.lb) this.accept(p.by, p.presence.lb); }, () => { });
  }
  read(d = {}) { const n = v => Number.isFinite(v) ? v : 0; return { name: cleanName(d.name) || 'Player', goals: n(d.goals), played: n(d.played), won: n(d.won), last: Array.isArray(d.last) ? d.last : [] }; }
  flush() {
    if (this.state !== 'on' || !this.uid || !this.name) return; const w = this.waiting().slice(0, 25).map(e => [e.id, e.g, e.w]);
    if (this.writes) { const mine = this.rows.find(r => r.id === this.uid); if (w.length || (mine && mine.name !== this.name)) this.accept(this.uid, { n: this.name, m: w }); }
    else this.room?.presence({ lb: { n: this.name, m: w } }).catch(() => { });
  }
  accept(id, lb) { (this.jobs ||= new Map()).set(id, lb); this.work(); }
  async work() {   // one write at a time, always from what is stored now
    if (this.busy) return; this.busy = true;
    try {
      while (this.jobs.size) {
        const [id, lb] = this.jobs.entries().next().value; this.jobs.delete(id); const name = cleanName(lb.n); if (!name || !Array.isArray(lb.m)) continue; const seen = this.rows?.find(r => r.id === id), fresh = lb.m.filter(m => Array.isArray(m) && /^[a-z0-9]{6,20}$/.test(m[0]) && Number.isInteger(m[1]) && m[1] >= 0 && m[1] <= 40).slice(0, 25);
        if (seen && seen.name === name && fresh.every(m => seen.last.includes(m[0]))) continue; if (!seen && !fresh.length) continue;
        const ref = this.db.doc('scores/' + id), s = await ref.get(), d = this.read(s.exists ? s.data() : {}), add = fresh.filter(m => !d.last.includes(m[0])); if (s.exists && !add.length && d.name === name) continue;
        await ref.set({ name, goals: d.goals + add.reduce((a, m) => a + m[1], 0), played: d.played + add.length, won: d.won + add.filter(m => m[2]).length, last: [...d.last, ...add.map(m => m[0])].slice(-120) });
      }
    } catch (e) { console.warn('leaderboard', e?.code || e); setTimeout(() => { this.busy = false; this.flush(); }, 8000); return; } this.busy = false;
  }
}
