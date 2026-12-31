{
  const VERSION = 'v35';
  const $ = i => document.getElementById(i), snd = new Sound(), film = new Film(snd), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  let R, M, mode = 'title', paused = false, acc = 0, last = 0, teams, rec = [], rep = null, bannerT = 0, repAt = 0, cheerAt = 0, refT = 0, lowT = 0, low = null, lastOpp = null, hintT = 0;
  let opt = { a: 0, b: 1, len: 1, lev: 0, speed: 0, close: 0, night: 0, form: 0, retro: true }; try { opt = { ...opt, ...JSON.parse(localStorage.getItem('ghf') || '{}') }; } catch { } if (opt.list !== 2) Object.assign(opt, { a: 0, b: 1, list: 2 });   // the club list changed in v34: old picks no longer point at the same clubs, so everyone starts from the default match
  const save = () => { try { localStorage.setItem('ghf', JSON.stringify(opt)); } catch { } }, LEN = [2, 4, 6, 10], PACE = [['Quick', 1.2], ['Steady', 1]];
  // side = which team this screen plays (always 0 except when you join a friend's match). on = the online match or its lobby, if any
  let side = 0, on = null; const pace = () => PACE[on ? on.set.speed : opt.speed][1];

  // ---------- input ----------
  const KEYS = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyS: 'pass', KeyA: 'loft', KeyD: 'shoot', KeyW: 'through', Space: 'sprint', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyQ: 'q', KeyE: 'close' };
  const held = {}, tap = {}, pad = {}; let padPrev = {};
  const touch = new TouchPad({ change: () => { helpText(); if (R) R.resize(...touch.size(), touch.on); hudKey = ''; }, skip: () => rep ? (endReplay(), true) : false, pause: () => togglePause(), attack: () => !M || M.attackMode() });
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.target.tagName === 'INPUT') return; const k = KEYS[e.code];
    if (mode === 'match' && k) { e.preventDefault(); touch.use(false); if (!e.repeat) { held[e.code] = performance.now(); tap[k] = true; if (rep && !['u', 'd', 'l', 'r', 'sprint'].includes(k)) endReplay(); } }
    if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); if (e.code === 'KeyM') sound(); if (e.code === 'KeyV') picture(); if (e.code === 'KeyR' && live()) toggleFilm();
    if (mode !== 'match' || paused) menuKey(e);
  });
  addEventListener('keyup', e => { held[e.code] = false; }); addEventListener('blur', () => { for (const k in held) held[k] = false; if (mode === 'match' && !paused && !on) togglePause(); });
  function menuKey(e) { // arrow keys walk the buttons on every menu
    const s = [...document.querySelectorAll('.screen')].find(x => !x.hidden); if (!s) return; const b = [...s.querySelectorAll('button,input')].filter(x => !x.disabled && !x.hidden && !x.closest('[hidden]')), i = b.indexOf(document.activeElement); if (s.id === 'squad' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); const cols = [['#qForm'], ['#qOn .on', '#qOn .man:not(:disabled)'], ['#qOff .man:not(:disabled)']], a = document.activeElement, at = a.closest('#qOn') ? 1 : a.closest('#qOff') ? 2 : 0, c = cols[(at + (e.code === 'ArrowRight' ? 1 : 2)) % 3]; for (const q of c) { const el = s.querySelector(q); if (el) { el.focus(); break; } } return snd.blip(); }
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code]; if (d) { e.preventDefault(); b[(i + d + b.length) % b.length].focus(); snd.blip(); }
  }
  function gamepad() {
    const g = [...(navigator.getGamepads?.() || [])].find(Boolean); for (const k in pad) delete pad[k]; if (!g) return; const p = i => g.buttons[i]?.pressed, dz = v => Math.abs(v) > .25 ? v : 0;
    Object.assign(pad, { pass: p(0), loft: p(1), shoot: p(2), through: p(3), switch: p(4), sprint: p(5) || p(7), close: p(6), mx: dz(g.axes[0] || 0) + (p(15) ? 1 : 0) - (p(14) ? 1 : 0), mz: dz(g.axes[1] || 0) + (p(13) ? 1 : 0) - (p(12) ? 1 : 0), start: p(9) });
    if (pad.start && !padPrev.start) togglePause(); if (pad.pass && !padPrev.pass) { if (rep) endReplay(); else if (mode !== 'match' || paused) { const s = [...document.querySelectorAll('.screen')].find(x => !x.hidden), a = document.activeElement; (s?.contains(a) && a.click ? a : s?.querySelector('button'))?.click(); } }
    const mv = Math.abs(pad.mx) > .6 ? Math.sign(pad.mx) : Math.abs(pad.mz) > .6 ? Math.sign(pad.mz) : 0; if (mv && !padPrev.mv && (mode !== 'match' || paused)) menuKey({ code: mv > 0 ? 'ArrowRight' : 'ArrowLeft', preventDefault() { } }); padPrev = { ...pad, mv };
  }
  // Q is the through ball when your side has the ball, and changes player when it does not. The press is judged once, when it happens.
  // Just after the ball changes hands the finger still means the old thing, so for a quarter of a second neither happens
  let aim = null; const Q = { mine: false, t: -9, down: false, as: null };
  function keyQ(down) {
    const b = M.ball, mine = M.phase === 'set' ? M.sp.team === side : b.owner ? b.owner.team === side : !!M.pass && M.pass.team === side; if (M.t < Q.t) Q.t = -9;
    if (mine !== Q.mine) { Q.mine = mine; Q.t = M.t; } if (down && !Q.down) Q.as = M.phase === 'play' && M.t - Q.t < .25 ? null : mine ? 'through' : 'switch'; if (!down || Q.as === 'through' && !mine) Q.as = null; Q.down = down; return Q.as;
  }
  function input() {
    const at = k => { let t = tap[k] ? 1 : 0; for (const c in KEYS) if (KEYS[c] === k && held[c]) t = Math.max(t, held[c]); return t; }, on = k => at(k) > 0, axis = (a, b) => Math.sign(at(a) - at(b)); let mx = axis('r', 'l'), mz = axis('d', 'u');   // both arrows of a pair down: the newer one counts const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const o = { mx: mx || touch.mx || clamp(pad.mx || 0, -1, 1), mz: mz || touch.mz || clamp(pad.mz || 0, -1, 1) }; if (low) { const c = Math.cos(low.a), s = Math.sin(low.a), X = o.mx, Y = o.mz; o.mx = -s * X - c * Y; o.mz = c * X - s * Y; } // behind the taker, up means forwards
    for (const k of ['pass', 'through', 'loft', 'shoot', 'switch', 'sprint', 'close']) o[k] = !!(on(k) || pad[k] || touch.get(k)); const q = keyQ(on('q') || touch.get('q')); touch.read(); if (q) o[q] = true; for (const k in tap) delete tap[k];
    // fingers never leave two arrows at the same instant: a kick still goes the way they pointed a moment ago
    const now = performance.now(), n = (o.mx ? 1 : 0) + (o.mz ? 1 : 0); if (n && (!aim || n >= aim.n || now - aim.t > 110 || o.mx * aim.mx + o.mz * aim.mz < .5)) aim = { mx: o.mx, mz: o.mz, n, t: now }; if (aim && now - aim.t < 160 && !low) { o.ax = aim.mx; o.az = aim.mz; } return o;
  }

  // ---------- screens ----------
  const show = id => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; $('ui').hidden = mode !== 'match'; if (id) (id === 'pick' ? $('kick') : $(id).querySelector('button'))?.focus({ preventScroll: true }); };
  const KEYHELP = [['Arrows', 'Move and aim', 'Move'], ['S', 'Short pass', 'Close down the ball'], ['A', 'Long pass or cross', 'Slide tackle'], ['Q', 'Through ball', 'Change player'], ['D', 'Shoot (hold for power)', 'Team-mate presses'], ['Space', 'Sprint', 'Sprint'], ['E', 'Close control', ''], ['W', '', 'Goalkeeper comes out'], ['Esc', 'Pause', 'Pause'], ['R', 'Recording on or off', 'Recording on or off']];
  const TOUCHHELP = [['Stick', 'Left thumb, anywhere on the left', 'x'], ['Stick, far out', 'Sprint', 'Sprint'], ['Pass', 'Short pass', ''], ['Long', 'Long pass or cross', ''], ['Through', 'Through ball', ''], ['Shoot', 'Shoot (hold for power)', ''], ['Close', 'Close control', ''], ['Press', '', 'Close down the ball'], ['Slide', '', 'Slide tackle'], ['Change', '', 'Change player'], ['Help', '', 'Team-mate presses'], ['Keeper', '', 'Goalkeeper comes out']]; TOUCHHELP[0][2] = TOUCHHELP[0][1];
  function helpText() { for (const k of document.querySelectorAll('.keys')) k.innerHTML = (touch.on ? TOUCHHELP : KEYHELP).map(([a, b, c]) => { const low = c.charAt(0).toLowerCase() + c.slice(1); return `<div><kbd>${a}</kbd><span>${b === c ? b : b && c ? b + '. Defending: ' + low : b || 'Defending: ' + low}</span></div>`; }).join(''); }
  helpText();
  function shirt(cv, T, num = 10) {
    const g = cv.getContext('2d'), w = cv.width = 300, h = cv.height = 260, t = document.createElement('canvas'); t.width = 512; t.height = 230; Kits.paint(t.getContext('2d'), 512, 230, T, num); g.clearRect(0, 0, w, h);
    const sl = ['sleeves', 'halves'].includes(T.style) ? T.c2 : T.c1; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#1b0a24'; for (const s of [-1, 1]) { g.fillStyle = sl; g.beginPath(); g.moveTo(150 + s * 62, 22); g.lineTo(150 + s * 132, 76); g.lineTo(150 + s * 102, 112); g.lineTo(150 + s * 66, 86); g.closePath(); g.fill(); g.stroke(); }
    g.beginPath(); g.moveTo(114, 14); g.quadraticCurveTo(150, 34, 186, 14); g.lineTo(216, 26); g.lineTo(212, 238); g.lineTo(88, 238); g.lineTo(84, 26); g.closePath(); g.save(); g.clip(); g.drawImage(t, 128, 0, 256, 230, 82, 12, 136, 230); g.restore(); g.stroke();
  }
  const AXES = ['Attack', 'Defence', 'Speed', 'Passing', 'Strength'], axis = (T, i) => clamp(T.rating + T.axes[i], 0, 1);
  function five(cv, T) {   // the five-sided strength chart
    const g = cv.getContext('2d'), w = cv.width = 340, h = cv.height = 300, X = (i, k) => 170 + Math.sin(i * Math.PI * .4) * k * 104, Y = (i, k) => 160 - Math.cos(i * Math.PI * .4) * k * 104, ring = (f, s, fill) => { g.beginPath(); for (let i = 0; i < 5; i++) g.lineTo(X(i, f(i)), Y(i, f(i))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = s; g.stroke(); };
    g.clearRect(0, 0, w, h); g.lineWidth = 2; ring(() => 1, '#fff6', '#0004'); ring(() => .66, '#fff3'); ring(() => .33, '#fff3'); g.lineWidth = 4; ring(i => clamp((axis(T, i) - .6) / .33, .1, 1), '#ffb765', '#ffb76599'); g.fillStyle = '#fff1d0'; g.font = '700 30px "Barlow Semi Condensed",system-ui'; g.textAlign = 'center'; AXES.forEach((a, i) => g.fillText(['ATT', 'DEF', 'SPD', 'PAS', 'STR'][i], X(i, 1.27), Y(i, 1.2) + 10));
  }
  const COND = [['▼', '#8f9bff', 'poor'], ['◢', '#6fd0ff', 'below par'], ['▶', '#fff1d0', 'normal'], ['◥', '#ffd23c', 'good'], ['▲', '#ff6a4a', 'excellent']], cond = p => { const [a, c, t] = COND[p.cond + 2]; return `<i class="cond" style="color:${c}" title="Form: ${t}" aria-label="Form: ${t}">${a}</i>`; };
  function drawPick() {
    const F = on?.net.friend, lob = !!on, clubs = lob ? [opt.a, F ? F.club : -1] : [opt.a, opt.b]; lobbyText();
    $('vs').innerHTML = [['a', lob ? names()[0] : 'You', ''], ['b', lob ? (F ? names()[1] : '') : 'Computer', 'cpu']].map(([k, who, c], n) => { const T = TEAMS[clubs[n]], ar = (d, t) => lob && n ? '<i></i>' : `<button data-k="${k}" data-d="${d}" aria-label="${t} club">${d < 0 ? '◀' : '▶'}</button>`; if (!T) return `<div class="club cpu"><i></i><div><h3>Waiting for your friend</h3></div><i></i></div>`; return `<div class="club ${c}">${ar(-1, 'Previous')}<div>${esc(who)}${lob ? (n ? F.ready : on.ready) ? ' <span class="okd">Ready</span>' : '' : ''}<div class="duo"><canvas></canvas><canvas class="five" role="img" aria-label="${esc(AXES.map((a, i) => a + ' ' + Math.round(axis(T, i) * 100)).join(', '))}"></canvas></div><h3>${Own.get(T.code, 'crest') ? `<canvas class="cr" width="72" height="72" data-c="${T.code}"></canvas>` : ''}${esc(T.name)}</h3></div>${ar(1, 'Next')}</div>`; }).join('');
    $('vs').querySelectorAll('.cr').forEach(v => Own.draw(v.getContext('2d'), Own.get(v.dataset.c, 'crest'), 36, 36, 70, 70)); const c = $('vs').querySelectorAll('canvas:not(.five):not(.cr)'); $('vs').querySelectorAll('.five').forEach((v, i) => five(v, TEAMS[clubs[i]])); $('oForm').innerHTML = `Your formation<b>${FORMS[opt.form].name}</b>`; if (lob && side) { shirt(c[0], TEAMS[clubs[1]] ? Kits.away(TEAMS[clubs[1]], TEAMS[clubs[0]]) : TEAMS[clubs[0]]); if (c[1]) shirt(c[1], TEAMS[clubs[1]]); } else { shirt(c[0], TEAMS[clubs[0]]); if (c[1]) shirt(c[1], Kits.away(TEAMS[clubs[0]], TEAMS[clubs[1]])); } const S = lob ? on.set : opt; $('oLev').hidden = lob; for (const i of ['oLen', 'oTime', 'oPace']) $(i).disabled = lob && side === 1; $('oLen').innerHTML = `Match length<b>${LEN[S.len]} minute halves</b>`; $('oLev').innerHTML = `Difficulty<b>${LEVELS[opt.lev].name}</b>`; $('oCam').innerHTML = `Camera<b>${opt.close ? 'Close' : 'Wide'}</b>`; $('oTime').innerHTML = `Kick-off<b>${S.night ? 'Night, floodlit' : 'Evening sun'}</b>`; $('oPace').innerHTML = `Game speed<b>${PACE[S.speed][0]}</b>`; picLabel(); filmLabels();
  }
  const picLabel = () => { $('oPic').innerHTML = `Picture<b>${opt.retro ? 'Soft, like an old TV' : 'Sharp'}</b>`; $('pPic').textContent = opt.retro ? 'Picture: soft' : 'Picture: sharp'; };
  function picture() { opt.retro = !opt.retro; R.retro = opt.retro; R.resize(...touch.size(), touch.on); save(); picLabel(); }
  function sound() { const on = snd.toggle(); document.querySelectorAll('[data-act=sound]').forEach(b => b.textContent = 'Sound: ' + (on ? 'on' : 'off')); }
  function togglePause() { if (!$('clips').hidden) return closeClips(); if (mode !== 'match' || !$('stats').hidden || rep?.reel) return; if (!$('squad').hidden) return show(squadFrom); paused = !paused; $('pMsg').textContent = ''; show(paused ? 'pause' : ''); if (on) { on.net.set({ hold: paused ? 'pause' : '' }, true); } snd.setCrowd(paused ? 0 : .25); }

  // ---------- match ----------
  function demo() { const a = opt.a, b = opt.b; teams = [TEAMS[a], Kits.away(TEAMS[a], TEAMS[b])]; M = new Match({ teams, human: false, halfMin: 10, forms: teams.map(T => T.form) }); R.setTeams(teams); }
  function start() {
    teams = [TEAMS[opt.a], Kits.away(TEAMS[opt.a], TEAMS[opt.b])]; M = new Match({ teams, human: true, halfMin: LEN[opt.len], level: opt.lev, forms: [opt.form, teams[1].form || 0] }); begin(); }
  function begin() {
    scores.start(); reel = []; R.setTeams(teams); R.snapCam(0, 0); mode = 'match'; paused = false; rec = []; rep = null; low = null; refT = 0; acc = 0; lastOpp = null; hintT = 0; for (const k in tap) delete tap[k];
    teams.forEach((T, i) => { $('n' + i).textContent = T.code; $('k' + i).style.background = T.c1; }); show(''); snd.music(false); snd.setCrowd(.35); snd.whistle(1); banner(`${teams[0].name} v ${teams[1].name}`, 3);
  }
  function toMenu(id) { scores.end(false); side = 0; R.setNight(!!opt.night); $('net').hidden = true; mode = id; paused = false; low = null; rep = null; chrome(true); $('goal').hidden = $('banner').hidden = true; demo(); if (id === 'pick') drawPick(); show(id); snd.setCrowd(.1); snd.music(true); }
  const banner = (s, t = 1.6) => { $('banner').className = 'hud'; $('banner').textContent = s; $('banner').hidden = false; bannerT = t; };
  const SET = { throwin: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', freekick: 'Free kick', penalty: 'Penalty' };
  function events(list = M.events.splice(0)) {
    for (const e of list) {
      if (mode !== 'match') { if (e.type === 'sub') R.swap(e.p); continue; }
      if (e.type === 'kick') snd.kick(e.pow); else if (e.type === 'touch') snd.kick(3); else if (e.type === 'whistle') snd.whistle(e.n); else if (e.type === 'post') { snd.post(); snd.gasp(); } else if (e.type === 'bounce') snd.kick(e.pow * .7); else if (e.type === 'tackle') snd.hiss(900, .09, .5); else if (e.type === 'slide') snd.hiss(2600, .4, .25); else if (e.type === 'catch') snd.hiss(600, .06, .5); else if (e.type === 'save') { snd.gasp(); banner(`Saved by ${e.p.name}`); } else if (e.type === 'miss') { snd.gasp(); miss = { t: M.t, p: e.p }; }
      else if (e.type === 'sub') { if (mode === 'match') { R.swap(e.p); banner(`${teams[e.team].name}: ${e.p.num} ${e.p.name} on, ${e.offNum} ${e.off} off`, 3); } } else if (e.type === 'out') { if (e.kind !== 'throwin') banner(`${SET[e.kind]}, ${teams[e.team].name}`); } else if (e.type === 'offside') banner('Offside'); else if (e.type === 'foul') banner(`Foul by ${e.p.name}` + (e.card ? `. ${e.card === 'red' ? 'Red' : 'Yellow'} card` : ''), 2); else if (e.type === 'card') { R.showCard(e.card); refT = M.t + 2.4; } else if (e.type === 'penalty') { banner('Penalty!', 2.2); snd.roar(.6); }
      else if (e.type === 'set') { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = ''; f.style.opacity = 0; })); R.snapCam(clamp(M.ball.x, -39, 39), clamp(M.ball.z, -30, 30) * (e.kind === 'corner' ? .3 : 1)); if (e.kind === 'goalkick' && miss && M.t - miss.t < 5 && !on) nearMiss(); miss = null; }
      else if (e.type === 'goal') { R.hitNet(M.ball.x, M.ball.z); snd.net(); snd.roar(e.team === side ? 1 : .55); if (e.team === side && !e.og) scores.goal(); $('goal').innerHTML = `<div class="card">${[0, 1].map(i => `<div><canvas></canvas><small>${esc(teams[i].name)}</small></div>`).join(`<b>${M.score[0]} - ${M.score[1]}</b>`)}</div><p>${e.min}'  ${e.og ? 'Own goal, ' : ''}${esc(e.name)}</p>`; $('goal').querySelectorAll('canvas').forEach((c, i) => shirt(c, teams[i])); $('goal').hidden = false; $('banner').hidden = true; film.goal({ name: e.name, title: `${e.min}' ${e.og ? 'Own goal, ' : ''}${e.name}, ${teams[e.team].name}` }); repAt = M.t + 6.8; cheerAt = M.t + 1.7; }
      else if (e.type === 'half' || e.type === 'full') { if (e.type === 'full') scores.end(M.score[side] > M.score[1 - side], true); stats(e.type); }
    }
  }
  // ---------- the team screen ----------
  let sel = -1, squadFrom = 'pause', reel = [];
  function drawSquad(focus) {
    const me = M.players.slice(side * 11, side * 11 + 11), Q = M.queue[side], left = MAX_SUBS - M.subs[side] - Q.length, line = (p, k, i, due, off) => `<button class="man${due ? ' due' : ''}${k === 'on' && i === sel ? ' on' : ''}" data-${k}="${i}" ${off ? 'disabled' : ''}><b>${p.num}</b><small>${p.role}</small><span>${esc(p.name)}</span>${cond(p)}<em aria-label="Stamina ${Math.round((p.fit ?? 1) * 100)}%"><i style="width:${(p.fit ?? 1) * 100}%;background:${(p.fit ?? 1) < .65 ? '#ff8f3a' : '#a5e06a'}"></i></em></button>`;
    $('qOn').innerHTML = me.map((p, i) => line(p, 'on', i, Q.some(e => e.i === i), p.off)).join(''); $('qOff').innerHTML = M.bench[side].map((p, i) => line(p, 'off', i, Q.some(e => e.b === i), p.used)).join(''); $('qLeft').textContent = left === 1 ? '1 change left' : left + ' changes left'; $('qForm').innerHTML = `Formation<b>${FORMS[M.form[side]].name}</b>`;
    const c = $('qMap'), g = c.getContext('2d'); g.fillStyle = '#4f7a35'; g.fillRect(0, 0, 300, 400); g.strokeStyle = '#ffffff70'; g.lineWidth = 3; g.strokeRect(12, 12, 276, 376); g.strokeRect(75, 318, 150, 70); g.strokeRect(75, 12, 150, 70); g.beginPath(); g.moveTo(12, 200); g.lineTo(288, 200); g.stroke(); g.beginPath(); g.arc(150, 200, 36, 0, 7); g.stroke(); g.textAlign = 'center'; g.font = '700 19px "Barlow Semi Condensed",system-ui'; me.forEach((p, i) => { if (p.off) return; const x = 150 + p.w * 128, y = 376 - p.u * 410; g.fillStyle = i === sel ? '#ffb765' : teams[side].c1; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); g.strokeStyle = '#1b0a24'; g.stroke(); g.fillStyle = '#fff'; g.lineWidth = 4; g.strokeText(p.num, x, y + 7); g.fillText(p.num, x, y + 7); g.lineWidth = 3; });
    if (focus) $('squad').querySelector(focus)?.focus();
  }
  function openSquad(from) { squadFrom = from; sel = -1; show('squad'); $('qMsg').textContent = 'Pick a player to take off, then who comes on.'; drawSquad('[data-on="1"]'); }
  $('pTeam').onclick = () => openSquad('pause'); $('sTeam').onclick = () => openSquad('stats'); $('qBack').onclick = () => show(squadFrom);
  $('qForm').onclick = () => { opt.form = (M.form[side] + 1) % FORMS.length; M.setForm(side, opt.form); if (on && side) on.net.tell({ k: 'form', f: opt.form }); else if (on) { noteOp(['form', 0, opt.form]); on.net.tell({ k: 'op', op: ['form', 0, opt.form] }); } save(); snd.blip(1); drawSquad(); };
  $('squad').addEventListener('click', e => {
    const b = e.target.closest('.man'); if (!b) return; const me = M.players.slice(side * 11), ask = (i, b) => { const no = M.askSub(side, i, b); if (on && side && !no) on.net.tell({ k: 'sub', i, b: b ?? -1 }); return no; }, say = t => { $('qMsg').textContent = t; }; snd.blip(1);
    if (b.dataset.on !== undefined) { const i = +b.dataset.on; if (M.queue[side].some(q => q.i === i)) { ask(i); sel = -1; say(`${me[i].name} stays on.`); drawSquad(`[data-on="${i}"]`); } else { sel = i; say(`Who comes on for ${me[i].name}?`); drawSquad(i ? '[data-off]:not([data-off="0"]):not(:disabled)' : '[data-off="0"]'); } }
    else { const k = +b.dataset.off, m = M.bench[side][k], q = M.queue[side].find(q => q.b === k); if (q) { ask(q.i); say(`${m.name} sits back down.`); } else if (sel < 0) say('First pick the player to take off.'); else { const no = ask(sel, k); say(no ? no + '.' : `${m.name} comes on for ${me[sel].name} at the next stoppage.`); if (!no) sel = -1; } drawSquad(`[data-off="${k}"]`); }
  });

  function stats(k) {
    const s = M.stats, tp = s[0].poss + s[1].poss || 1, row = (n, f) => `<tr><td>${f(s[0])}</td><td>${n}</td><td>${f(s[1])}</td></tr>`, sc = t => M.goals.filter(g => g.team === t).map(g => `<div>${esc(g.name)} ${g.min}'${g.og ? ' (o.g.)' : ''}</div>`).join('');
    $('sTitle').textContent = k === 'half' ? 'Half time' : M.score[side] > M.score[1 - side] ? 'Full time. You win!' : M.score[side] < M.score[1 - side] ? 'Full time. Beaten.' : 'Full time. A draw.';
    $('sBody').innerHTML = `<table><tr class="final"><td class="final"><small>${esc(teams[0].name)}</small>${M.score[0]}</td><td></td><td class="final"><small>${esc(teams[1].name)}</small>${M.score[1]}</td></tr>` + row('Shots (on target)', a => `${a.shots} (${a.onTarget})`) + row('Possession', a => Math.round(a.poss / tp * 100) + '%') + row('Passes completed', a => `${a.passOk} of ${a.passes}`) + row('Corners', a => a.corners) + row('Fouls', a => a.fouls) + row('Offsides', a => a.offside) + `</table><div id="scorers"><div>${sc(0)}</div><div>${sc(1)}</div></div>`;
    $('sNext').textContent = k === 'half' ? 'Start second half' : 'Play again'; $('sNext').disabled = false; $('sWait').textContent = ''; if (on) { on.again = on.friendAgain = false; } $('sMenu').hidden = k === 'half'; $('sTeam').hidden = k !== 'half'; $('sReel').hidden = k === 'half' || !reel.length; $('banner').hidden = true; show('stats');
  }

  // ---------- replay ----------
  const PF = ['jab', 'jabSide', 'jabKind', 'shield', 'shieldSide', 'watch', 'ready', 'ox', 'oy', 'oz', 'x', 'y', 'z', 'h', 'phase', 'st', 'stT', 'stD', 'side', 'jump', 'vx', 'vz', 'wx', 'wz', 'off', 'id', 'lean', 'side', 'press', 'trap', 'kk', 'kpow'], BF = ['ox', 'oy', 'oz', 'x', 'y', 'z', 'vx', 'vz'];
  const grab = (o, f) => { const r = {}; for (const k of f) r[k] = o[k]; return r; }, holder = () => { const o = M.ball.owner; if (o && o.gk && !o.footed) return M.players.indexOf(o); return -1; };
  const record = () => { rec.push({ players: M.players.map(p => grab(p, PF)), ball: grab(M.ball, BF), holder: holder(), goal: M.phase === 'goal' }); if (rec.length > 620) rec.shift(); };
  const chrome = on => { for (const i of ['tag', 'hint', 'radar', 'me', 'op']) $(i).hidden = !on; $('pad').classList.toggle('idle', !on); };
  function beginReplay() { repAt = 0; const g = rec.findIndex(f => f.goal); if (g < 60) return; $('goal').hidden = true; const f = rec.slice(Math.max(0, g - 200), g + 60), n = f.length; rep = { f, i: 0, gx: M.goalX, cut: 0, cuts: [[0, n - 1, .8, 'side'], [Math.max(0, n - 170), n - 1, .6, 'net'], [Math.max(0, n - 115), n - 1, .45, 'low']] }; const goal = M.goals[M.goals.length - 1]; if (goal && reel.length < 9) reel.push({ f, cuts: rep.cuts, gx: rep.gx, text: `${goal.min}'  ${goal.og ? 'Own goal, ' : ''}${goal.name}, ${teams[goal.team].name}` }); banner(touch.on ? 'Replay. Tap to skip' : 'Replay. S to skip', 99); chrome(false); if (on && !side) on.net.set({ hold: 'replay' }, true); R.snapCam(rep.f[0].ball.x, 0); }
  let miss = null;
  function nearMiss() { const g = rec.length - Math.round((M.t - miss.t) * 60); if (g < 120) return; const f = rec.slice(g - 110, g + 45), b = f[f.length - 1].ball; rep = { f, i: 0, gx: Math.sign(b.x) || 1, near: true }; banner(`Replay. ${miss.p.num}  ${miss.p.name}, ${miss.p.role}`, 99); chrome(false); }
  function playReel(k) { const e = reel[k]; if (!e) { rep = null; chrome(true); $('banner').hidden = true; show('stats'); return; } show(''); $('goal').hidden = true; rep = { ...e, i: 0, cut: 0, reel: k + 1 }; chrome(false); banner(e.text, 99); R.snapCam(e.f[0].ball.x, 0); }
  $('sReel').onclick = () => playReel(0);
  function endReplay(told) { if (rep.reel) return playReel(rep.reel); if (on) { if (!side) { on.net.set({ hold: paused ? 'pause' : '' }, true); on.host.resume(); } else if (!told) on.net.tell({ k: 'skip' }); } const near = rep.near; if (!near) film.goalEnd(); chrome(true); rep = null; rec = []; $('banner').hidden = true; if (near) R.snapCam(clamp(M.ball.x, -39, 39), clamp(M.ball.z, -30, 30)); else if (!side) M.wait = Math.min(M.wait, .1); }

  // ---------- heads-up display ----------
  const rad = $('radar').getContext('2d');
  function radar() {
    const g = rad, w = 500, h = 328, X = x => w / 2 + x * 4.45, Z = z => h / 2 + z * 4.45; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(43,18,56,.55)'; g.beginPath(); g.ellipse ? g.rect(4, 4, w - 8, h - 8) : 0; g.fill(); g.strokeStyle = 'rgba(255,241,208,.75)'; g.lineWidth = 3; g.strokeRect(X(-HL), Z(-HW), HL * 8.9, HW * 8.9); g.beginPath(); g.moveTo(X(0), Z(-HW)); g.lineTo(X(0), Z(HW)); g.stroke(); g.beginPath(); g.arc(X(0), Z(0), 40, 0, 7); g.stroke(); for (const s of [-1, 1]) g.strokeRect(s < 0 ? X(-HL) : X(HL - 16.5), Z(-20), 16.5 * 4.45, 40 * 4.45);
    for (const p of M.players) if (!p.off) { const opp = p.team !== side; g.fillStyle = opp ? '#5fe0d2' : '#ff7a4d'; g.strokeStyle = '#1b0a24'; g.lineWidth = 2; g.beginPath(); if (opp) g.rect(X(p.x) - 7, Z(p.z) - 7, 14, 14); else g.arc(X(p.x), Z(p.z), 8, 0, 7); g.fill(); g.stroke(); if (p === M.ctrl) { g.strokeStyle = '#ffe14a'; g.lineWidth = 4; g.beginPath(); g.arc(X(p.x), Z(p.z), 14, 0, 7); g.stroke(); } }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(M.ball.x), Z(M.ball.z), 6, 0, 7); g.fill();
  }
  const plate = (id, p) => { const e = $(id); if (e.dataset.p === p.id + p.name) return; e.dataset.p = p.id + p.name; e.querySelector('.cond').outerHTML = cond(p); e.querySelector('b').textContent = p.num; e.querySelector('span').textContent = p.name; e.querySelector('small').textContent = p.role; e.dataset.r = p.role === 'GK' ? 'g' : p.role[1] === 'B' ? 'd' : p.role[1] === 'M' ? 'm' : 'f'; };
  const HELP = [['S', 'pass'], ['A', 'long pass, cross'], ['Q', 'through ball'], ['D', 'shoot (hold)'], ['Space', 'sprint'], ['E', 'close control']], HELPD = [['S', 'close down'], ['A', 'slide tackle'], ['W', 'keeper out'], ['D', 'team-mate press'], ['Q', 'change player'], ['Space', 'sprint']], HELPS = { freekick: [['Left / Right', 'pick a corner'], ['D', 'shoot (hold)'], ['Back + D', 'curl it'], ['S', 'short pass'], ['A', 'cross']], throwin: [['Arrows', 'aim'], ['S', 'short throw'], ['A', 'long throw']], penalty: [['Left / Right', 'pick a corner'], ['D', 'hold, then let go']] };
  const ONPAD = { S: 'Pass', A: 'Long', Q: 'Through', D: 'Shoot', Arrows: 'Stick', 'Left / Right': 'Stick', 'Back + D': 'Back + Shoot' }; let hudKey = '';
  function hud(dt) {
    $('sc').textContent = `${M.score[0]} : ${M.score[1]}`; const lim = M.half * 2700, c = Math.min(M.clock, lim), ex = M.clock > lim ? `+${Math.floor((M.clock - lim) / 60) + 1}` : ''; $('clock').textContent = `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(Math.floor(c % 60)).padStart(2, '0')}`; $('half').textContent = (M.half === 1 ? '1st' : '2nd') + (ex ? ' ' + ex : '');
    plate('me', M.ctrl); $('me').querySelector('.st i').style.width = M.ctrl.stam * 100 + '%'; const ch = M.charge; $('pw').style.visibility = ch ? 'visible' : 'hidden'; const tg = $('tag'), ax = R.tagX, off = ax < .02 || ax > .98; tg.textContent = off ? (ax < .5 ? '◀ ' + M.ctrl.name : M.ctrl.name + ' ▶') : M.ctrl.name; tg.style.left = clamp(ax, .07, .93) * 100 + '%'; tg.style.top = clamp(R.tagY, .12, .7) * 100 + '%'; if (ch) $('pw').firstChild.style.width = clamp(ch.t / (ch.k === 'shoot' ? PHYS.chargeShot : PHYS.chargePass), 0, 1) * 100 + '%';
    const o = M.ball.owner && M.ball.owner.team !== side ? M.ball.owner : lastOpp || M.players[side ? 9 : 20]; lastOpp = o; plate('op', o); $('radar').style.opacity = M.ball.z > 22 ? .55 : 1; radar(); if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
    touch.names(); const s = M.phase === 'set' && M.sp.team === side ? (M.sp.type === 'freekick' && !low ? HELP : HELPS[M.sp.type] || HELP) : M.attackMode() ? HELP : HELPD, key = s[0][1] + s.length; $('hint').style.opacity = M.half === 1 && M.t < 40 && !touch.on || M.phase === 'set' && low ? 1 : 0; if (key !== hudKey) { hudKey = key; $('hint').innerHTML = s.map(([a, b]) => `<div><kbd>${touch.on ? ONPAD[a] || a : a}</kbd> ${b}</div>`).join(''); }
  }

  // a low camera behind the taker for our own free kicks near goal, corners and penalties
  function setCam(dt) {
    const s = M.sp, want = mode === 'match' && M.phase === 'set' && (s.type === 'penalty' || s.type === 'corner' || (s.type === 'freekick' && M.own(s.team, s.x) > 14));
    if (want) { if (!low) { const gx = M.dir[s.team] * HL, a = s.type === 'corner' ? Math.atan2(-s.z * .86, gx - M.dir[s.team] * 9 - s.x) : Math.atan2(-s.z, gx - s.x); low = { x: s.x, z: s.z, a, back: s.type === 'penalty' ? 8 : 7.5, up: s.type === 'corner' ? 3.4 : 2.7 }; } lowT = s.type === 'penalty' ? 1.3 : .7; }
    else if (low && (M.phase !== 'play' || (lowT -= dt) <= 0)) { low = null; R.snapCam(clamp(M.ball.x, -39, 39), clamp(M.ball.z, -30, 30) * .7); }
  }

  // ---------- loop ----------
  const DT = 1 / 60;
  function tick(dt) { advance(dt); filmFrame(dt); }
  function advance(dt) { // advance and draw by dt seconds; also used by the automated tests
    if (touch.wasMatch !== (mode === 'match')) fit(); if (on && mode === 'match') stayInTouch(dt); gamepad(); const menu = mode !== 'match', stop = paused || !$('stats').hidden || !$('squad').hidden || !$('clips').hidden;
    if (rep) { const cut = rep.cuts ? rep.cuts[rep.cut] : [0, rep.f.length - 1, .62, 'side']; if (!paused) rep.i += dt * 60 * cut[2]; if (rep.i >= cut[1] && rep.cuts && rep.cut < rep.cuts.length - 1) { rep.cut++; rep.i = rep.cuts[rep.cut][0]; rep.hit = false; } if (rep.i >= rep.f.length - 1) endReplay(); else { const f = rep.f[rep.i | 0]; if (f.goal && !rep.hit) { rep.hit = true; R.hitNet(f.ball.x, f.ball.z); } R.draw({ ...f, view: 'replay', angle: cut[3], gx: rep.gx, k: rep.i % 1 }, paused ? 0 : dt * cut[2]); return; } }
    if (!menu && on) { if (!onlineTick(dt)) { if (!rep) drawAll(dt, true); return; } } else if (!stop) { acc += Math.min(dt, .1) * (menu ? 1 : pace()); while (acc >= DT) { acc -= DT; M.step(DT, menu ? {} : input()); if (!menu) record(); events(); if (M.phase === 'half' || M.phase === 'full') { if (menu) demo(); acc = 0; break; } } }
    if (rep) return; drawAll(dt, stop);
  }
  function drawAll(dt, stop) {
    const menu = mode !== 'match';
    if (!menu && !stop && repAt && M.t > repAt && M.phase === 'goal') { beginReplay(); if (rep) return; } if (!menu && M.phase !== 'goal') $('goal').hidden = true; const star = !menu && M.phase === 'goal' && M.t > cheerAt && M.scorer, sad = star && M.t > cheerAt + 3.5 ? M.loser : null; if (star && !$('goal').hidden) { $('goal').hidden = true; const n = M.goals.filter(g => g.p === star && g.name === star.name && !g.og).length; banner('', 2.8); $('banner').className = 'hud strip'; $('banner').innerHTML = `<div><canvas></canvas><i>${esc(star.role)}</i>${star.num}&ensp;${esc(star.name)}<small>${esc(teams[star.team].name)}</small></div><p>Goals today&emsp;${n}</p>`; shirt($('banner').querySelector('canvas'), teams[star.team], star.num); } if (!stop) setCam(dt); const carded = !menu && M.phase === 'dead' && M.t < refT; if (!menu) { chrome(!star && !carded); $('banner').style.top = star || carded ? 'calc(80*var(--vh))' : ''; $('tag').hidden = !!star || !!low || carded; }
    const danger = clamp((Math.abs(M.ball.x) - 22) / 30, 0, 1); R.excite = lerp(R.excite, M.phase === 'goal' ? 1 : danger * .45, 1 - Math.exp(-3 * dt)); if (!menu && !stop && (hintT += dt) > .3) { hintT = 0; snd.setCrowd(.22 + danger * .5 + (M.phase === 'goal' ? .6 : 0)); }
    const stand = !menu && M.phase === 'goal' && !star && !$('goal').hidden; $('arms').style.display = stand ? '' : 'none'; if (stand) { chrome(false); }
    const set = !menu && M.phase === 'set' && M.sp.team === side && !M.sp.taken ? M.sp : null, V = on?.guest && !menu ? on.guest.shown() : M, as = p => p && V !== M ? V.players[p.id] : p; R.draw({ taker: !menu && M.phase === 'set' && (M.sp.type === 'freekick' || M.sp.type === 'penalty') && !M.sp.taken ? as(M.sp.taker) : null, players: V.players, ball: V.ball, ctrl: menu ? null : as(M.ctrl), holder: holder(), set, wide: M.phase === 'set' && M.sp.type === 'corner', k: acc / DT, sad: as(sad), view: menu ? 'menu' : sad ? 'sad' : star ? 'cheer' : carded ? 'ref' : stand ? 'stand' : low ? 'low' : null, low, star: as(star) }, stop ? 0 : dt); if (!menu) hud(stop ? 0 : dt);
  }
  function fit() { touch.layout(mode === 'match'); R.resize(...touch.size(), touch.on); }
  // a phone that cannot keep up gets a smaller picture; if that does not help, the picture goes back as it was
  const pf = { n: 0, t: 0, before: 0, done: false };
  function pacePicture(dt) {
    if (!touch.on || pf.done || mode !== 'match' || paused || document.hidden || !$('stats').hidden) return; pf.t += dt; if (++pf.n < 120 && pf.t < 3) return; const ms = pf.t / pf.n * 1000; pf.n = pf.t = 0;
    if (pf.before) { if (ms > pf.before * .92) { R.scale = pf.was; pf.done = true; R.resize(...touch.size(), true); return; } pf.before = 0; }
    if (ms > 21 && R.scale > .5) { pf.before = ms; pf.was = R.scale; R.scale = Math.max(.5, R.scale - .2); R.resize(...touch.size(), true); }
  }
  function loop(t) { const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; pacePicture(dt); if (!window.GHF_MANUAL) tick(dt); requestAnimationFrame(loop); }

  $('go').onclick = () => { snd.start(); toMenu('pick'); }; $('back').onclick = () => { if (on) quitOnline(); else toMenu('title'); }; $('kick').onclick = () => { snd.start(); if (on) return pressReady(); start(); }; $('resume').onclick = () => { snd.start(); togglePause(); }; $('pad').addEventListener('touchend', () => { if (snd.c && snd.c.state !== 'running') snd.c.resume(); }); $('quit').onclick = () => { if (on) quitOnline(); else toMenu('pick'); }; $('sMenu').onclick = () => { if (on) { on.net.tell({ k: 'lobby' }); toLobby(); } else toMenu('pick'); }; $('pPic').onclick = $('oPic').onclick = picture;
  $('sNext').onclick = () => { if (on) return pressAgain(); if (M.phase === 'half') { M.secondHalf(); rec = []; show(''); snd.whistle(1); } else start(); };
  $('oLen').onclick = () => { opt.len = (opt.len + 1) % LEN.length; save(); mine(); drawPick(); }; $('oForm').onclick = () => { opt.form = (opt.form + 1) % FORMS.length; save(); mine(); drawPick(); }; $('oLev').onclick = () => { opt.lev = (opt.lev + 1) % 3; save(); drawPick(); };
  $('oCam').onclick = () => { opt.close = 1 - opt.close; R.close = !!opt.close; save(); drawPick(); };
  document.querySelectorAll('.ver').forEach(e => e.textContent = VERSION);
  // ---------- your own crest and shirt logo ----------
  const clubNow = n => TEAMS[n ? (on ? on.net.friend?.club : opt.b) : opt.a];
  function drawOwn() {
    $('wRows').innerHTML = [0, 1].map(n => { const T = clubNow(n); if (!T) return ''; return `<div class="own"><h3>${esc(T.name)}</h3>` + [['crest', 'Crest'], ['logo', 'Shirt logo']].map(([k, t]) => `<div class="ownr"><canvas width="96" height="72" data-c="${T.code}" data-k="${k}"></canvas><span>${t}</span><label class="file">Choose<input type="file" accept="image/*" data-c="${T.code}" data-k="${k}" aria-label="${t} for ${esc(T.name)}"></label>${Own.get(T.code, k) ? `<button class="alt" data-c="${T.code}" data-x="${k}" aria-label="Remove ${t.toLowerCase()} of ${esc(T.name)}">Remove</button>` : ''}</div>`).join('') + '</div>'; }).join('');
    $('wRows').querySelectorAll('canvas').forEach(c => { const p = Own.get(c.dataset.c, c.dataset.k), g = c.getContext('2d'); if (p) Own.draw(g, p, 48, 36, 92, 68); else { g.strokeStyle = '#fff6'; g.setLineDash([6, 6]); g.lineWidth = 2; g.strokeRect(14, 4, 68, 64); } });
  }
  const dress = () => { if (mode !== 'match') { R.setTeams(teams); drawPick(); } };
  $('oOwn').onclick = () => { $('wMsg').textContent = ''; drawOwn(); show('own'); $('wBack').focus({ preventScroll: true }); }; $('wBack').onclick = () => { drawPick(); show('pick'); };
  $('wRows').onchange = async e => { const i = e.target, f = i.files && i.files[0]; if (!f) return; const { c, k } = i.dataset; try { const kept = await Own.set(c, k, f); $('wMsg').textContent = kept ? 'Saved on this device.' : 'It will show until you close the game: this browser would not save it.'; } catch { $('wMsg').textContent = 'That file could not be opened as a picture. Try a PNG or JPG.'; } drawOwn(); dress(); };
  $('wRows').onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; Own.drop(b.dataset.c, b.dataset.x); $('wMsg').textContent = 'Removed.'; drawOwn(); dress(); };
  Own.load().then(n => { if (n) dress(); });
  $('oTime').onclick = () => { opt.night = 1 - opt.night; R.setNight(!!opt.night); save(); mine(); drawPick(); };
  $('oPace').onclick = () => { opt.speed = 1 - opt.speed; save(); mine(); drawPick(); };
  $('vs').onclick = e => { const b = e.target.closest('button'); if (!b) return; const { k, d } = b.dataset, o = k === 'a' ? 'b' : 'a'; do opt[k] = (opt[k] + +d + TEAMS.length) % TEAMS.length; while (opt[k] === (on ? on.net.friend?.club : opt[o])); save(); mine(); drawPick(); $('vs').querySelector(`[data-k=${k}][data-d="${d}"]`).focus(); snd.blip(1); };
  document.querySelectorAll('[data-act=sound]').forEach(b => b.onclick = sound);
  // ---------- recording ----------
  const live = () => mode === 'match' && !paused && $('stats').hidden && $('squad').hidden && $('clips').hidden && !rep?.reel, mins = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; let clipsFrom = 'pick', filmSec = -1, saver = null;
  function filmFrame(dt) {
    if (film.state !== 'on') return; film.frame(live(), dt, (g, w, h) => TV.paint(g, w, h, { canvas: R.canvas, R, teams }));
    const s = film.T | 0; if (s !== filmSec) { filmSec = s; $('rec').textContent = mins(s); if (!$('pick').hidden) filmLabels(); } if (film.T > film.limit) { banner('Recording is full. The videos will be in the pause menu', 4); makeVideos(false); }
  }
  function filmLabels() {
    const st = film.state, on = st === 'on'; $('rec').hidden = !on; $('oRec').innerHTML = `Record video<b>${on ? 'On' + (film.T >= 1 ? ', ' + mins(film.T) : '') : st === 'making' ? 'Making videos' : 'Off'}</b>`; $('pRec').textContent = on ? 'Stop recording, make videos' : st === 'making' ? 'Making videos…' : 'Record video'; $('sRec').hidden = !on; for (const i of ['oRec', 'pRec']) $(i).disabled = st === 'making' || st === 'starting'; for (const i of ['oVid', 'pVid', 'sVid']) $(i).hidden = !film.videos.length && st !== 'making';
  }
  const filmSays = t => { if (mode === 'match' && !paused) banner(t, 4); else $(mode === 'match' ? 'pMsg' : 'lMsg').textContent = t; };
  async function toggleFilm() {
    if (film.state === 'on') return film.T < 1 ? dropFilm() : makeVideos(true); if (film.state !== 'off') return; const wide = touch.on ? [Math.max(innerWidth, innerHeight), Math.min(innerWidth, innerHeight)] : touch.size(), p = film.start(...wide, touch.on); filmLabels();
    try { await p; filmSec = -1; filmSays(mode === 'match' ? 'Recording' : 'Recording starts at kick-off. Turn it off to get your videos.'); } catch (e) { filmSays(e.message); } filmLabels();
  }
  async function dropFilm() { await film.stop(); filmLabels(); filmSays('Recording is off.'); }
  function openClips() { clipsFrom = mode !== 'match' ? 'pick' : !$('stats').hidden ? 'stats' : 'pause'; if (live()) togglePause(); drawClips(); show('clips'); }
  function closeClips() { $('vPlay').pause(); if (clipsFrom === 'pick') drawPick(); filmLabels(); show(clipsFrom); }
  async function makeVideos(open) {
    const job = film.stop((i, n) => { $('vMsg').textContent = i < n ? `Making video ${i + 1} of ${n}…` : ''; }); $('vMsg').textContent = 'Making your videos…'; filmLabels(); if (open) openClips(); let bad = '';
    try { await job; } catch (e) { bad = e.some ? e.message : 'The videos could not be made. ' + e.message; } filmLabels(); $('vMsg').textContent = bad; drawClips(); if (!$('clips').hidden && !bad) $('vRows').querySelector('[data-s]')?.focus({ preventScroll: true });
  }
  function drawClips() {
    const V = film.videos, busy = film.state === 'making'; $('vTitle').textContent = busy ? 'Making your videos' : V.length ? 'Your videos are ready' : 'Your videos'; $('vNote').textContent = V.length && !busy ? 'Save a video, then add it to a post on X. They stay here until you record again or close the game.' : ''; $('vPlay').hidden = busy || !V.length;
    $('vRows').innerHTML = busy ? '' : V.map((v, i) => `<div class="clip"><span><b>${esc(v.title)}</b>${mins(Math.round(v.secs))}, ${Math.max(1, Math.round(v.blob.size / 1e6))} MB</span><button class="alt" data-w="${i}" aria-label="Watch ${esc(v.title)}">Watch</button><button data-s="${i}" aria-label="Save ${esc(v.title)}">Save</button></div>`).join(''); if (V.length && !busy) { if ($('vPlay').src !== V[0].url) $('vPlay').src = V[0].url; } else $('vPlay').removeAttribute('src');
  }
  async function saveClip(v) {
    if (!window.claude?.use) { const a = document.createElement('a'); a.href = v.url; a.download = v.file; a.click(); return; }
    const d = await (saver ||= window.claude.use('downloads').catch(() => null)); if (!d) { $('vMsg').textContent = 'Saving is not available here. Open the game on claude.ai, signed in.'; return; }
    try { await d.save({ filename: v.file, data: v.blob }); $('vMsg').textContent = `Saved: ${v.title}`; } catch (e) { $('vMsg').textContent = e?.code === 'declined' ? 'Not saved.' : e?.code === 'rate_limited' ? 'One save at a time. Try again in a moment.' : e?.code === 'host_unavailable' ? 'This app can’t save files. Open the game in a browser to save the video.' : 'The video could not be saved. Try again.'; }
  }
  $('oRec').onclick = toggleFilm; $('pRec').onclick = () => { snd.start(); toggleFilm(); }; $('sRec').onclick = () => makeVideos(true); $('oVid').onclick = $('pVid').onclick = $('sVid').onclick = openClips; $('vBack').onclick = closeClips;
  $('vRows').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) return saveClip(film.videos[+b.dataset.s]); const p = $('vPlay'); p.src = film.videos[+b.dataset.w].url; p.play().catch(() => { }); p.scrollIntoView({ block: 'nearest' }); };
  filmLabels(); if (window.claude?.use) saver = window.claude.use('downloads').catch(() => null);
  // ---------- username and leaderboard ----------
  const scores = new Scores(() => { if (!$('board').hidden) drawBoard(); if (scores.name && !$('name').hidden && !$('nIn').value && !nameFor) show('title'); }); let nameFor = null, room = null, roomReady = null;
  function askName(then) { nameFor = then; $('nIn').value = scores.name; $('nMsg').textContent = ''; show('name'); $('nIn').focus(); }
  $('nForm').onsubmit = e => { e.preventDefault(); const n = cleanName($('nIn').value); if (n.length < 2) { $('nMsg').textContent = 'Use at least two letters or numbers.'; return; } if (scores.taken(n)) { $('nMsg').textContent = `${n} is already on the leaderboard. Pick another.`; return; } scores.rename(n); $('nIn').blur(); const f = nameFor; nameFor = null; if (f) f(); else if (joining) join(joining); else show('title'); };
  function drawBoard() {
    const R0 = scores.rows, wait = scores.waiting().filter(e => e.g).reduce((a, e) => a + e.g, 0);
    $('bMsg').textContent = scores.state === 'off' ? 'The leaderboard only works on the Claude page, signed in. Your goals are kept in this browser until then.' : scores.state === 'loading' ? 'Loading…' : scores.state === 'slow' ? 'The leaderboard can’t be reached right now. Still trying.' : wait && !scores.writes ? `${wait} of your goals will be added the next time the game’s owner has it open too.` : 'Goals scored in every match, against the computer and against friends.';
    $('bRows').innerHTML = R0 && R0.length ? `<table><tr><th></th><th>Player</th><th>Goals</th><th>Matches</th><th>Wins</th></tr>${R0.slice(0, 100).map((r, i) => `<tr${r.id === scores.uid ? ' class="self"' : ''}><td>${1 + R0.findIndex(q => q.goals === r.goals)}</td><td>${esc(r.name)}</td><td>${+r.goals}</td><td>${+r.played}</td><td>${+r.won}</td></tr>`).join('')}</table>` : scores.state === 'on' ? '<p>No goals yet. Finish a match and you’re first.</p>' : '';
  }
  $('goBoard').onclick = () => { drawBoard(); show('board'); }; $('bBack').onclick = () => show('title'); $('bName').onclick = () => askName(() => { drawBoard(); show('board'); });

  // ---------- online: the lobby ----------
  let joining = null; const names = () => [scores.name || 'You', on?.net.friend?.name || 'Your friend'], freeze = m => { $('lMsg').textContent = m; };
  const hashCode = () => (/^#m-([a-z0-9]{4,12})$/.exec(location.hash) || [])[1] || null;
  function connect() {
    roomReady = window.claude?.use ? Promise.race([window.claude.use('room').catch(() => null), new Promise(r => setTimeout(() => r(null), 20000))]) : Promise.resolve(null);
    roomReady.then(r => { room = r; scores.connect(r); }); joining = hashCode(); if (joining && scores.name) join(joining); addEventListener('hashchange', () => { const c = hashCode(); if (c && c !== on?.net.code && mode !== 'match') { joining = c; if (scores.name) { if (on) quitOnline(); join(c); } } });
  }
  const mySide = () => ({ name: scores.name, club: opt.a, form: opt.form, ready: !!on?.ready });
  function mine() { if (!on || mode === 'match') return; on.ready = false; if (!side) on.set = { len: opt.len, night: opt.night, speed: opt.speed }; on.net.set({ ...mySide(), ...(side ? {} : { set: on.set }) }); drawPick(); }
  async function openLobby(role, code) {
    side = role === 'host' ? 0 : 1; mode = 'pick'; on = { net: null, set: { len: opt.len, night: opt.night, speed: opt.speed }, ready: false, wait: 'Connecting…' }; const here = on;
    here.net = new Online(null, { friend: onFriend, data: onData, told: onTold, lost: onLost, full: () => { quitOnline(); notice('That match already has two players.'); } }); here.net.code = code; drawPick(); show('pick');
    const r = await roomReady; if (on !== here) return; if (!r) { quitOnline(); notice('Online play needs the Claude page, signed in, and an invitation from the game’s owner.'); return; }
    try { here.net.lobby = r; await here.net.open(code, role, { ...mySide(), ...(side ? {} : { set: on.set }) }); if (on !== here) return; here.wait = ''; if (!side) drawPick(); }
    catch (e) { if (on === here) { quitOnline(); notice(e?.code === 'not_permitted' || e?.code === 'not_granted' ? 'You need an invitation from the game’s owner to play online.' : 'Could not connect. Try again in a moment.'); } }
  }
  const notice = t => { $('err').textContent = t; };
  $('friend').onclick = () => { snd.start(); notice(''); if (!scores.name) return askName(() => openLobby('host', Online.code())); openLobby('host', Online.code()); };
  function join(code) { joining = null; notice(''); openLobby('guest', code); }
  function lobbyText() {
    const F = on?.net.friend, here = F && !F.away; $('pTitle').textContent = on ? (here ? `${names()[0]} v ${F.name}` : side ? 'Joining the match' : 'Play a friend online') : 'Choose the clubs'; $('invite').hidden = !on || side === 1 || !!here; $('pick').querySelector('.keys').hidden = !$('invite').hidden; $('back').textContent = on ? 'Leave' : 'Back';
    if (!on) { $('kick').textContent = 'Kick off'; $('kick').disabled = false; return freeze(''); }
    $('iText').textContent = 'Send this link to your friend. They need an invitation to the game first: press Share, add their email as a Viewer, and they sign in to Claude.'; $('iLink').textContent = on.net.link();
    const same = here && F.club === opt.a; $('kick').textContent = on.ready ? 'Not ready' : 'Ready'; $('kick').disabled = !here || same;
    freeze(on.wait || (here && F.v !== PROTO ? 'You two have different versions of the game open. Both reload the page.' : !here ? (side ? 'Looking for your friend’s match…' : 'Waiting for your friend to join…') : same ? 'You both picked the same club. One of you has to change.' : on.ready ? `Waiting for ${F.name} to press Ready…` : F.ready ? `${F.name} is ready.` : 'Pick your club, then press Ready.'));
  }
  $('iCopy').onclick = async () => { const b = $('iCopy'); try { await navigator.clipboard.writeText(on.net.link()); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('iLink')); b.textContent = touch.on ? 'Hold the link to copy' : 'Press Cmd+C'; } setTimeout(() => b.textContent = 'Copy link', 2000); };
  function pressReady() { on.ready = !on.ready; on.net.set({ ready: on.ready }); drawPick(); tryStart(); }
  function tryStart() { const F = on?.net.friend; if (side || mode === 'match' || !on.ready || !F || F.away || !F.ready || F.v !== PROTO || F.club === opt.a) return; kickoff(); }
  function kickoff() { const F = on.net.friend; const go = { id: Math.random().toString(36).slice(2, 8), seed: (Math.random() * 1e6 | 0) + 1, clubs: [opt.a, F.club], forms: [opt.form, F.form], set: on.set, ops: [] }; on.net.set({ go, s: null, hold: '', ready: false }); startOnline(go); }

  // ---------- online: the match ----------
  function validGo(g) { return g && typeof g.id === 'string' && Number.isInteger(g.seed) && [g.clubs, g.forms].every(a => Array.isArray(a) && a.length === 2) && g.clubs.every(c => TEAMS[c]) && g.forms.every(f => FORMS[f]) && g.set && LEN[g.set.len] && PACE[g.set.speed] && Array.isArray(g.ops); }
  function startOnline(go) {
    on.go = go; on.set = go.set; on.ready = false; on.stuck = 0; on.hold = ''; teams = [TEAMS[go.clubs[0]], Kits.away(TEAMS[go.clubs[0]], TEAMS[go.clubs[1]])]; R.setNight(!!go.set.night);
    M = new Match({ teams, human: true, duo: true, view: side, halfMin: LEN[go.set.len], seed: go.seed, forms: go.forms }); on.net.locked = true; on.net.batch = true; on.host = on.guest = null;
    if (side) { on.guest = new NetGuest(M); on.net.set({ ready: false, f: null, hold: '' }); } else { on.host = new NetHost(M); on.sess = on.net.friend.id; }
    begin(); if (side) { M.events.length = 0; for (const op of go.ops) doOp(op); } heldFor = ''; $('net').hidden = false; $('net').textContent = '';
  }
  function doOp(op) { if (!Array.isArray(op) || !(op[1] === 0 || op[1] === 1)) return; if (op[0] === 'form' && FORMS[op[2]]) M.setForm(op[1], op[2]); else if (op[0] === 'sub' && M.players[op[1] * 11 + op[2]] && M.bench[op[1]][op[3]] && !M.bench[op[1]][op[3]].used) { M.queue[op[1]] = M.queue[op[1]].filter(q => q.i !== op[2]); M.swapIn(op[1], op[2], op[3]); events(); } }
  function noteOp(op) { const O = on.go.ops, l = O[O.length - 1]; if (op[0] === 'form' && l && l[0] === 'form' && l[1] === op[1]) O.pop(); O.push(op); on.net.set({ go: on.go }); }
  function onFriend(F, { anew, back }) {
    if (!on) return; if (F.set && side && mode !== 'match' && LEN[F.set.len] && PACE[F.set.speed]) on.set = { len: F.set.len, night: F.set.night ? 1 : 0, speed: F.set.speed };
    if (mode === 'match') { if (side && anew && on.go && F.go?.id !== on.go.id) return friendLeft(); if (!side && on.host && on.sess !== F.id) { on.sess = F.id; Object.assign(on.host, { q: [], got: 0, ack: 0, last: [0, 0, 0] }); } return; }
    if (side && validGo(F.go) && F.go.id !== on.done && F.v === PROTO) return startOnline(F.go);
    const key = [F.name, F.club, F.ready, F.v, JSON.stringify(on.set), F.away].join(); if (key !== on.key || anew || back) { on.key = key; drawPick(); if ($('pick').hidden) show('pick'); } tryStart();
  }
  function onData(d) { if (mode !== 'match' || !on) return; if (on.host) { if (d.f?.g === on.go.id) on.host.receive(d.f); } else if (on.guest && d.s && d.go?.id === on.go.id) on.guest.receive(d.s); }
  const QUIET = ['kick', 'touch', 'bounce', 'tackle', 'slide', 'catch', 'shot', 'whistle0'];   // the friend's page hears these from its own copy of the match, at once
  function onTold(m) {
    if (!on || !m || typeof m !== 'object') return;
    if (m.k === 'lobby') { if (mode === 'match') toLobby(`${names()[1]} went back to the clubs.`); return; } if (mode !== 'match') return;
    if (m.k === 'again') { on.friendAgain = true; $('sWait').textContent = `${names()[1]} is ready.`; return bothAgain(); }
    if (m.k === 'skip') { if (rep && !rep.reel) endReplay(true); return; }
    if (on.host) { if (m.k === 'form' && FORMS[m.f]) { M.setForm(1, m.f); noteOp(['form', 1, m.f]); } else if (m.k === 'sub' && m.i >= 0 && m.i < 11) M.askSub(1, m.i, m.b >= 0 ? m.b : undefined); return; }
    if (m.k === 'op') return doOp(m.op); if (m.k === 'second') { rec = []; show(''); snd.whistle(1); return; }
    if (m.k === 'ev' && m.e && typeof m.e.type === 'string') { const e = deref(M, m.e); if (e.type === 'sub') return doOp(['sub', e.team, e.i, e.b]); if (e.type === 'goal') M.goals.push(e); if ((e.type === 'half' || e.type === 'full') && Array.isArray(e.stats)) { M.stats = e.stats; M.score = e.score; if (rep) endReplay(true); paused = false; } if (['foul', 'save', 'card', 'miss', 'penalty', 'offside'].includes(e.type) && e.type !== 'penalty' && !e.p) return; events([e]); }
  }
  function onLost(why, name) { if (!on) return; if (why === 'bye' && mode === 'match') return friendLeft(name); if (why === 'closed') { quitOnline(); return notice('The connection to the game closed.'); } if (mode !== 'match') { on.net.friend = null; on.ready = false; on.net.set({ ready: false }); drawPick(); } }
  function friendLeft(n = names()[1]) { quitOnline(); notice(`${n} left the match.`); }
  function quitOnline() { if (!on) return; const o = on; if (mode === 'match') o.net.tell({ k: 'lobby' }); on = null; side = 0; o.net.leave(); try { history.replaceState(null, '', '#'); } catch { } toMenu('title'); }
  function toLobby(msg) { const F = on.net.friend, set = { len: opt.len, night: opt.night, speed: opt.speed }, was = side; on.done = on.go?.id; on.host = on.guest = null; on.ready = false; on.key = ''; on.net.batch = false; on.net.locked = false; const keep = on; toMenu('title'); on = keep; side = was; mode = 'pick'; if (!side) on.set = set; on.net.set({ go: null, s: null, f: null, hold: '', ...mySide(), ...(side ? {} : { set }) }); if (!F || F.away) on.net.friend = null; show('pick'); drawPick(); if (msg) freeze(msg); }
  function pressAgain() { on.again = true; $('sNext').disabled = true; $('sWait').textContent = `Waiting for ${names()[1]}…`; on.net.tell({ k: 'again' }); bothAgain(); }
  function bothAgain() {
    if (!on.again || !on.friendAgain) return; if (M.phase === 'half') { on.again = on.friendAgain = false; if (!side) { M.secondHalf(); on.host.resume(); rec = []; show(''); snd.whistle(1); on.net.tell({ k: 'second' }); } }
    else { on.done = on.go.id; if (!side) kickoff(); else { on.host = on.guest = null; mode = 'pick'; on.net.set({ f: null }); $('sWait').textContent = 'Starting…'; } }
  }
  const HOLD = { pause: n => `${n} paused the match`, away: n => `Waiting for ${n}`, replay: () => '' };
  let heldFor = null;
  function stayInTouch(dt) {   // also while the match stands still
    on.sent = (on.sent || 0) + dt; if (on.guest && rep && !rep.reel && !on.net.friend?.hold && M.phase !== 'goal') endReplay(true);
    if (on.sent > .3) { on.sent = 0; const P = on.net.post; if (P.out.length || on.net.dirty || P.seen !== on.toldSeen) { on.toldSeen = P.seen; if (on.host) on.net.set({ s: on.host.state() }); on.net.push(); } }
  }
  // moves an online match on by dt seconds. Returns false while it stands still
  function onlineTick(dt) {
    const F = on.net.friend, gone = !F || F.away; if (gone && on.net.lostAt && performance.now() - on.net.lostAt > 45000) { friendLeft(); return false; }
    const theirs = gone || F.hidden ? 'away' : F.hold, over = !$('stats').hidden || (!$('squad').hidden && squadFrom === 'stats') || (!$('clips').hidden && clipsFrom === 'stats'), dry = on.host && on.host.waited > 90 && !on.host.q.length ? 'away' : '', why = theirs || dry;
    if (!over && why !== heldFor) { heldFor = why; const t = why && HOLD[why] ? HOLD[why](names()[1]) : ''; if (t) banner(t, 9999); else if (!rep) $('banner').hidden = true; if (!why && on.host) on.host.resume(); }
    const still = paused || over || why || (on.host && rep); let moved = false; 
    if (on.guest && !rep && repAt && theirs === 'replay' && !paused) { beginReplay(); return false; }
    if (!still) { acc += Math.min(dt, .1) * pace() * (on.guest ? on.guest.rate : 1); while (acc >= DT) { acc -= DT; if (on.host) { on.host.step(input()); record(); const l = M.events.splice(0); for (const e of l) relay(e); events(l); if (rep || M.phase === 'half' || M.phase === 'full') { acc = 0; moved = true; break; } } else { const l = on.guest.step(input()); if (!l) { acc = 0; break; } record(); events(l.filter(e => QUIET.includes(e.type))); } moved = true; } }
    if (on.guest) on.guest.settle(dt);
    if (moved && (on.sent > .038 || !$('stats').hidden)) { on.sent = 0; on.net.set(on.host ? { s: on.host.state() } : { f: on.guest.frames(on.go.id) }); on.net.push(); } 
    if (on.guest && (on.netT = (on.netT || 0) + dt) > 1) { on.netT = 0; $('net').textContent = `Online, ${Math.round((on.guest.lag || 0) / 60 / pace() * 1000)} ms`; } else if (on.host && !$('net').textContent) $('net').textContent = 'Online';
    return !still;
  }
  function relay(e) { if (QUIET.includes(e.type)) return; const r = refs(M, e); if (e.type === 'sub') noteOp(['sub', e.team, e.i, e.b]); if (e.type === 'half' || e.type === 'full') { r.stats = refs(M, M.stats); r.score = M.score; } on.net.tell({ k: 'ev', e: r }); }
  document.addEventListener('visibilitychange', () => { touch.clear(); if (document.hidden && touch.on && !on && mode === 'match' && !paused) togglePause(); if (on && mode === 'match') { on.net.set({ hidden: document.hidden }, true); } });

  touch.start();
  const boot = () => { try { R = new Renderer($('c')); R.retro = opt.retro; R.close = !!opt.close; R.setNight(!!opt.night); fit(); demo(); if (scores.name) show('title'); else askName(null); connect(); addEventListener('resize', fit); window.GHF = { tick, get M() { return M; }, R, touch, get rep() { return rep; }, get mode() { return mode; }, get on() { return on; }, scores, film }; requestAnimationFrame(loop); } catch (e) { $('err').textContent = 'The 3D view could not start. This game needs WebGL turned on in the browser. (' + e.message + ')'; } };
  Promise.race([document.fonts?.load('40px "Changa One"').catch(() => { }), new Promise(r => setTimeout(r, 1500))]).then(boot);
}
