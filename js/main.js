{
  const VERSION = 'v17';
  const $ = i => document.getElementById(i), snd = new Sound(), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  let R, M, mode = 'title', paused = false, acc = 0, last = 0, teams, rec = [], rep = null, bannerT = 0, repAt = 0, cheerAt = 0, refT = 0, lowT = 0, low = null, lastOpp = null, hintT = 0;
  let opt = { a: 0, b: 1, len: 1, lev: 0, speed: 0, close: 0, night: 0, form: 0, retro: true }; try { opt = { ...opt, ...JSON.parse(localStorage.getItem('ghf') || '{}') }; } catch { }
  const save = () => { try { localStorage.setItem('ghf', JSON.stringify(opt)); } catch { } }, LEN = [2, 4, 6, 10], PACE = [['Quick', 1.2], ['Steady', 1]];

  // ---------- input ----------
  const KEYS = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyS: 'pass', KeyA: 'shoot', KeyD: 'loft', KeyW: 'through', Space: 'sprint', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyQ: 'switch', KeyE: 'close' };
  const held = {}, tap = {}, pad = {}; let padPrev = {};
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey) return; const k = KEYS[e.code];
    if (mode === 'match' && k) { e.preventDefault(); if (!e.repeat) { held[e.code] = performance.now(); tap[k] = true; if (rep && !['u', 'd', 'l', 'r', 'sprint'].includes(k)) endReplay(); } }
    if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); if (e.code === 'KeyM') sound(); if (e.code === 'KeyV') picture();
    if (mode !== 'match' || paused) menuKey(e);
  });
  addEventListener('keyup', e => { held[e.code] = false; }); addEventListener('blur', () => { for (const k in held) held[k] = false; if (mode === 'match' && !paused) togglePause(); });
  function menuKey(e) { // arrow keys walk the buttons on every menu
    const s = [...document.querySelectorAll('.screen')].find(x => !x.hidden); if (!s) return; const b = [...s.querySelectorAll('button')].filter(x => !x.disabled && !x.hidden && !x.closest('[hidden]')), i = b.indexOf(document.activeElement); if (s.id === 'squad' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); const cols = [['#qForm'], ['#qOn .on', '#qOn .man:not(:disabled)'], ['#qOff .man:not(:disabled)']], a = document.activeElement, at = a.closest('#qOn') ? 1 : a.closest('#qOff') ? 2 : 0, c = cols[(at + (e.code === 'ArrowRight' ? 1 : 2)) % 3]; for (const q of c) { const el = s.querySelector(q); if (el) { el.focus(); break; } } return snd.blip(); }
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code]; if (d) { e.preventDefault(); b[(i + d + b.length) % b.length].focus(); snd.blip(); }
  }
  function gamepad() {
    const g = [...(navigator.getGamepads?.() || [])].find(Boolean); for (const k in pad) delete pad[k]; if (!g) return; const p = i => g.buttons[i]?.pressed, dz = v => Math.abs(v) > .25 ? v : 0;
    Object.assign(pad, { pass: p(0), loft: p(1), shoot: p(2), through: p(3), switch: p(4), sprint: p(5) || p(7), close: p(6), mx: dz(g.axes[0] || 0) + (p(15) ? 1 : 0) - (p(14) ? 1 : 0), mz: dz(g.axes[1] || 0) + (p(13) ? 1 : 0) - (p(12) ? 1 : 0), start: p(9) });
    if (pad.start && !padPrev.start) togglePause(); if (pad.pass && !padPrev.pass) { if (rep) endReplay(); else if (mode !== 'match' || paused) { const s = [...document.querySelectorAll('.screen')].find(x => !x.hidden), a = document.activeElement; (s?.contains(a) && a.click ? a : s?.querySelector('button'))?.click(); } }
    const mv = Math.abs(pad.mx) > .6 ? Math.sign(pad.mx) : Math.abs(pad.mz) > .6 ? Math.sign(pad.mz) : 0; if (mv && !padPrev.mv && (mode !== 'match' || paused)) menuKey({ code: mv > 0 ? 'ArrowRight' : 'ArrowLeft', preventDefault() { } }); padPrev = { ...pad, mv };
  }
  let aim = null;
  function input() {
    const at = k => { let t = tap[k] ? 1 : 0; for (const c in KEYS) if (KEYS[c] === k && held[c]) t = Math.max(t, held[c]); return t; }, on = k => at(k) > 0, axis = (a, b) => Math.sign(at(a) - at(b)); let mx = axis('r', 'l'), mz = axis('d', 'u');   // both arrows of a pair down: the newer one counts const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const o = { mx: mx || clamp(pad.mx || 0, -1, 1), mz: mz || clamp(pad.mz || 0, -1, 1) }; if (low) { const c = Math.cos(low.a), s = Math.sin(low.a), X = o.mx, Y = o.mz; o.mx = -s * X - c * Y; o.mz = c * X - s * Y; } // behind the taker, up means forwards
    for (const k of ['pass', 'through', 'loft', 'shoot', 'switch', 'sprint', 'close']) o[k] = !!(on(k) || pad[k]); for (const k in tap) delete tap[k];
    // fingers never leave two arrows at the same instant: a kick still goes the way they pointed a moment ago
    const now = performance.now(), n = (o.mx ? 1 : 0) + (o.mz ? 1 : 0); if (n && (!aim || n >= aim.n || now - aim.t > 110 || o.mx * aim.mx + o.mz * aim.mz < .5)) aim = { mx: o.mx, mz: o.mz, n, t: now }; if (aim && now - aim.t < 160 && !low) { o.ax = aim.mx; o.az = aim.mz; } return o;
  }

  // ---------- screens ----------
  const show = id => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; $('ui').hidden = mode !== 'match'; if (id) (id === 'pick' ? $('kick') : $(id).querySelector('button'))?.focus({ preventScroll: true }); };
  const KEYHELP = [['Arrows', 'Move and aim', 'Move'], ['S', 'Short pass', 'Close down the ball'], ['W', 'Through ball', 'Goalkeeper comes out'], ['D', 'Long ball or cross', 'Slide tackle'], ['A', 'Shoot (hold for power)', 'Team-mate presses'], ['Space', 'Sprint', 'Sprint'], ['E', 'Close control', ''], ['Q', '', 'Change player'], ['Esc', 'Pause', 'Pause']];
  for (const k of document.querySelectorAll('.keys')) k.innerHTML = KEYHELP.map(([a, b, c]) => { const low = c.charAt(0).toLowerCase() + c.slice(1); return `<div><kbd>${a}</kbd><span>${b === c ? b : b && c ? b + '. Defending: ' + low : b || 'Defending: ' + low}</span></div>`; }).join('');
  function shirt(cv, T) {
    const g = cv.getContext('2d'), w = cv.width = 300, h = cv.height = 260, t = document.createElement('canvas'); t.width = 512; t.height = 230; Kits.paint(t.getContext('2d'), 512, 230, T, 10); g.clearRect(0, 0, w, h);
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
    $('vs').innerHTML = [['a', 'You', ''], ['b', 'Computer', 'cpu']].map(([k, who, c]) => { const T = TEAMS[opt[k]]; return `<div class="club ${c}"><button data-k="${k}" data-d="-1" aria-label="Previous club">◀</button><div>${who}<div class="duo"><canvas></canvas><canvas class="five" role="img" aria-label="${esc(AXES.map((a, i) => a + ' ' + Math.round(axis(T, i) * 100)).join(', '))}"></canvas></div><h3>${esc(T.name)}</h3></div><button data-k="${k}" data-d="1" aria-label="Next club">▶</button></div>`; }).join('');
    const c = $('vs').querySelectorAll('canvas:not(.five)'); $('vs').querySelectorAll('.five').forEach((v, i) => five(v, TEAMS[i ? opt.b : opt.a])); $('oForm').innerHTML = `Your formation<b>${FORMS[opt.form].name}</b>`; shirt(c[0], TEAMS[opt.a]); shirt(c[1], Kits.away(TEAMS[opt.a], TEAMS[opt.b])); $('oLen').innerHTML = `Match length<b>${LEN[opt.len]} minute halves</b>`; $('oLev').innerHTML = `Difficulty<b>${LEVELS[opt.lev].name}</b>`; $('oCam').innerHTML = `Camera<b>${opt.close ? 'Close' : 'Wide'}</b>`; $('oTime').innerHTML = `Kick-off<b>${opt.night ? 'Night, floodlit' : 'Evening sun'}</b>`; $('oPace').innerHTML = `Game speed<b>${PACE[opt.speed][0]}</b>`; picLabel();
  }
  const picLabel = () => { $('oPic').innerHTML = `Picture<b>${opt.retro ? 'Soft, like an old TV' : 'Sharp'}</b>`; $('pPic').textContent = opt.retro ? 'Picture: soft' : 'Picture: sharp'; };
  function picture() { opt.retro = !opt.retro; R.retro = opt.retro; R.resize(); save(); picLabel(); }
  function sound() { const on = snd.toggle(); document.querySelectorAll('[data-act=sound]').forEach(b => b.textContent = 'Sound: ' + (on ? 'on' : 'off')); }
  function togglePause() { if (mode !== 'match' || !$('stats').hidden || rep?.reel) return; if (!$('squad').hidden) return show(squadFrom); paused = !paused; show(paused ? 'pause' : ''); snd.setCrowd(paused ? 0 : .25); }

  // ---------- match ----------
  function demo() { const a = opt.a, b = (a + 3) % 8; teams = [TEAMS[a], Kits.away(TEAMS[a], TEAMS[b])]; M = new Match({ teams, human: false, halfMin: 10, forms: teams.map(T => T.form) }); R.setTeams(teams); }
  function start() {
    teams = [TEAMS[opt.a], Kits.away(TEAMS[opt.a], TEAMS[opt.b])]; M = new Match({ teams, human: true, halfMin: LEN[opt.len], level: opt.lev, forms: [opt.form, teams[1].form || 0] }); reel = []; R.setTeams(teams); R.snapCam(0, 0); mode = 'match'; paused = false; rec = []; rep = null; low = null; refT = 0; acc = 0; lastOpp = null; hintT = 0; for (const k in tap) delete tap[k];
    teams.forEach((T, i) => { $('n' + i).textContent = T.code; $('k' + i).style.background = T.c1; }); show(''); snd.music(false); snd.setCrowd(.35); snd.whistle(1); banner(`${teams[0].name} v ${teams[1].name}`, 3);
  }
  function toMenu(id) { mode = id; paused = false; low = null; rep = null; chrome(true); $('goal').hidden = $('banner').hidden = true; demo(); if (id === 'pick') drawPick(); show(id); snd.setCrowd(.1); snd.music(true); }
  const banner = (s, t = 1.6) => { $('banner').textContent = s; $('banner').hidden = false; bannerT = t; };
  const SET = { throwin: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', freekick: 'Free kick', penalty: 'Penalty' };
  function events() {
    for (const e of M.events.splice(0)) {
      if (mode !== 'match') { if (e.type === 'sub') R.swap(e.p); continue; }
      if (e.type === 'kick') snd.kick(e.pow); else if (e.type === 'touch') snd.kick(3); else if (e.type === 'whistle') snd.whistle(e.n); else if (e.type === 'post') { snd.post(); snd.gasp(); } else if (e.type === 'bounce') snd.kick(e.pow * .7); else if (e.type === 'tackle') snd.hiss(900, .09, .5); else if (e.type === 'slide') snd.hiss(2600, .4, .25); else if (e.type === 'catch') snd.hiss(600, .06, .5); else if (e.type === 'save') { snd.gasp(); banner(`Saved by ${e.p.name}`); } else if (e.type === 'miss') { snd.gasp(); miss = { t: M.t, p: e.p }; }
      else if (e.type === 'sub') { if (mode === 'match') { R.swap(e.p); banner(`${teams[e.team].name}: ${e.p.num} ${e.p.name} on, ${e.offNum} ${e.off} off`, 3); } } else if (e.type === 'out') { if (e.kind !== 'throwin') banner(`${SET[e.kind]}, ${teams[e.team].name}`); } else if (e.type === 'offside') banner('Offside'); else if (e.type === 'foul') banner(`Foul by ${e.p.name}` + (e.card ? `. ${e.card === 'red' ? 'Red' : 'Yellow'} card` : ''), 2); else if (e.type === 'card') { R.showCard(e.card); refT = M.t + 2.4; } else if (e.type === 'penalty') { banner('Penalty!', 2.2); snd.roar(.6); }
      else if (e.type === 'set') { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = ''; f.style.opacity = 0; })); R.snapCam(clamp(M.ball.x, -39, 39), clamp(M.ball.z, -30, 30) * (e.kind === 'corner' ? .3 : 1)); if (e.kind === 'goalkick' && miss && M.t - miss.t < 5) nearMiss(); miss = null; }
      else if (e.type === 'goal') { R.hitNet(M.ball.x, M.ball.z); snd.net(); snd.roar(e.team === 0 ? 1 : .55); $('goal').innerHTML = `<div class="card">${[0, 1].map(i => `<div><canvas></canvas><small>${esc(teams[i].name)}</small></div>`).join(`<b>${M.score[0]} - ${M.score[1]}</b>`)}</div><p>${e.min}'  ${e.og ? 'Own goal, ' : ''}${esc(e.name)}</p>`; $('goal').querySelectorAll('canvas').forEach((c, i) => shirt(c, teams[i])); $('goal').hidden = false; $('banner').hidden = true; repAt = M.t + 6.8; cheerAt = M.t + 1.7; }
      else if (e.type === 'half' || e.type === 'full') stats(e.type);
    }
  }
  // ---------- the team screen ----------
  let sel = -1, squadFrom = 'pause', reel = [];
  function drawSquad(focus) {
    const me = M.players.slice(0, 11), Q = M.queue[0], left = MAX_SUBS - M.subs[0] - Q.length, line = (p, k, i, due, off) => `<button class="man${due ? ' due' : ''}${k === 'on' && i === sel ? ' on' : ''}" data-${k}="${i}" ${off ? 'disabled' : ''}><b>${p.num}</b><small>${p.role}</small><span>${esc(p.name)}</span>${cond(p)}<em aria-label="Stamina ${Math.round((p.fit ?? 1) * 100)}%"><i style="width:${(p.fit ?? 1) * 100}%;background:${(p.fit ?? 1) < .65 ? '#ff8f3a' : '#a5e06a'}"></i></em></button>`;
    $('qOn').innerHTML = me.map((p, i) => line(p, 'on', i, Q.some(e => e.i === i), p.off)).join(''); $('qOff').innerHTML = M.bench[0].map((p, i) => line(p, 'off', i, Q.some(e => e.b === i), p.used)).join(''); $('qLeft').textContent = left === 1 ? '1 change left' : left + ' changes left'; $('qForm').innerHTML = `Formation<b>${FORMS[M.form[0]].name}</b>`;
    const c = $('qMap'), g = c.getContext('2d'); g.fillStyle = '#4f7a35'; g.fillRect(0, 0, 300, 400); g.strokeStyle = '#ffffff70'; g.lineWidth = 3; g.strokeRect(12, 12, 276, 376); g.strokeRect(75, 318, 150, 70); g.strokeRect(75, 12, 150, 70); g.beginPath(); g.moveTo(12, 200); g.lineTo(288, 200); g.stroke(); g.beginPath(); g.arc(150, 200, 36, 0, 7); g.stroke(); g.textAlign = 'center'; g.font = '700 19px "Barlow Semi Condensed",system-ui'; me.forEach((p, i) => { if (p.off) return; const x = 150 + p.w * 128, y = 376 - p.u * 410; g.fillStyle = i === sel ? '#ffb765' : teams[0].c1; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); g.strokeStyle = '#1b0a24'; g.stroke(); g.fillStyle = '#fff'; g.lineWidth = 4; g.strokeText(p.num, x, y + 7); g.fillText(p.num, x, y + 7); g.lineWidth = 3; });
    if (focus) $('squad').querySelector(focus)?.focus();
  }
  function openSquad(from) { squadFrom = from; sel = -1; show('squad'); $('qMsg').textContent = 'Pick a player to take off, then who comes on.'; drawSquad('[data-on="1"]'); }
  $('pTeam').onclick = () => openSquad('pause'); $('sTeam').onclick = () => openSquad('stats'); $('qBack').onclick = () => show(squadFrom);
  $('qForm').onclick = () => { opt.form = (M.form[0] + 1) % FORMS.length; M.setForm(0, opt.form); save(); snd.blip(1); drawSquad(); };
  $('squad').addEventListener('click', e => {
    const b = e.target.closest('.man'); if (!b) return; const me = M.players, say = t => { $('qMsg').textContent = t; }; snd.blip(1);
    if (b.dataset.on !== undefined) { const i = +b.dataset.on; if (M.queue[0].some(q => q.i === i)) { M.askSub(0, i); sel = -1; say(`${me[i].name} stays on.`); drawSquad(`[data-on="${i}"]`); } else { sel = i; say(`Who comes on for ${me[i].name}?`); drawSquad(i ? '[data-off]:not([data-off="0"]):not(:disabled)' : '[data-off="0"]'); } }
    else { const k = +b.dataset.off, m = M.bench[0][k], q = M.queue[0].find(q => q.b === k); if (q) { M.askSub(0, q.i); say(`${m.name} sits back down.`); } else if (sel < 0) say('First pick the player to take off.'); else { const no = M.askSub(0, sel, k); say(no ? no + '.' : `${m.name} comes on for ${me[sel].name} at the next stoppage.`); if (!no) sel = -1; } drawSquad(`[data-off="${k}"]`); }
  });

  function stats(k) {
    const s = M.stats, tp = s[0].poss + s[1].poss || 1, row = (n, f) => `<tr><td>${f(s[0])}</td><td>${n}</td><td>${f(s[1])}</td></tr>`, sc = t => M.goals.filter(g => g.team === t).map(g => `<div>${esc(g.name)} ${g.min}'${g.og ? ' (o.g.)' : ''}</div>`).join('');
    $('sTitle').textContent = k === 'half' ? 'Half time' : M.score[0] > M.score[1] ? 'Full time. You win!' : M.score[0] < M.score[1] ? 'Full time. Beaten.' : 'Full time. A draw.';
    $('sBody').innerHTML = `<table><tr class="final"><td class="final"><small>${esc(teams[0].name)}</small>${M.score[0]}</td><td></td><td class="final"><small>${esc(teams[1].name)}</small>${M.score[1]}</td></tr>` + row('Shots (on target)', a => `${a.shots} (${a.onTarget})`) + row('Possession', a => Math.round(a.poss / tp * 100) + '%') + row('Passes completed', a => `${a.passOk} of ${a.passes}`) + row('Corners', a => a.corners) + row('Fouls', a => a.fouls) + row('Offsides', a => a.offside) + `</table><div id="scorers"><div>${sc(0)}</div><div>${sc(1)}</div></div>`;
    $('sNext').textContent = k === 'half' ? 'Start second half' : 'Play again'; $('sMenu').hidden = k === 'half'; $('sTeam').hidden = k !== 'half'; $('sReel').hidden = k === 'half' || !reel.length; $('banner').hidden = true; show('stats');
  }

  // ---------- replay ----------
  const PF = ['jab', 'jabSide', 'jabKind', 'shield', 'shieldSide', 'watch', 'ready', 'ox', 'oy', 'oz', 'x', 'y', 'z', 'h', 'phase', 'st', 'stT', 'stD', 'side', 'jump', 'vx', 'vz', 'wx', 'wz', 'off', 'id', 'lean', 'side', 'press', 'trap', 'kk', 'kpow'], BF = ['ox', 'oy', 'oz', 'x', 'y', 'z', 'vx', 'vz'];
  const grab = (o, f) => { const r = {}; for (const k of f) r[k] = o[k]; return r; }, holder = () => { const o = M.ball.owner; if (o && o.gk && !o.footed) return M.players.indexOf(o); return -1; };
  const record = () => { rec.push({ players: M.players.map(p => grab(p, PF)), ball: grab(M.ball, BF), holder: holder(), goal: M.phase === 'goal' }); if (rec.length > 620) rec.shift(); };
  const chrome = on => { for (const i of ['tag', 'hint', 'radar', 'me', 'op']) $(i).hidden = !on; };
  function beginReplay() { repAt = 0; const g = rec.findIndex(f => f.goal); if (g < 60) return; $('goal').hidden = true; const f = rec.slice(Math.max(0, g - 200), g + 60), n = f.length; rep = { f, i: 0, gx: M.goalX, cut: 0, cuts: [[0, n - 1, .8, 'side'], [Math.max(0, n - 170), n - 1, .6, 'net'], [Math.max(0, n - 115), n - 1, .45, 'low']] }; const goal = M.goals[M.goals.length - 1]; if (goal && reel.length < 9) reel.push({ f, cuts: rep.cuts, gx: rep.gx, text: `${goal.min}'  ${goal.og ? 'Own goal, ' : ''}${goal.name}, ${teams[goal.team].name}` }); banner('Replay. S to skip', 99); chrome(false); R.snapCam(rep.f[0].ball.x, 0); }
  let miss = null;
  function nearMiss() { const g = rec.length - Math.round((M.t - miss.t) * 60); if (g < 120) return; const f = rec.slice(g - 110, g + 45), b = f[f.length - 1].ball; rep = { f, i: 0, gx: Math.sign(b.x) || 1, near: true }; banner(`Replay. ${miss.p.num}  ${miss.p.name}, ${miss.p.role}`, 99); chrome(false); }
  function playReel(k) { const e = reel[k]; if (!e) { rep = null; chrome(true); $('banner').hidden = true; show('stats'); return; } show(''); $('goal').hidden = true; rep = { ...e, i: 0, cut: 0, reel: k + 1 }; chrome(false); banner(e.text, 99); R.snapCam(e.f[0].ball.x, 0); }
  $('sReel').onclick = () => playReel(0);
  function endReplay() { if (rep.reel) return playReel(rep.reel); const near = rep.near; chrome(true); rep = null; rec = []; $('banner').hidden = true; if (near) R.snapCam(clamp(M.ball.x, -39, 39), clamp(M.ball.z, -30, 30)); else M.wait = Math.min(M.wait, .1); }

  // ---------- heads-up display ----------
  const rad = $('radar').getContext('2d');
  function radar() {
    const g = rad, w = 500, h = 328, X = x => w / 2 + x * 4.45, Z = z => h / 2 + z * 4.45; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(43,18,56,.55)'; g.beginPath(); g.ellipse ? g.rect(4, 4, w - 8, h - 8) : 0; g.fill(); g.strokeStyle = 'rgba(255,241,208,.75)'; g.lineWidth = 3; g.strokeRect(X(-HL), Z(-HW), HL * 8.9, HW * 8.9); g.beginPath(); g.moveTo(X(0), Z(-HW)); g.lineTo(X(0), Z(HW)); g.stroke(); g.beginPath(); g.arc(X(0), Z(0), 40, 0, 7); g.stroke(); for (const s of [-1, 1]) g.strokeRect(s < 0 ? X(-HL) : X(HL - 16.5), Z(-20), 16.5 * 4.45, 40 * 4.45);
    for (const p of M.players) if (!p.off) { g.fillStyle = p.team ? '#5fe0d2' : '#ff7a4d'; g.strokeStyle = '#1b0a24'; g.lineWidth = 2; g.beginPath(); if (p.team) g.rect(X(p.x) - 7, Z(p.z) - 7, 14, 14); else g.arc(X(p.x), Z(p.z), 8, 0, 7); g.fill(); g.stroke(); if (p === M.ctrl) { g.strokeStyle = '#ffe14a'; g.lineWidth = 4; g.beginPath(); g.arc(X(p.x), Z(p.z), 14, 0, 7); g.stroke(); } }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(M.ball.x), Z(M.ball.z), 6, 0, 7); g.fill();
  }
  const plate = (id, p) => { const e = $(id); if (e.dataset.p === p.id + p.name) return; e.dataset.p = p.id + p.name; e.querySelector('.cond').outerHTML = cond(p); e.querySelector('b').textContent = p.num; e.querySelector('span').textContent = p.name; e.querySelector('small').textContent = p.role; };
  const HELP = [['S', 'pass'], ['W', 'through ball'], ['D', 'cross, long ball'], ['A', 'shoot (hold)'], ['Space', 'sprint'], ['E', 'close control']], HELPD = [['S', 'close down'], ['D', 'slide tackle'], ['A', 'team-mate press'], ['W', 'keeper out'], ['Q', 'change player'], ['Space', 'sprint']], HELPS = { freekick: [['Left / Right', 'pick a corner'], ['A', 'shoot (hold)'], ['Back + A', 'curl it'], ['S', 'short pass'], ['D', 'cross']], throwin: [['Arrows', 'aim'], ['S', 'short throw'], ['D', 'long throw']], penalty: [['Left / Right', 'pick a corner'], ['A', 'hold, then let go']] };
  let hudKey = '';
  function hud(dt) {
    $('sc').textContent = `${M.score[0]} : ${M.score[1]}`; const lim = M.half * 2700, c = Math.min(M.clock, lim), ex = M.clock > lim ? `+${Math.floor((M.clock - lim) / 60) + 1}` : ''; $('clock').textContent = `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(Math.floor(c % 60)).padStart(2, '0')}`; $('half').textContent = (M.half === 1 ? '1st' : '2nd') + (ex ? ' ' + ex : '');
    plate('me', M.ctrl); $('me').querySelector('.st i').style.width = M.ctrl.stam * 100 + '%'; const ch = M.charge; $('pw').style.visibility = ch ? 'visible' : 'hidden'; const tg = $('tag'), ax = R.tagX, off = ax < .02 || ax > .98; tg.textContent = off ? (ax < .5 ? '◀ ' + M.ctrl.name : M.ctrl.name + ' ▶') : M.ctrl.name; tg.style.left = clamp(ax, .07, .93) * 100 + '%'; tg.style.top = clamp(R.tagY, .12, .7) * 100 + '%'; if (ch) $('pw').firstChild.style.width = clamp(ch.t / (ch.k === 'shoot' ? PHYS.chargeShot : PHYS.chargePass), 0, 1) * 100 + '%';
    const o = M.ball.owner && M.ball.owner.team === 1 ? M.ball.owner : lastOpp || M.players[20]; lastOpp = o; plate('op', o); $('radar').style.opacity = M.ball.z > 22 ? .55 : 1; radar(); if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
    const s = M.phase === 'set' && M.sp.team === 0 ? (M.sp.type === 'freekick' && !low ? HELP : HELPS[M.sp.type] || HELP) : M.attackMode() ? HELP : HELPD, key = s[0][1] + s.length; $('hint').style.opacity = M.half === 1 && M.t < 40 || M.phase === 'set' && low ? 1 : 0; if (key !== hudKey) { hudKey = key; $('hint').innerHTML = s.map(([a, b]) => `<div><kbd>${a}</kbd> ${b}</div>`).join(''); }
  }

  // a low camera behind the taker for our own free kicks near goal, corners and penalties
  function setCam(dt) {
    const s = M.sp, want = mode === 'match' && M.phase === 'set' && (s.type === 'penalty' || s.type === 'corner' || (s.type === 'freekick' && M.own(s.team, s.x) > 14));
    if (want) { if (!low) { const gx = M.dir[s.team] * HL, a = s.type === 'corner' ? Math.atan2(-s.z * .86, gx - M.dir[s.team] * 9 - s.x) : Math.atan2(-s.z, gx - s.x); low = { x: s.x, z: s.z, a, back: s.type === 'penalty' ? 8 : 7.5, up: s.type === 'corner' ? 3.4 : 2.7 }; } lowT = s.type === 'penalty' ? 1.3 : .7; }
    else if (low && (M.phase !== 'play' || (lowT -= dt) <= 0)) { low = null; R.snapCam(clamp(M.ball.x, -39, 39), clamp(M.ball.z, -30, 30) * .7); }
  }

  // ---------- loop ----------
  const DT = 1 / 60;
  function tick(dt) { // advance and draw by dt seconds; also used by the automated tests
    gamepad(); const menu = mode !== 'match', stop = paused || !$('stats').hidden || !$('squad').hidden;
    if (rep) { const cut = rep.cuts ? rep.cuts[rep.cut] : [0, rep.f.length - 1, .62, 'side']; if (!paused) rep.i += dt * 60 * cut[2]; if (rep.i >= cut[1] && rep.cuts && rep.cut < rep.cuts.length - 1) { rep.cut++; rep.i = rep.cuts[rep.cut][0]; rep.hit = false; } if (rep.i >= rep.f.length - 1) endReplay(); else { const f = rep.f[rep.i | 0]; if (f.goal && !rep.hit) { rep.hit = true; R.hitNet(f.ball.x, f.ball.z); } R.draw({ ...f, view: 'replay', angle: cut[3], gx: rep.gx, k: rep.i % 1 }, paused ? 0 : dt * cut[2]); return; } }
    if (!stop) { acc += Math.min(dt, .1) * (menu ? 1 : PACE[opt.speed][1]); while (acc >= DT) { acc -= DT; M.step(DT, menu ? {} : input()); if (!menu) record(); events(); if (M.phase === 'half' || M.phase === 'full') { if (menu) demo(); acc = 0; break; } } }
    if (rep) return;
    if (!menu && !stop && repAt && M.t > repAt && M.phase === 'goal') { beginReplay(); if (rep) return; } if (!menu && M.phase !== 'goal') $('goal').hidden = true; const star = !menu && M.phase === 'goal' && M.t > cheerAt && M.scorer, sad = star && M.t > cheerAt + 3.5 ? M.loser : null; if (star && !$('goal').hidden) { $('goal').hidden = true; const n = M.goals.filter(g => g.p === star && g.name === star.name && !g.og).length; banner(`${star.num}  ${star.name}, ${star.role}.  Goals today: ${n}`, 2.8); } if (!stop) setCam(dt); const carded = !menu && M.phase === 'dead' && M.t < refT; if (!menu) { chrome(!star && !carded); $('banner').style.top = star || carded ? '80vh' : ''; $('tag').hidden = !!star || !!low || carded; }
    const danger = clamp((Math.abs(M.ball.x) - 22) / 30, 0, 1); R.excite = lerp(R.excite, M.phase === 'goal' ? 1 : danger * .45, 1 - Math.exp(-3 * dt)); if (!menu && !stop && (hintT += dt) > .3) { hintT = 0; snd.setCrowd(.22 + danger * .5 + (M.phase === 'goal' ? .6 : 0)); }
    const stand = !menu && M.phase === 'goal' && !star && !$('goal').hidden; $('arms').style.display = stand ? '' : 'none'; if (stand) { chrome(false); }
    const set = !menu && M.phase === 'set' && M.sp.team === 0 && !M.sp.taken ? M.sp : null; R.draw({ players: M.players, ball: M.ball, ctrl: menu ? null : M.ctrl, holder: holder(), set, wide: M.phase === 'set' && M.sp.type === 'corner', k: acc / DT, sad, view: menu ? 'menu' : sad ? 'sad' : star ? 'cheer' : carded ? 'ref' : stand ? 'stand' : low ? 'low' : null, low, star }, stop ? 0 : dt); if (!menu) hud(stop ? 0 : dt);
  }
  function loop(t) { const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; if (!window.GHF_MANUAL) tick(dt); requestAnimationFrame(loop); }

  $('go').onclick = () => { snd.start(); toMenu('pick'); }; $('back').onclick = () => toMenu('title'); $('kick').onclick = () => { snd.start(); start(); }; $('resume').onclick = togglePause; $('quit').onclick = $('sMenu').onclick = () => toMenu('pick'); $('pPic').onclick = $('oPic').onclick = picture;
  $('sNext').onclick = () => { if (M.phase === 'half') { M.secondHalf(); rec = []; show(''); snd.whistle(1); } else start(); };
  $('oLen').onclick = () => { opt.len = (opt.len + 1) % LEN.length; save(); drawPick(); }; $('oForm').onclick = () => { opt.form = (opt.form + 1) % FORMS.length; save(); drawPick(); }; $('oLev').onclick = () => { opt.lev = (opt.lev + 1) % 3; save(); drawPick(); };
  $('oCam').onclick = () => { opt.close = 1 - opt.close; R.close = !!opt.close; save(); drawPick(); };
  document.querySelectorAll('.ver').forEach(e => e.textContent = VERSION);
  $('oTime').onclick = () => { opt.night = 1 - opt.night; R.setNight(!!opt.night); save(); drawPick(); };
  $('oPace').onclick = () => { opt.speed = 1 - opt.speed; save(); drawPick(); };
  $('vs').onclick = e => { const b = e.target.closest('button'); if (!b) return; const { k, d } = b.dataset, o = k === 'a' ? 'b' : 'a'; do opt[k] = (opt[k] + +d + 8) % 8; while (opt[k] === opt[o]); save(); drawPick(); $('vs').querySelector(`[data-k=${k}][data-d="${d}"]`).focus(); snd.blip(1); };
  document.querySelectorAll('[data-act=sound]').forEach(b => b.onclick = sound);
  const boot = () => { try { R = new Renderer($('c')); R.retro = opt.retro; R.close = !!opt.close; R.setNight(!!opt.night); R.resize(); demo(); show('title'); addEventListener('resize', () => R.resize()); window.GHF = { tick, get M() { return M; }, R, get rep() { return rep; }, get mode() { return mode; } }; requestAnimationFrame(loop); } catch (e) { $('err').textContent = 'The 3D view could not start. This game needs WebGL turned on in the browser. (' + e.message + ')'; } };
  Promise.race([document.fonts?.load('40px "Changa One"').catch(() => { }), new Promise(r => setTimeout(r, 1500))]).then(boot);
}
