// Players: one smooth skinned body each, built here from rings of points and painted on one canvas. No model or image files.
const Body = {
  A: 512,   // the painted sheet, in pixels: where each part of the body looks up its colours
  at: { shirt: [0, 0, 512, 256], face: [0, 256, 256, 160], sleeve: [256, 256, 128, 128], shorts: [384, 256, 128, 128], arm: [256, 384, 64, 96], hand: [320, 384, 64, 64], leg: [384, 384, 64, 96], sock: [448, 384, 64, 96], boot: [320, 448, 64, 48], neck: [0, 416, 64, 64] },
  // bones: 0 hips, 1 spine, 2 head, then left and right: 3/4 upper arm, 5/6 forearm, 7/8 thigh, 9/10 shin
  geometry(style) {
    const P = [], U = [], C = [], SI = [], SW = [], I = [], seams = [], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], A = this.A;
    const SLIM = { shirt: [.88, .9], shorts: [.94, .92], sleeve: [.86, .84], arm: [.92, .9], leg: [.93, .93], sock: [.93, .95] };   // athletes, not barrels
    const uv = (r, u, v) => { const [x, y, w, h] = this.at[r]; U.push((x + 1 + u * (w - 2)) / A, 1 - (y + 1 + (1 - v) * (h - 2)) / A); };
    const weigh = w => { for (let i = 0; i < 4; i++) { SI.push(w[i] ? w[i][0] : 0); SW.push(w[i] ? w[i][1] : 0); } };
    // rings = [centre, half width along a, half depth along b, bone weights, v, shade, optional a, b]; the skin is stretched between them
    const tube = (part, N, rings, pow = 1) => {
      const o = P.length / 3, [ka, kb] = SLIM[part] || [1, 1]; rings.forEach(([c, ra, rb, w, v, sh = 1, a = X, b = Z]) => { ra *= ka; rb *= kb;
        for (let i = 0; i <= N; i++) { const f = i / N * Math.PI * 2, p = Math.sin(f), q = Math.cos(f), s = Math.sign(p) * Math.abs(p) ** pow * ra, t = Math.sign(q) * Math.abs(q) ** pow * rb; for (let k = 0; k < 3; k++) P.push(c[k] + a[k] * s + b[k] * t); uv(part, i / N, v); C.push(sh, sh, sh); weigh(w); }
        seams.push([P.length / 3 - N - 1, P.length / 3 - 1]);
      });
      const tri = [], V = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const a = o + r * (N + 1) + i, b = a + N + 1; tri.push([a, a + 1, b], [b, a + 1, b + 1]); }
      let out = 0; tri.forEach((t, i) => { const r = i / 2 / N | 0, c = rings[r][0], [a, b, d] = t.map(V), n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])]; out += n[0] * (a[0] - c[0]) + n[1] * (a[1] - c[1]) + n[2] * (a[2] - c[2]); });
      for (const [a, b, c] of tri) out > 0 ? I.push(a, b, c) : I.push(a, c, b);
    };
    const H = .93, S = [[1, 1]], mixS = k => [[0, 1 - k], [1, k]];
    // shirt, worn loose over the shorts
    tube('shirt', 24, [[[0, H - .075, 0], .19, .12, mixS(0), 0, .4], [[0, H - .115, 0], .228, .17, mixS(0), 0, .82], [[0, H - .045, .002], .222, .165, mixS(.35), .12, .95], [[0, H + .05, .004], .187, .138, mixS(.8), .27, .95], [[0, H + .17, .008], .187, .135, S, .43], [[0, H + .29, .012], .207, .145, S, .6], [[0, H + .39, .01], .222, .147, S, .74], [[0, H + .46, .002], .216, .137, S, .85], [[0, H + .52, -.006], .186, .118, S, .92], [[0, H + .56, -.012], .145, .1, S, .955], [[0, H + .59, -.012], .105, .086, S, .98], [[0, H + .61, -.006], .08, .076, S, 1], [[0, H + .6, -.004], .062, .064, S, 1, .6]], .86);
    tube('neck', 12, [[[0, H + .55, -.012], .058, .06, S, 0, .7], [[0, H + .62, -.006], .055, .059, [[1, .7], [2, .3]], .4, .8], [[0, H + .68, .004], .053, .06, [[2, 1]], 1, .75]]);
    // shorts: a seat, then two wide legs that stop just above the knee
    tube('shorts', 18, [[[0, H + .06, 0], .155, .108, mixS(0), 1, .7], [[0, H - .06, -.004], .168, .118, mixS(0), .8, .8], [[0, H - .14, -.006], .175, .13, mixS(0), .62, .85], [[0, H - .19, 0], .07, .08, mixS(0), .5, .6]], .9);
    for (const s of [1, -1]) {
      const L = s > 0 ? 7 : 8, K = L + 2, h = k => [[0, 1 - k], [L, k]], q = k => [[L, 1 - k], [K, k]], x = s * .1;
      tube('shorts', 16, [[[x * .8, H - .06, -.004], .08, .112, h(.2), .85, .8], [[x * .92, H - .15, -.004], .1, .124, h(.75), .65, .9], [[x * 1.04, H - .22, 0], .116, .13, h(1), .4], [[x * 1.08, H - .33, .002], .123, .132, h(1), .12], [[x * 1.08, H - .375, .002], .126, .134, h(1), 0, .95], [[x * 1.06, H - .36, .002], .09, .095, h(1), 0, .35]], .92);
      tube('leg', 14, [[[x, H - .28, 0], .082, .09, q(0), 1, .55], [[x, H - .365, .002], .077, .084, q(0), .7, .72], [[x, H - .415, .006], .065, .07, q(.25), .5], [[x, H - .45, .008], .062, .068, q(.55), .35], [[x, H - .49, .002], .057, .061, q(.9), .15], [[x, H - .53, -.004], .057, .062, q(1), 0, .9]]);
      tube('sock', 14, [[[x, H - .495, 0], .052, .056, q(1), 1, .6], [[x, H - .5, 0], .066, .07, q(1), 1], [[x, H - .55, -.008], .069, .076, q(1), .86], [[x, H - .63, -.018], .069, .08, q(1), .66], [[x, H - .72, -.012], .056, .064, q(1), .42], [[x, H - .81, -.004], .042, .048, q(1), .16], [[x, H - .86, 0], .043, .052, q(1), 0, .85]]);
      tube('boot', 12, [[[x, H - .872, -.075], .012, .012, q(1), 0, .8, X, Y], [[x, H - .872, -.06], .036, .036, q(1), .05, .9, X, Y], [[x, H - .868, -.01], .043, .05, q(1), .3, 1, X, Y], [[x, H - .876, .06], .046, .04, q(1), .6, 1, X, Y], [[x, H - .886, .13], .045, .028, q(1), .85, 1, X, Y], [[x, H - .892, .17], .03, .02, q(1), 1, .95, X, Y], [[x, H - .894, .18], .006, .005, q(1), 1, .9, X, Y]]);
      const M = s > 0 ? 3 : 4, F = M + 2, up = k => [[1, 1 - k], [M, k]], el = k => [[M, 1 - k], [F, k]], a = s * .2, y = H + .53, n = (i, j) => [i * s, j, 0];
      // sleeve: grows out of the shoulder, hangs wide and ends at the elbow
      tube('sleeve', 16, [[[s * .088, y - .02, -.006], .055, .08, up(0), 1, .95, n(.25, .97)], [[s * .14, y - .038, -.004], .066, .09, up(.3), .95, 1, n(.42, .9)], [[s * .186, y - .062, -.002], .078, .094, up(.75), .82, 1, n(.72, .7)], [[a + s * .012, y - .1, 0], .083, .095, up(1), .62, 1, n(1, .1)], [[a + s * .014, y - .17, 0], .087, .094, up(1), .36, 1, n(1, 0)], [[a + s * .016, y - .235, 0], .091, .096, up(1), .06, 1, n(1, 0)], [[a + s * .016, y - .25, 0], .09, .094, up(1), 0, .95, n(1, 0)], [[a + s * .012, y - .235, 0], .06, .064, up(1), 0, .4, n(1, 0)]]);
      tube('arm', 12, [[[a + s * .008, y - .16, 0], .056, .06, el(0), 1, .6], [[a + s * .008, y - .25, 0], .052, .056, el(.1), .72, .85], [[a + s * .006, y - .3, -.002], .046, .05, el(.5), .55], [[a + s * .006, y - .35, .002], .049, .05, el(.95), .42], [[a + s * .004, y - .42, .004], .045, .044, el(1), .22], [[a, y - .53, .004], .029, .033, el(1), 0]]);
      tube('hand', 10, [[[a, y - .515, .004], .026, .031, el(1), 1], [[a - s * .002, y - .56, .008], .026, .044, el(1), .7], [[a - s * .006, y - .605, .012], .026, .046, el(1), .4], [[a - s * .012, y - .65, .012], .022, .036, el(1), .15], [[a - s * .016, y - .675, .01], .008, .014, el(1), 0]]);
      tube('hand', 6, [[[a - s * .002, y - .55, .035], .012, .014, el(1), .6], [[a - s * .008, y - .59, .062], .011, .012, el(1), .4], [[a - s * .012, y - .615, .066], .004, .004, el(1), .2]]);
    }
    // head: a sphere pushed into a skull with brow, nose, chin, ears and a layer of hair
    const o = P.length / 3, NU = 28, NV = 22, bump = (v, c, w) => Math.exp(-(((v - c) / w) ** 2)), st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let j = 0; j <= NV; j++) { for (let i = 0; i <= NU; i++) {
      const u = i / NU, v = j / NV, f = u * Math.PI * 2, t = v * Math.PI, x = -Math.cos(f) * Math.sin(t), y = Math.cos(t), z = Math.sin(f) * Math.sin(t), low = Math.max(0, -y), front = st(.2, .8, z);
      let px = x * .094 * (1 - .34 * low ** 1.4), py = y * .134, pz = z * .114 * (z < 0 ? 1 - .3 * low : 1 - .1 * low);
      pz += front * (.03 * bump(x, 0, .13) * (y > -.12 ? st(.32, -.1, y) : st(-.3, -.12, y)) + .007 * bump(y, .24, .1) * bump(x, 0, .55) - .008 * (bump(x, .36, .16) + bump(x, -.36, .16)) * bump(y, .1, .1) + .012 * bump(y, -.78, .2) * bump(x, 0, .3) + .005 * bump(y, -.45, .1) * bump(x, 0, .25));
      px += Math.sign(x) * .02 * st(.9, .99, Math.abs(x)) * bump(z, -.06, .16) * bump(y, .02, .2);
      const long = style === 4, edge = z > .15 ? .6 : long ? (z > -.1 ? -.1 + (z + .1) * 2.8 : -.86) : z > -.2 ? -.02 + (z + .2) * 1.77 : -.32, hr = st(edge - .1, edge + .12, y) * [0, .005, .014, .026, .017 + .02 * st(-.1, -.7, y)][style]; const l = Math.hypot(x, y, z); px += x / l * hr; py += y / l * hr * 1.15; pz += z / l * hr + (style > 1 ? .01 * front * bump(y, .72, .14) : 0);
      P.push(px * .95, H + .765 + py * 1.0, pz * 1.02 + .01); const sh = 1 - .25 * st(-.55, -1, y); C.push(sh, sh, sh); weigh([[2, 1]]); uv('face', u, 1 - v); if (i < NU && j < NV) { const a = o + j * (NU + 1) + i, b = a + NU + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    } seams.push([P.length / 3 - NU - 1, P.length / 3 - 1]); }
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', P, 3); F('uv', U, 2); F('color', C, 3); F('skinWeight', SW, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setIndex(I); g.computeVertexNormals();
    const n = g.attributes.normal; for (const [a, b] of seams) { const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } return g;
  },
  // look = { T: club colours, num, name, skin, hair, bald, R: this player's own dice, gk, ref, boot }
  paint(g, L) {
    const hex = (c, k = 1) => { const n = typeof c === 'string' ? parseInt(c.slice(1), 16) : c, q = v => Math.min(255, v * k) | 0; return `rgb(${q(n >> 16)},${q(n >> 8 & 255)},${q(n & 255)})`; }, T = L.T, R = L.R;
    const on = (r, fn) => { const [x, y, w, h] = this.at[r]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); }, fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const folds = (w, h, n, a) => { for (let i = 0; i < n; i++) { const x = R(20 + i) * w, y = R(50 + i) * h, l = w * (.08 + R(80 + i) * .1), d = (R(90 + i) - .5) * h * .3, q = g.createLinearGradient(x, y - h * .06, x, y + h * .06); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.4, `rgba(255,255,255,${a * .6})`); q.addColorStop(.6, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = q; g.lineWidth = h * .09; g.beginPath(); g.moveTo(x - l, y - d); g.quadraticCurveTo(x, y + d * .4, x + l, y + d); g.stroke(); } };
    const sleeve = ['sleeves', 'halves'].includes(T.style) ? T.c2 : T.c1, trim = sleeve === T.c2 ? T.c1 : T.c2, skin = hex(L.skin);
    on('shirt', (w, h) => { Kits.paint(g, w, h, T, L.num, L.ref, L.ref ? '' : L.name); fill(hex(trim), 0, 0, w, h * .03);
      if (!L.ref) { const x = w * .06, y = h * .3; const sh = k => { g.beginPath(); g.moveTo(x - 8 * k, y - 8 * k); g.quadraticCurveTo(x, y - 11 * k, x + 8 * k, y - 8 * k); g.quadraticCurveTo(x + 8 * k, y + 6 * k, x, y + 11 * k); g.quadraticCurveTo(x - 8 * k, y + 6 * k, x - 8 * k, y - 8 * k); g.fill(); }; g.fillStyle = hex(T.num); sh(1.15); g.fillStyle = hex(T.c1); sh(.9); g.fillStyle = hex(T.c2); g.fillRect(x - 6.5, y - 2, 13, 4); g.beginPath(); g.arc(x, y - 5, 2, 0, 7); g.fill(); g.font = `900 ${h * .1}px "Changa One", Impact`; g.textAlign = 'center'; g.fillText(L.num, w * .955, h * .36); } });
    on('sleeve', (w, h) => { fill(hex(sleeve), 0, 0, w, h); folds(w, h, 9, .2); fill(hex(trim), 0, h * .9, w, h * .1); fill('rgba(0,0,0,.25)', 0, h * .885, w, 2); });
    on('shorts', (w, h) => { fill(hex(T.shorts), 0, 0, w, h); for (const u of [.25, .75]) fill(hex(T.shorts === T.c2 ? T.c1 : T.c2), w * u - 4, h * .35, 8, h); folds(w, h, 12, .2); fill('rgba(0,0,0,.22)', 0, h * .96, w, h * .04); });
    on('arm', (w, h) => { if (L.gk || L.ref) { fill(hex(sleeve), 0, 0, w, h); folds(w, h, 6, .18); fill(hex(trim), 0, h * .92, w, h * .08); } else { fill(skin, 0, 0, w, h); if (R(12) > .7) fill('#f4efe4', 0, h * .86, w, h * .07); } });
    on('hand', (w, h) => { fill(L.gk ? '#f4efe4' : skin, 0, 0, w, h); if (L.gk) fill(hex(T.c2), 0, 0, w, h * .3); else for (let i = 1; i < 4; i++) for (const q of [.25, .75]) fill(hex(L.skin, .72), w * (q - .12 + i * .06), h * .6, 1.5, h * .4); });
    on('leg', (w, h) => { fill(skin, 0, 0, w, h); const q = g.createRadialGradient(0, h * .57, 2, 0, h * .57, 12); q.addColorStop(0, hex(L.skin, 1.12)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); fill(hex(L.skin, .86), w * .4, 0, w * .2, h); });
    on('sock', (w, h) => { const c = T.c1 === T.shorts ? T.c2 : T.c1; fill(hex(c), 0, 0, w, h); fill(hex(c === T.c1 ? T.c2 : T.c1), 0, h * .06, w, h * .1); fill('rgba(0,0,0,.18)', 0, h * .17, w, 2); fill('rgba(0,0,0,.12)', w * .4, h * .2, w * .2, h * .8); });
    on('boot', (w, h) => { fill(L.boot, 0, 0, w, h); fill('#e9e4da', w * .3, h * .3, w * .06, h * .4); fill('#e9e4da', w * .64, h * .3, w * .06, h * .4); fill('#141014', w * .42, 0, w * .16, h); });
    on('neck', (w, h) => fill(hex(L.skin, .94), 0, 0, w, h));
    on('face', (w, h) => { // front is u = .25
      const c = w * .25, H = L.hair, el = (x, y, a, b, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); }, soft = (x, y, a, b, col, k) => { g.save(); g.translate(x, y); g.scale(a, b); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${col},${k})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
      fill(skin, 0, 0, w, h); soft(c, h * .4, 26, 20, '255,235,210', .16); for (const s of [-1, 1]) { soft(c + s * 30, h * .62, 16, 26, '40,10,10', .22); soft(c + s * 15, h * .455, 12, 9, '45,15,15', .55); soft(c + s * 15, h * .57, 11, 9, '230,110,90', .14); }
      soft(c - 7, h * .53, 5, 16, '30,10,10', .28); soft(c + 7, h * .53, 5, 16, '30,10,10', .28); soft(c, h * .6, 9, 5, '30,8,8', .4); soft(c, h * .74, 14, 5, '30,8,8', .25);
      if (!L.bald) { g.fillStyle = hex(H); if (L.long) { fill(hex(H), w * .5, 0, w * .5, h * .9); fill(hex(H), 0, 0, w * .02, h * .74); fill(hex(H), w * .48, 0, w * .04, h * .74); } fill(hex(H), 0, 0, w, h * .29); g.beginPath(); g.moveTo(w * .46, h * .28); g.lineTo(w * .46, h * .5); g.lineTo(w * .535, h * .5); g.lineTo(w * .56, h * .62); g.lineTo(w * .94, h * .62); g.lineTo(w * .965, h * .5); g.lineTo(w, h * .5); g.lineTo(w, h * .28); g.fill(); g.fillRect(0, h * .2, w * .04, h * .3); const r = R(7) * 6; g.beginPath(); g.moveTo(w * .03, h * .28); g.quadraticCurveTo(w * .09, h * .4, w * .12, h * .3); g.quadraticCurveTo(c, h * .24 + r, w * .38, h * .3); g.quadraticCurveTo(w * .41, h * .4, w * .47, h * .28); g.fill();
        for (let i = 0; i < 260; i++) { const x = R(100 + i) * w, y = R(400 + i) * h * .58; if (y > h * .27 && x < w * .47) continue; fill(i % 2 ? hex(H, 1.5) : hex(H, .6), x, y, 1.4, 6); } }
      if (L.band) fill('#ece6da', 0, h * .245, w, h * .05);
      if (R(8) > .5) { g.globalAlpha = R(8) > .82 ? .7 : .2; g.fillStyle = hex(H, .9); g.beginPath(); g.moveTo(w * .1, h * .56); g.quadraticCurveTo(w * .14, h * .7, c - 12, h * .665); g.quadraticCurveTo(c, h * .64, c + 12, h * .665); g.quadraticCurveTo(w * .36, h * .7, w * .4, h * .56); g.quadraticCurveTo(w * .4, h * .92, c, h * .95); g.quadraticCurveTo(w * .1, h * .92, w * .1, h * .56); g.fill(); g.globalAlpha = 1; el(c, h * .71, 9, 3, skin); }
      for (const s of [-1, 1]) { const x = c + s * 15; el(x, h * .464, 6, 1.9, '#c4b8ac'); el(x + .5, h * .463, 2.7, 2.1, ['#3a2416', '#2b3c4a', '#33422a'][R(9) * 3 | 0]); el(x + .5, h * .462, 1.5, 1.7, '#080606'); g.strokeStyle = 'rgba(25,10,8,.85)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, h * .467, 7.4, 4, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); g.strokeStyle = hex(H, .75); g.lineWidth = 3.2; g.beginPath(); g.moveTo(x - s * 8.5, h * .428); g.quadraticCurveTo(x + s * 2, h * .398, x + s * 10.5, h * .424); g.stroke(); }
      el(c - 4, h * .605, 1.8, 1.2, hex(L.skin, .4)); el(c + 4, h * .605, 1.8, 1.2, hex(L.skin, .4)); el(c, h * .7, 12.5, 2.6, hex(L.skin, .74)); el(c, h * .72, 10, 2.6, hex(L.skin, .86)); fill(hex(L.skin, .38), c - 11.5, h * .7, 23, 1.4);
      for (const u of [.02, .48]) { el(w * u + (u < .1 ? -1 : 1), h * .5, 5, 10, hex(L.skin, .86)); el(w * u, h * .5, 2.5, 6, hex(L.skin, .55)); } });
  },
  build(R3, L, style) {
    const geo = (this.cache ||= {})[style] ||= this.geometry(style), map = R3.tex(this.A, this.A, g => this.paint(g, L)), root = new THREE.Group(); root.rotation.order = 'YXZ';
    const bone = (p, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); p.add(b); return b; }, hips = bone(root, 0, .93, 0), spine = bone(hips, 0, 0, 0), head = bone(spine, 0, .72, 0), aL = bone(spine, .2, .53, 0), aR = bone(spine, -.2, .53, 0), fL = bone(aL, 0, -.3, 0), fR = bone(aR, 0, -.3, 0), lL = bone(hips, .1, 0, 0), lR = bone(hips, -.1, 0, 0), kL = bone(lL, 0, -.44, 0), kR = bone(lR, 0, -.44, 0);
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshLambertMaterial({ map, skinning: true, vertexColors: true })); root.add(mesh); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton([hips, spine, head, aL, aR, fL, fR, lL, lR, kL, kR])); mesh.castShadow = true; mesh.frustumCulled = false;
    return { root, mesh, hips, spine, head, aL, aR, fL, fR, lL, lR, kL, kR };
  }
};
