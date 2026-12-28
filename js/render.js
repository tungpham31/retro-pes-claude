// All drawing. Every texture is painted here on a canvas; there are no image or model files.
const Kits = {
  // paint a wrapped shirt: u = .5 is the back, u = 0/1 the front
  paint(g, w, h, T, num, plain, name) {
    const f = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); }; f(T.c1, 0, 0, w, h);
    const S = T.style, c = T.c2;
    if (S === 'halves') { f(c, 0, 0, w * .25, h); f(c, w * .5, 0, w * .25, h); }
    if (S === 'stripes') for (let i = 0; i < 12; i += 2) f(c, i * w / 12 + w / 24, 0, w / 12, h);
    if (S === 'hoops') for (let i = 0; i < 6; i += 2) f(c, 0, i * h / 6 + h / 12, w, h / 6);
    if (S === 'pin') for (let i = 0; i < 16; i++) f(c, i * w / 16, 0, w / 90, h);
    if (S === 'band') f(c, 0, h * .36, w, h * .22);
    if (S === 'sleeves') { f(c, w * .2, 0, w * .1, h); f(c, w * .7, 0, w * .1, h); }
    if (S === 'sash' || S === 'chevron') for (const o of [0, w * .5, w]) { g.strokeStyle = c; g.lineWidth = h * .2; g.beginPath(); if (S === 'sash') { g.moveTo(o - w * .2, 0); g.lineTo(o + w * .2, h); } else { g.moveTo(o - w * .2, h * .2); g.lineTo(o, h * .6); g.lineTo(o + w * .2, h * .2); } g.stroke(); }
    if (num && !plain) { g.font = `900 ${h * .46}px "Changa One", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = h * .1; g.strokeStyle = T.c1; g.strokeText(num, w / 2, h * .5); g.fillStyle = T.num; g.fillText(num, w / 2, h * .5); }
    if (name) { // name above the number, then cloth folds and side shading
      g.font = `900 ${h * .095}px "Barlow Semi Condensed", Arial, sans-serif`; g.lineWidth = h * .035; const s = name.toUpperCase(), k = Math.min(1, w * .25 / g.measureText(s).width); g.save(); g.translate(w / 2, h * .175); g.scale(k, 1); g.strokeText(s, 0, 0); g.fillText(s, 0, 0); g.restore();
      const n = name.length; for (let i = 0; i < 26; i++) { const x = ((i * 97 + n * 31) % 100) / 100 * w, y = h * (.3 + ((i * 53 + n * 17) % 60) / 100), l = w * (.03 + (i % 4) * .015), up = i % 2 ? 1 : -1; const q = g.createLinearGradient(x, y - h * .04, x, y + h * .04); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.45, 'rgba(255,255,255,.10)'); q.addColorStop(.55, 'rgba(0,0,0,.17)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x - l, y - h * .03); g.quadraticCurveTo(x, y + up * h * .05, x + l, y - up * h * .02); g.lineTo(x + l, y + h * .03); g.quadraticCurveTo(x, y + up * h * .07, x - l, y + h * .02); g.fill(); }
      for (const u of [.25, .75]) { const q = g.createLinearGradient(w * (u - .09), 0, w * (u + .09), 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.5, 'rgba(0,0,0,.24)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(w * (u - .09), 0, w * .18, h); } f('rgba(0,0,0,.2)', 0, h * .975, w, h * .03);
    }
  },
  rgb(c) { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; },
  away(H, A) { const a = this.rgb(H.c1), b = this.rgb(A.c1), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d > 130 && H.code !== A.code) return A; const light = a[0] + a[1] + a[2] > 420; return { ...A, c1: light ? '#33203f' : '#fbf3e2', c2: light ? '#ff8f5a' : '#2b7c8c', shorts: light ? '#33203f' : '#fbf3e2', num: light ? '#fbf3e2' : '#33203f' }; }
};
class Renderer {
  constructor(canvas) {
    this.canvas = canvas; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; this.retro = true;
    const s = this.scene = new THREE.Scene(); s.fog = new THREE.Fog(0xe8a87c, 130, 420);
    this.cam = new THREE.PerspectiveCamera(24, 16 / 9, 1, 900); this.look = new THREE.Vector3(0, 0, 0); this.cx = 0; this.cz = 0;
    s.add(new THREE.HemisphereLight(0xfff0de, 0x53684a, .74)); const sun = this.sun = new THREE.DirectionalLight(0xffecd0, .72); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 40, bottom: -40, near: 10, far: 200 }); sun.shadow.bias = -.0012; s.add(sun, sun.target);
    this.mats = {}; this.men = []; this.t = 0; this.excite = 0;
    this.sky(); this.pitch(); this.ground(); this.fans(); this.goals(); this.ballMesh(); this.marker(); this.resize();
  }
  tex(w, h, fn, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); } return t; }
  mat(c) { return this.mats[c] ||= new THREE.MeshLambertMaterial({ color: c }); }
  mesh(g, m, x = 0, y = 0, z = 0, parent = this.scene) { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); parent.add(k); return k; }
  box(w, h, d, c, x, y, z, parent) { return this.mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'object' ? c : this.mat(c), x, y, z, parent); }

  sky() {
    const t = this.tex(1024, 512, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, 0, h * .56); [[0, '#3c2a63'], [.42, '#a2506f'], [.72, '#ee8a5d'], [1, '#ffd9a0']].forEach(a => k.addColorStop(...a)); g.fillStyle = k; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) { const y = h * (.2 + Math.random() * .3), x = Math.random() * w, l = 50 + Math.random() * 150; g.fillStyle = `rgba(255,${170 + Math.random() * 60 | 0},150,${.08 + Math.random() * .14})`; g.beginPath(); g.ellipse(x, y, l, 3 + Math.random() * 6, 0, 0, 7); g.fill(); }
    });
    const m = this.mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false })); m.rotation.y = 1;
    for (const [z, c, a, b] of [[-260, 0x7d4a68, 26, 1], [-215, 0x5b3a58, 17, 7]]) { const sh = new THREE.Shape(); sh.moveTo(-400, -5); for (let x = -400; x <= 400; x += 10) sh.lineTo(x, a + Math.sin(x * .017 + b) * a * .4 + Math.sin(x * .05 + b) * a * .16); sh.lineTo(400, -5); this.mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: c, fog: false }), 0, 0, z); }
  }
  pitch() {
    const S = 20, W = 125, H = 88, t = this.tex(W * S, H * S, (g, w, h) => {
      for (let i = 0; i < 25; i++) { g.fillStyle = i % 2 ? '#5c7a3c' : '#6f9049'; g.fillRect(i * w / 25, 0, w / 25 + 1, h); }
      for (let i = 0; i < 18; i += 2) { g.fillStyle = 'rgba(28,48,18,.16)'; g.fillRect(0, i * h / 18, w, h / 18); }
      for (let i = 0; i < 60000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(30,70,20,.12)' : 'rgba(205,225,120,.10)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 4); }
      const cx = w / 2, cy = h / 2, wear = (x, y, r, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, q = Math.random() * r; g.fillStyle = 'rgba(160,130,75,.10)'; g.fillRect(cx + x * S + Math.cos(a) * q * S, cy + y * S + Math.sin(a) * q * S, 8, 5); } }; wear(51, 0, 5, 1500); wear(-51, 0, 5, 1500); wear(0, 0, 4, 500);
      g.strokeStyle = 'rgba(255,252,238,.93)'; g.lineWidth = .17 * S; const R = (x, y, a, b) => g.strokeRect(cx + x * S, cy + y * S, a * S, b * S), A = (x, y, r, a, b) => { g.beginPath(); g.arc(cx + x * S, cy + y * S, r * S, a, b); g.stroke(); };
      R(-HL, -HW, HL * 2, HW * 2); g.beginPath(); g.moveTo(cx, cy - HW * S); g.lineTo(cx, cy + HW * S); g.stroke(); A(0, 0, 9.15, 0, 7); g.fillStyle = '#fffcee';
      for (const s of [-1, 1]) { R(s < 0 ? -HL : HL - 16.5, -20.15, 16.5, 40.3); R(s < 0 ? -HL : HL - 5.5, -9.15, 5.5, 18.3); const a = Math.acos(5.5 / 9.15); A(s * (HL - 11), 0, 9.15, s < 0 ? -a : Math.PI - a, s < 0 ? a : Math.PI + a); g.beginPath(); g.arc(cx + s * (HL - 11) * S, cy, 5, 0, 7); g.fill(); for (const q of [-1, 1]) { const a = s > 0 ? (q > 0 ? 2 : 1) : (q > 0 ? 3 : 0); A(s * HL, q * HW, 1, a * Math.PI / 2, (a + 1) * Math.PI / 2); } }
      g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      // shadow of the near stand's roof and its trusses, lying across the near side
      g.fillStyle = 'rgba(16,26,14,.36)'; g.strokeStyle = 'rgba(16,26,14,.36)'; const y0 = cy + 25 * S, y1 = cy + 15 * S; g.fillRect(0, y0, w, h - y0); g.lineWidth = .55 * S; g.beginPath(); g.moveTo(0, y1); g.lineTo(w, y1); g.stroke(); g.lineWidth = .4 * S; g.beginPath(); for (let x = 0, k = 0; x <= w + 200; x += 6 * S, k++) g[k ? 'lineTo' : 'moveTo'](x, k % 2 ? y1 : y0); g.stroke();
    });
    const m = this.mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: t })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
    const o = this.mesh(new THREE.PlaneGeometry(700, 600), this.mat(0x7d4a48), 0, -.06, 0); o.rotation.x = -Math.PI / 2; o.receiveShadow = true;
    for (const s of [-1, 1]) for (const q of [-1, 1]) { this.box(.06, 1.6, .06, 0xfff1d0, s * HL, .8, q * HW); const f = this.mesh(new THREE.PlaneGeometry(.55, .38), new THREE.MeshLambertMaterial({ color: 0xe4442c, side: 2 }), s * HL + .28, 1.4, q * HW); (this.flags ||= []).push(f); }
  }
  crowdTex(rows, cols, cs) {
    const seed = []; for (let i = 0; i < rows * cols; i++) seed.push([Math.random(), Math.random(), Math.random(), Math.random()]); const skins = ['#f0c39c', '#c98d62', '#8b5a3c', '#e0a982', '#5f3b28'];
    return [0, 1].map(f => this.tex(1024, 256, (g, w, h) => { g.fillStyle = '#4a2440'; g.fillRect(0, 0, w, h); const cw = w / cols, rh = h / rows; seed.forEach((s, i) => { const r = i / cols | 0, x = (i % cols) * cw + s[0] * 2, j = f && s[1] > .4 ? -rh * .22 : 0, y = r * rh + j; if (s[2] < .07) { g.fillStyle = '#d8573f'; g.fillRect(x + 1, r * rh + rh * .5, cw * .8, rh * .45); return; } g.fillStyle = cs[s[3] * cs.length | 0]; g.fillRect(x, y + rh * .42, cw * .86, rh * .62); if (f && s[1] > .7) { g.fillRect(x - 1, y + rh * .05, 2, rh * .5); g.fillRect(x + cw * .8, y + rh * .05, 2, rh * .5); } g.fillStyle = skins[s[0] * 5 | 0]; g.fillRect(x + cw * .2, y + rh * .06, cw * .45, rh * .4); g.fillStyle = 'rgba(40,20,25,.8)'; g.fillRect(x + cw * .2, y + rh * .03, cw * .45, rh * .14); }); }, { repeat: [1, 1] }));
  }
  ground() {
    this.crowdMats = []; const cream = this.mat(0xffe9c4), roof = new THREE.MeshLambertMaterial({ color: 0xd8573f, side: 2 }), dark = this.mat(0x4b2a45), teal = this.mat(0x1f8f86);
    const arch = this.tex(256, 256, (g, w, h) => { g.fillStyle = '#ffe3b8'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a3150'; g.beginPath(); g.moveTo(40, h); g.lineTo(40, 120); g.arc(128, 120, 88, Math.PI, 0); g.lineTo(216, h); g.fill(); g.fillStyle = '#ffb765'; g.fillRect(100, 150, 56, 106); }, { repeat: [14, 1] });
    const tier = (len, y0, z0, y1, z1, rep, grp, k) => { const cols = [['#e4442c', '#fff1d0', '#5a1430', '#f2a71b', '#fff'], ['#159a8c', '#fff7e6', '#e8e04a', '#7fc4e8', '#c85a7c']][k], tx = this.crowdTex(12, 120, cols); tx.forEach(t => { t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); }); const m = new THREE.MeshLambertMaterial({ map: tx[0] }); this.crowdMats.push({ m, tx, o: Math.random() * 9 }); const L = Math.hypot(y1 - y0, z1 - z0), p = this.mesh(new THREE.PlaneGeometry(len, L), m, 0, (y0 + y1) / 2, (z0 + z1) / 2, grp); p.rotation.x = -Math.atan2(z0 - z1, y1 - y0) * -1; p.rotation.x = -Math.atan2(Math.abs(z1 - z0), y1 - y0); };
    const stand = (len, x, z, ry, par) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; (par || this.scene).add(g);
      this.box(len, 1.5, .5, cream, 0, .75, 0, g); tier(len, 1.4, -.3, 8, -13, len / 48, g, 0); this.box(len, 2.6, .6, teal, 0, 9, -13.2, g); this.box(len, .35, .8, cream, 0, 10.4, -13.1, g); tier(len, 10.4, -13.6, 19, -25, len / 48, g, 1);
      const am = new THREE.MeshLambertMaterial({ map: arch.clone() }); am.map.needsUpdate = true; am.map.repeat.set(Math.round(len / 7), 1); this.mesh(new THREE.PlaneGeometry(len, 7.5), am, 0, 22.4, -25.4, g);
      const n = Math.round(len / 14); for (let i = 0; i < n; i++) { const c = this.mesh(new THREE.CylinderGeometry(len / n / 2, len / n / 2, 15, 10, 1, true, -Math.PI / 2, Math.PI), roof, -len / 2 + (i + .5) * len / n, 25.6, -19, g); c.rotation.x = Math.PI / 2; c.rotation.y = 0; c.scale.z = .42; } // scalloped shell roof
      for (let i = 0; i <= n; i++) this.box(.35, 16, .35, cream, -len / 2 + i * len / n, 18, -12.4, g);
    };
    stand(128, 0, -42, 0); stand(82, 66, 0, -Math.PI / 2); stand(82, -66, 0, Math.PI / 2); this.nearSide = new THREE.Group(); this.scene.add(this.nearSide); stand(128, 0, 47, Math.PI, this.nearSide);   // the near stand only shows in close-ups; the match camera sits above it
    for (const s of [-1, 1]) { const x = s * 78, z = -58; this.box(1.2, 46, 1.2, cream, x, 23, z); const b = this.box(11, 7, 1, dark, x, 47, z); b.lookAt(0, 0, 0); for (let i = 0; i < 12; i++) { const l = this.mesh(new THREE.CircleGeometry(.85, 8), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }), -4 + (i % 4) * 2.7, -2 + (i / 4 | 0) * 2, .56, b); } const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(64, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,200,.75)'); r.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), depthWrite: false, fog: false })); gl.scale.set(26, 26, 1); gl.position.set(x * .98, 47, z + 2); this.scene.add(gl); }
    const ads = [['FIZZWICK', '#e4442c', '#fff1d0'], ['Tandem Tyres', '#fff1d0', '#2b1238'], ['Halcyon Radio', '#1f8f86', '#fff1d0'], ['Bolt & Daughter', '#2b1238', '#ffb765'], ['Mossy Tea', '#ffb765', '#5a1430'], ['Kite Post', '#fff1d0', '#e4442c']].map(([s, a, b]) => new THREE.MeshLambertMaterial({ map: this.tex(512, 64, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.font = '900 46px "Changa One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h / 2 + 3); }) }));
    for (let i = 0; i < 14; i++) this.box(8.4, 1.05, .2, ads[i % 6], -56 + i * 8.6, .55, -38.4); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const b = this.box(8.4, 1.05, .2, ads[(i + 2) % 6], s * 59.5, .55, -31 + i * 8.6); b.rotation.y = -s * Math.PI / 2; }
  }
  // real 3D supporters in the front rows, bobbing in the vertex shader; flags and camera flashes on top
  fans() {
    let spots = []; const put = (len, x, z, ry) => { for (let r = 0; r < 9; r++) for (let i = 0; i < len / .82; i++) { if (Math.random() < .14) continue; const f = (r + .55) / 13.4, lx = -len / 2 + .4 + i * .82 + Math.random() * .15, ly = 1.4 + 6.6 * f, lz = -.3 - 12.7 * f; spots.push([x + lx * Math.cos(ry) + lz * Math.sin(ry), ly, z - lx * Math.sin(ry) + lz * Math.cos(ry), ry]); } };
    put(128, 0, -42, 0); put(82, 66, 0, -Math.PI / 2); put(82, -66, 0, Math.PI / 2);
    this.fanU = { t: { value: 0 }, e: { value: 0 } }; const cols = ['#e4442c', '#fff1d0', '#5a1430', '#f2a71b', '#ffffff', '#2b1238', '#1f8f86'], skins = ['#f0c39c', '#c98d62', '#8b5a3c', '#e0a982', '#5f3b28'];
    let par = null; const mk = (geo, dy, pal, arm) => {
      const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => { s.uniforms.uT = this.fanU.t; s.uniforms.uE = this.fanU.e; s.vertexShader = 'uniform float uT; uniform float uE;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.283; float keen = step(.35, fract(ph * 3.7));
        transformed.y += (abs(sin(uT * (5.0 + ph * .5) + ph)) * .38 * uE * keen) + sin(uT * 1.3 + ph) * .015; ${arm ? 'transformed.y += (uE > .55 ? .62 : 0.0) * keen;' : ''} transformed.x += sin(uT * 2.0 + ph) * .05 * uE;`); };
      const im = new THREE.InstancedMesh(geo, m, spots.length), M = new THREE.Matrix4(), c = new THREE.Color(); spots.forEach((s, i) => { M.makeRotationY(s[3]); M.setPosition(s[0], s[1] + dy, s[2]); im.setMatrixAt(i, M); im.setColorAt(i, c.set(pal[(Math.sin(i * 91.7) * 9999 % 1 + 1) % 1 * pal.length | 0])); }); im.frustumCulled = false; (par || this.scene).add(im);
    };
    mk(new THREE.CylinderGeometry(.2, .25, .62, 6), .42, cols); mk(new THREE.SphereGeometry(.135, 7, 5), .87, skins);
    const arms = new THREE.BoxGeometry(.62, .1, .1); mk(arms, .5, skins, true); const main = spots; spots = []; par = this.nearSide; put(128, 0, 47, Math.PI); mk(new THREE.CylinderGeometry(.2, .25, .62, 6), .42, cols); mk(new THREE.SphereGeometry(.135, 7, 5), .87, skins); mk(arms, .5, skins, true); spots = main;
    this.banners = []; for (let i = 0; i < 16; i++) { const s = spots[Math.random() * spots.length | 0], T = [['#e4442c', '#fff1d0'], ['#1f8f86', '#fff1d0'], ['#f2a71b', '#5a1430']][i % 3], g = new THREE.Group(); g.position.set(s[0], s[1] + 1, s[2]); g.rotation.y = s[3]; this.scene.add(g); this.mesh(new THREE.CylinderGeometry(.025, .025, 2.4, 5), this.mat(0xfff1d0), 0, .8, 0, g); const f = this.mesh(new THREE.PlaneGeometry(1.9, 1.15, 8, 1), new THREE.MeshLambertMaterial({ side: 2, map: this.tex(64, 32, (c, w, h) => { c.fillStyle = T[0]; c.fillRect(0, 0, w, h); c.fillStyle = T[1]; if (i % 2) c.fillRect(0, h * .36, w, h * .28); else c.fillRect(w * .36, 0, w * .28, h); }) }), .95, 1.4, 0, g); this.banners.push({ g, f, base: f.geometry.attributes.position.array.slice(), o: i }); }
    this.flash = []; const fm = this.tex(32, 32, c => { const r = c.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.3, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32); }); for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fm, transparent: true, depthWrite: false, fog: false })); s.scale.set(1.5, 1.5, 1); s.visible = false; this.scene.add(s); this.flash.push({ s, t: 0 }); } this.fanSpots = spots;
  }
  goals() {
    const net = this.tex(64, 64, g => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; g.strokeRect(0, 0, 64, 64); }); net.wrapS = net.wrapT = THREE.RepeatWrapping; this.nets = [];
    const nm = (a, b) => { const t = net.clone(); t.needsUpdate = true; t.repeat.set(a, b); return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: 2, depthWrite: false, opacity: .75 }); };
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * HL; this.scene.add(g); const w = this.mat(0xffffff), post = (r, h) => new THREE.CylinderGeometry(r, r, h, 8);
      for (const z of [-1, 1]) this.mesh(post(.07, GH), w, 0, GH / 2, z * (GW + .07), g).castShadow = true; const bar = this.mesh(post(.07, GW * 2 + .28), w, 0, GH + .07, 0, g); bar.rotation.x = Math.PI / 2; bar.castShadow = true;
      const back = this.mesh(new THREE.PlaneGeometry(GW * 2, GH, 12, 6), nm(30, 10), s * 2, GH / 2, 0, g); back.rotation.y = Math.PI / 2; back.userData = { s, base: back.geometry.attributes.position.array.slice(), k: 0 }; this.nets.push(back);
      const top = this.mesh(new THREE.PlaneGeometry(2, GW * 2), nm(8, 30), s, GH, 0, g); top.rotation.x = Math.PI / 2; for (const z of [-1, 1]) this.mesh(new THREE.PlaneGeometry(2, GH), nm(8, 10), s, GH / 2, z * GW, g);
    }
  }
  hitNet(x, z) { const n = this.nets[x < 0 ? 0 : 1]; n.userData.k = 1; n.userData.z = z; }
  ballMesh() {
    const t = this.tex(128, 64, (g, w, h) => { g.fillStyle = '#fffdf4'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8432c'; for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 6, 24, 14, 16); g.fillStyle = '#23324f'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32 + 20, 6, 10, 10); g.fillRect(i * 32 + 20, 48, 10, 10); } });
    this.ball = this.mesh(new THREE.SphereGeometry(.185, 14, 10), new THREE.MeshLambertMaterial({ map: t, emissive: 0x7a7468 })); this.ball.castShadow = true;
    this.blob = this.mesh(new THREE.CircleGeometry(.25, 14), new THREE.MeshBasicMaterial({ color: 0x15240f, transparent: true, opacity: .5, depthWrite: false }), 0, .02, 0); this.blob.rotation.x = -Math.PI / 2;
  }
  marker() {
    const g = this.mark = new THREE.Group(); this.scene.add(g); const m = new THREE.MeshBasicMaterial({ color: 0xffe14a, fog: false });
    this.arrow = this.mesh(new THREE.OctahedronGeometry(.24, 0), m, 0, 2.6, 0, g); this.ring = this.mesh(new THREE.RingGeometry(.52, .66, 20), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .8, depthWrite: false }), 0, .03, 0, g); this.ring.rotation.x = -Math.PI / 2;
    this.aim = this.mesh(new THREE.ConeGeometry(.35, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .85 }), 0, .1, 0); this.aim.rotation.order = 'YXZ'; this.aim.rotation.x = Math.PI / 2; this.aim.scale.z = .15;
  }
  face(skin, hair, R, bald) { // painted head: hairline, brows, eyes, mouth, light and stubble. The front of the sphere is u = .25
    const hex = (c, k) => `rgb(${(c >> 16) * k | 0},${(c >> 8 & 255) * k | 0},${(c & 255) * k | 0})`;
    return this.tex(256, 128, (g, w, h) => { const c = w * .25; g.fillStyle = hex(skin, 1); g.fillRect(0, 0, w, h); if (!bald) { g.fillStyle = hex(hair, 1); g.fillRect(0, 0, w, h * .27); g.fillRect(w * .47, 0, w * .56, h * .6); g.beginPath(); g.ellipse(c, h * .27, w * .13, h * (.03 + R(7) * .05), 0, 0, 7); g.fillStyle = hex(skin, 1); g.fill(); g.fillStyle = hex(hair, 1); g.fillRect(0, 0, w * .055, h * .54); g.fillRect(w * .445, 0, w * .05, h * .54); }
      if (R(8) > .55) { g.fillStyle = hex(hair, 1); g.globalAlpha = R(8) > .8 ? .75 : .22; g.beginPath(); g.ellipse(c, h * .73, w * .105, h * .13, 0, 0, Math.PI); g.fill(); g.globalAlpha = 1; }
      g.fillStyle = hex(skin, .8); g.fillRect(c - 3, h * .5, 6, h * .08); for (const s of [-1, 1]) { const x = c + s * w * .052; g.fillStyle = hex(skin, .78); g.beginPath(); g.ellipse(x, h * .455, 8, 6, 0, 0, 7); g.fill(); g.fillStyle = '#f6efe6'; g.beginPath(); g.ellipse(x, h * .465, 5.5, 2.8, 0, 0, 7); g.fill(); g.fillStyle = '#2a1a14'; g.beginPath(); g.arc(x, h * .465, 2.6, 0, 7); g.fill(); g.strokeStyle = hex(hair, .8); g.lineWidth = 3; g.beginPath(); g.moveTo(x - 7, h * .405 + (s < 0 ? 1 : 0)); g.lineTo(x + 7, h * .405 + (s > 0 ? 1 : 0)); g.stroke(); }
      g.fillStyle = hex(skin, .62); g.fillRect(c - 8, h * .665, 16, 2.6); g.fillStyle = hex(skin, .86); g.fillRect(c - 6, h * .69, 12, 2.5); });
  }
  setTeams(teams) {
    for (const m of this.men) this.scene.remove(m.root); this.men = []; const skins = [0xf2c6a0, 0xd9a077, 0xa86d47, 0x74482f, 0xe8b48c], hairs = [0x2a1a14, 0x5b3420, 0xc98f3d, 0x171214, 0x8c3b1c];
    const gkc = [{ c1: '#d6e04a', c2: '#2b1238', shorts: '#2b1238', num: '#2b1238', style: 'sleeves' }, { c1: '#ff9ec4', c2: '#5a1430', shorts: '#5a1430', num: '#5a1430', style: 'sleeves' }];
    const lathe = (pts, n = 18) => new THREE.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? pts.slice().reverse() : pts).map(p => new THREE.Vector2(...p)), n);
    const G = this.geo ||= {
      torso: lathe([[.236, -.13], [.222, -.02], [.2, .1], [.205, .22], [.232, .36], [.24, .46], [.215, .54], [.14, .6], [.075, .63]]), shoulder: new THREE.SphereGeometry(.084, 12, 9), collar: new THREE.TorusGeometry(.074, .015, 6, 14),
      pelvis: lathe([[.01, -.15], [.16, -.14], [.18, -.04], [.17, .08]], 14), sleeve: lathe([[.08, 0], [.086, -.08], [.1, -.215], [.088, -.22]], 12), arm: lathe([[.056, -.1], [.058, -.22], [.044, -.3]], 9), fore: lathe([[.046, 0], [.052, -.08], [.034, -.25]], 9), hand: new THREE.SphereGeometry(.05, 8, 6),
      thighS: lathe([[.085, .04], [.112, -.08], [.14, -.31], [.12, -.315]], 12), thigh: lathe([[.098, -.24], [.088, -.36], [.066, -.46]], 10), sock: lathe([[.066, .03], [.08, -.1], [.072, -.2], [.046, -.4]], 10), foot: new THREE.SphereGeometry(.09, 10, 7),
      head: new THREE.SphereGeometry(.145, 18, 14), neck: new THREE.CylinderGeometry(.062, .075, .14, 10), nose: new THREE.ConeGeometry(.02, .05, 5), ear: new THREE.SphereGeometry(.03, 6, 5), hair: new THREE.SphereGeometry(.152, 16, 9, 0, 7, 0, 1.35), mop: new THREE.SphereGeometry(.166, 14, 9, 0, 7, 0, 1.7), bun: new THREE.SphereGeometry(.07, 8, 6) };
    gkc.push({ c1: '#26232b', c2: '#26232b', shorts: '#26232b', num: '#26232b', style: 'plain' }); [...teams, { ...teams[0], code: 'REF' }].forEach((T0, tm) => { for (let i = 0; i < (tm === 2 ? 1 : 11); i++) {
      const T = i ? T0 : gkc[tm], id = tm * 11 + i, R = n => { const x = Math.sin(id * 91.7 + n * 37.3 + T0.code.charCodeAt(0)) * 9999; return x - Math.floor(x); }, skin = this.mat(skins[R(1) * 5 | 0]), hair = this.mat(hairs[R(2) * 5 | 0]);
      const kit = new THREE.MeshLambertMaterial({ map: this.tex(512, 256, (g, w, h) => Kits.paint(g, w, h, T, NUMS[i], tm === 2, tm === 2 ? '' : T0.players[i])) }), sl = this.mat(['sleeves', 'halves'].includes(T.style) ? T.c2 : T.c1), sh = this.mat(T.shorts), so = this.mat(T.c1 === T.shorts ? T.c2 : T.c1), boot = this.mat(['#1a1418', '#fff1d0', '#e4442c'][R(4) * 3 | 0]);
      const root = new THREE.Group(); root.rotation.order = 'YXZ'; const hips = new THREE.Group(); hips.position.y = .93; root.add(hips); const spine = new THREE.Group(); hips.add(spine); const add = (g, m, x, y, z, p, c = true) => { const k = this.mesh(g, m, x, y, z, p); k.castShadow = c; return k; };
      const to = add(G.torso, kit, 0, .02, 0, spine); to.scale.z = .68; add(G.pelvis, sh, 0, 0, 0, hips, false).scale.z = .72; const co = add(G.collar, sl, 0, .635, .004, spine, false); co.rotation.x = Math.PI / 2; add(G.neck, skin, 0, .65, 0, spine, false); const head = new THREE.Group(); head.position.y = .8; spine.add(head); head.scale.setScalar(.84); const hs = R(3), sk = skins[R(1) * 5 | 0], hc = hairs[R(2) * 5 | 0], bald = hs < .1; add(G.head, new THREE.MeshLambertMaterial({ map: this.face(sk, hc, R, bald) }), 0, 0, 0, head).scale.set(.9, 1.13, 1); add(G.nose, skin, 0, -.02, .148, head, false).rotation.x = -.35; for (const x of [-.128, .128]) add(G.ear, skin, x, -.005, -.005, head, false).scale.set(.5, 1.1, .8);
      if (!bald) { const h = add(hs > .8 ? G.mop : G.hair, hair, 0, .022, -.012, head, false); h.scale.set(.93, 1.08, 1); h.rotation.x = -.42; if (hs > .66 && hs < .8) add(G.bun, hair, 0, .06, -.17, head, false); }
      const limb = x => { const a = new THREE.Group(); a.position.set(x * .232, .53, 0); spine.add(a); add(G.shoulder, sl, 0, 0, 0, a, false); add(G.sleeve, sl, 0, 0, 0, a, false); add(G.arm, i ? skin : sl, 0, 0, 0, a); const f = new THREE.Group(); f.position.y = -.3; a.add(f); add(G.fore, i ? skin : sl, 0, 0, 0, f); add(G.hand, i ? skin : this.mat(tm === 2 ? 0xd9a077 : 0xfff1d0), 0, -.285, 0, f, false).scale.set(...(i || tm === 2 ? [.75, 1.35, .95] : [1.3, 1.7, 1.2])); return [a, f]; };
      const leg = x => { const a = new THREE.Group(); a.position.set(x * .1, 0, 0); hips.add(a); add(G.thighS, sh, 0, 0, 0, a); add(G.thigh, skin, 0, 0, 0, a, false); const f = new THREE.Group(); f.position.y = -.44; a.add(f); add(G.sock, so, 0, 0, 0, f); add(G.foot, boot, 0, -.435, .055, f, false).scale.set(.62, .6, 1.5); return [a, f]; };
      const [aL, fL] = limb(1), [aR, fR] = limb(-1), [lL, kL] = leg(1), [lR, kR] = leg(-1); root.scale.setScalar(1.07 + R(6) * .07); this.scene.add(root); const cardM = tm === 2 ? this.mesh(new THREE.BoxGeometry(.09, .13, .01), new THREE.MeshBasicMaterial({ color: 0xffd93b }), 0, -.4, 0, fR) : null; if (cardM) cardM.visible = false; this.men.push({ card: cardM, root, hips, spine, head, aL, aR, fL, fR, lL, lR, kL, kR });
    } });
  }
  pose(m, p, holding, t) {
    const s = hyp(p.vx, p.vz), a = clamp(s / 7.5, 0, 1), sn = Math.sin(p.phase), cs = Math.cos(p.phase), R = m.root.rotation, q = p.stD ? clamp(p.stT / p.stD, 0, 1) : 0;
    const run = clamp((s - 4.6) / 2.6, 0, 1), amp = clamp(s / 4.5, 0, 1) * lerp(.52, 1.08, run);   // run: 0 = jog, 1 = sprint
    let lL = -sn * amp - run * .12, lR = sn * amp - run * .12, kL = Math.max(0, cs) * amp * lerp(1.5, 1.75, run) + .12, kR = Math.max(0, -cs) * amp * lerp(1.5, 1.75, run) + .12, aL = sn * a * lerp(.5, 1.15, run), aR = -sn * a * lerp(.5, 1.15, run), fL = -.3 - a * lerp(.75, 1.2, run), fR = fL, zL = lerp(.2, .13, run), zR = -zL, sp = a * lerp(.08, .34, run), hy = .925 + Math.abs(cs) * a * lerp(.03, .065, run) - run * .02, rx = 0, rz = 0, hd = 0, tw = -sn * a * lerp(.1, .24, run), wide = 0;
    if (a < .1) { const b = Math.sin(t * 2 + m.root.id); sp = .06 + b * .02; hy = .91; kL = kR = .16; lL = lR = -.08; }
    const st = p.st;
    if (st === 'kick') { const f = q < .35 ? q / .35 : 1, k = q < .35 ? 0 : (q - .35) / .65; lR = lerp(lerp(.2, 1.05, f), -1.25, Math.min(1, k * 2.2)) * (k > .6 ? 1 - (k - .6) * 1.6 : 1); kR = q < .35 ? 1.3 * f : Math.max(.05, 1.3 - k * 4); lL = -.1; kL = .22; aL = -1; aR = .7; zL = .8; zR = -.7; sp = .12; tw = lerp(-.4, .4, k); }
    else if (st === 'slide') { const e = Math.min(1, q * 6); rx = -1.12 * e; lR = -.35; kR = .05; lL = -.9; kL = 1.5; aL = .9; aR = .7; zL = .9; zR = -.9; sp = .55; hy = .82; }
    else if (st === 'dive') { const e = Math.min(1, q * 4.5), hi = clamp((p.jump - .3) / .5, 0, 1); // low: flat along the ground; high: stretched up into the corner
      rz = p.side * lerp(1.52, 1.12, hi) * e; const top = lerp(-2.45, -3.05, hi); aL = aR = lerp(-.8, top, e); fL = fR = -.08; lL = lerp(-.55, -.1, hi); lR = lerp(-.1, .45, hi); kL = lerp(.9, .25, hi); kR = lerp(.25, .9, hi); sp = lerp(.18, -.12, hi); }
    else if (st === 'smother') { const e = Math.min(1, q * 5); rz = p.side * 1.45 * e; aL = aR = -1.5; fL = fR = -.55; zL = -.1; zR = .1; lL = -.9 * e; lR = -.6 * e; kL = 1.4 * e; kR = 1.1 * e; sp = .5 * e; hd = .2; }
    else if (st === 'fall') { rx = 1.42 * Math.min(1, q * 4); aL = aR = -2.2; lL = .15; lR = -.1; kR = .7; sp = -.1; }
    else if (st === 'getup') { rx = .75 * (1 - q); hy = lerp(.55, .92, q); lL = -1.2 * (1 - q); kL = 1.7 * (1 - q); kR = 1.4 * (1 - q); aL = aR = -.6 * (1 - q); }
    else if (st === 'head') { aL = -.9; aR = -.9; zL = .9; zR = -.9; lL = .3; lR = .1; kL = .9; kR = .7; sp = q < .4 ? -.25 : .3; hd = q < .4 ? -.35 : .4; if (p.id % 11 === 0) { aL = aR = -2.9; zL = .1; zR = -.1; } }
    else if (st === 'hold') { aL = aR = -2.8; fL = fR = -.5; zL = -.12; zR = .12; sp = -.08; }
    else if (st === 'throw') { aL = aR = lerp(-3.1, -1, Math.min(1, q * 2)); fL = fR = -.3; zL = -.1; zR = .1; sp = .3; lL = -.4; lR = .3; }
    else if (st === 'cheer') { const b = Math.abs(Math.sin(t * 7 + p.id)); hy += b * .22; aL = aR = -2.6 - b * .4; zL = .35; zR = -.35; kL = kR = .2 + (1 - b) * .4; lL = lR = -.2 * (1 - b); }
    else if (st === 'card') { aR = -2.95; fR = -.1; zR = -.05; aL = .1; }
    else if (st === 'stumble') { sp = .5; aL = -1.1; aR = -.6; zL = .9; zR = -1; kL = .7; }
    if (st === 'run' && s > 2.2 && p.wx !== undefined) { // turning: lean in, drop the hips and plant the outside leg; braking: sit back on the heels
      const w = hyp(p.wx, p.wz), c = (p.vx * p.wz - p.vz * p.wx) / s, back = w < .5 ? 1 : clamp((.35 - (p.vx * p.wx + p.vz * p.wz) / (s * w)) * 1.4, 0, 1); rz = clamp(c * .055, -.36, .36); const t = Math.min(1, Math.abs(rz) / .3); hy -= t * .07 + back * .09; wide = t * .22 * Math.sign(rz || 1); zL += .5 * t + .4 * back; zR -= .5 * t + .4 * back;
      if (back > .05) { sp = lerp(sp, -.12, back); lL = lerp(lL, -.75, back); lR = lerp(lR, -.25, back); kL = lerp(kL, .45, back); kR = lerp(kR, .8, back); }
    }
    if (holding && (st === 'run' || st === 'getup')) { aL = aR = -.95; fL = fR = -.75; zL = -.22; zR = .22; }
    R.set(rx, Math.PI / 2 - p.h, rz); m.hips.position.y = hy; m.hips.rotation.y = tw; m.spine.rotation.set(sp, -tw * 2, 0); m.head.rotation.x = hd - sp * .6; m.lL.rotation.set(lL, 0, .03 + Math.max(0, wide)); m.lR.rotation.set(lR, 0, -.03 + Math.min(0, wide)); m.kL.rotation.x = kL; m.kR.rotation.x = kR; m.aL.rotation.set(aL, 0, zL); m.aR.rotation.set(aR, 0, zR); m.fL.rotation.x = fL; m.fR.rotation.x = fR;
  }
  showCard(c) { const m = this.men[22]; if (!this.ref || !m) return; m.card.material.color.set(c === 'red' ? 0xe0261c : 0xffd93b); this.cardT = 2.6; }
  referee(b, dt, view) {   // trails play, a few metres off the ball; he is only drawn, he never touches it
    const m = this.men[22]; if (!m) return; const r = this.ref ||= { x: -8, z: -9, vx: 0, vz: 0, h: 0, phase: 0, st: 'run', stD: 0, id: 22 }; m.root.visible = view !== 'replay' && view !== 'cheer'; if (!dt) return; this.cardT = Math.max(0, (this.cardT || 0) - dt); const up = this.cardT > 0; m.card.visible = up; r.st = up ? 'card' : 'run'; if (up) { r.vx = r.vz = 0; m.root.position.set(r.x, 0, r.z); this.pose(m, r, false, this.t); return; }
    const dx = b.x - (b.x > 0 ? 11 : -11) * .9 - r.x, dz = clamp(b.z - 9, -26, 20) - r.z, d = Math.hypot(dx, dz), v = d < 2 ? 0 : Math.min(6.6, d * .8), k = 1 - Math.exp(-4 * dt); r.vx = lerp(r.vx, dx / (d || 1) * v, k); r.vz = lerp(r.vz, dz / (d || 1) * v, k); r.x += r.vx * dt; r.z += r.vz * dt; if (Math.hypot(b.x - r.x, b.z - r.z) < 4) r.z -= 4 * dt; const s = Math.hypot(r.vx, r.vz); r.phase += s * dt * 1.75; const w = s > 1 ? Math.atan2(r.vz, r.vx) : Math.atan2(b.z - r.z, b.x - r.x); r.h += clamp(angDiff(w, r.h), -7 * dt, 7 * dt); m.root.position.set(r.x, 0, r.z); this.pose(m, r, false, this.t);
  }
  resize() { const w = innerWidth, h = innerHeight, k = this.retro ? Math.min(1, 540 / h) : Math.min(devicePixelRatio || 1, 2); this.r.setPixelRatio(1); this.r.setSize(Math.round(w * k), Math.round(h * k), false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  snapCam(x, z) { this.cx = x; this.cz = z; }
  // f = { players, ball, ctrl, set, k (blend between the last two sim steps), view }
  draw(f, dt) {
    this.t += dt; const k = f.k ?? 1, b = f.ball, bx = lerp(b.ox, b.x, k), by = lerp(b.oy, b.y, k), bz = lerp(b.oz, b.z, k);
    f.players.forEach((p, i) => { const m = this.men[i]; m.root.visible = !p.off; if (p.off) return; m.root.position.set(lerp(p.ox, p.x, k), lerp(p.oy, p.y, k), lerp(p.oz, p.z, k)); this.pose(m, p, f.holder === i, this.t); });
    this.referee(b, dt, f.view); this.ball.position.set(bx, Math.max(by, .11) + .04, bz); const v = hyp(b.vx, b.vz); if (v > .2) this.ball.rotateOnWorldAxis(new THREE.Vector3(b.vz / v, 0, -b.vx / v), v * dt / .2); this.blob.position.set(bx, .025, bz); this.blob.scale.setScalar(1 + by * .12);
    const c = f.ctrl; const markOn = !!c && (!f.view || f.view === 'low'); this.mark.visible = markOn && f.view !== 'low'; if (markOn) { this.mark.position.set(lerp(c.ox, c.x, k), 0, lerp(c.oz, c.z, k)); this.arrow.position.y = 2.65 + c.y + Math.sin(this.t * 6) * .07; this.arrow.rotation.y = this.t * 3; }
    const s = f.set; this.aim.visible = !!s; if (s) { this.aim.position.set(s.x + Math.cos(s.a) * 2.2, .08, s.z + Math.sin(s.a) * 2.2); this.aim.rotation.y = Math.PI / 2 - s.a; }
    this.nearSide.visible = !!f.view && f.view !== 'menu'; this.fanU.t.value = this.t; this.fanU.e.value = clamp(this.excite * 1.1, .06, 1);
    for (const q of this.banners) { const a = q.f.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = q.base[i * 3] + .95; a.array[i * 3 + 2] = Math.sin(this.t * 6 - x * 3 + q.o) * .13 * x; } a.needsUpdate = true; q.g.rotation.z = Math.sin(this.t * (1.2 + this.excite * 2.4) + q.o) * (.12 + this.excite * .3); }
    for (const q of this.flash) { q.t -= dt; if (q.t < 0 && Math.random() < dt * (.12 + this.excite * 1.6)) { const p = this.fanSpots[Math.random() * this.fanSpots.length | 0]; q.s.position.set(p[0], p[1] + 1, p[2] + .3); q.t = .09; } q.s.visible = q.t > 0; }
    for (const g of this.flags) g.rotation.y = Math.sin(this.t * 5 + g.position.x) * .35; const beat = 1 + this.excite * 7; for (const q of this.crowdMats) q.m.map = q.tx[Math.sin(this.t * beat + q.o) > (this.excite > .3 ? 0 : .8) ? 1 : 0];
    for (const n of this.nets) { const u = n.userData; if (u.k > .01) { u.k *= Math.exp(-2.2 * dt); const a = n.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const z = -a.array[i * 3], d = z - u.z; a.array[i * 3 + 2] = u.s * .8 * u.k * Math.exp(-d * d * .6) * Math.cos(this.t * 14) ** 2; } a.needsUpdate = true; } }
    const C = this.cam, fov = (f.view ? (f.view === 'low' ? 30 : 24) : 14) * (C.aspect < 1.5 ? 1.2 : 1); if (C.fov !== fov) { C.fov = fov; C.updateProjectionMatrix(); } const e = 1 - Math.exp(-3.2 * dt), tx = clamp(bx + clamp(b.vx * .28, -5, 5), -39, 39), tz = clamp(bz, -30, 30) * (f.wide ? .3 : 1); this.cx = lerp(this.cx, tx, e); this.cz = lerp(this.cz, tz, e);
    if (f.view === 'replay') { const g = Math.sign(f.gx || 1); C.position.set(g * 34 , 5.5, 27); C.lookAt(lerp(bx, g * 47, .35), 1, bz * .7); }
    else if (f.view === 'low') { const L = f.low, fx = Math.cos(L.a), fz = Math.sin(L.a); C.position.set(L.x - fx * L.back + fz * 1.9, L.up, L.z - fz * L.back - fx * 1.9); C.lookAt(L.x + fx * 14, .6, L.z + fz * 14); }
    else if (f.view === 'cheer') { const p = f.star, a = p.h + Math.sin(this.t * .5) * .5; C.position.set(clamp(p.x + Math.cos(a) * 3.7, -56, 56), 1.62, clamp(p.z + Math.sin(a) * 3.7, -36.5, 39)); C.lookAt(p.x, 1.42 + p.y * .6, p.z); }
    else if (f.view === 'ref' && this.ref) { const q = this.ref, h = q.h + .35; C.position.set(q.x + Math.cos(h) * 5.2, 1.7, q.z + Math.sin(h) * 5.2); C.lookAt(q.x, 1.6, q.z); }
    else if (f.view === 'menu') { const a = this.t * .06; C.position.set(Math.sin(a) * 40, 13, 58); C.lookAt(this.cx * .5, 3, -6); }
    else { const z = this.cz * .86 + 1.5, k = this.close ? .8 : 1; C.position.set(this.cx, 29 * k, z + 70 * k); C.lookAt(this.cx, 0, z); }
    if (c && !f.view) { const v = this.tag ||= new THREE.Vector3(); v.set(lerp(c.ox, c.x, k), 3.0 + c.y, lerp(c.oz, c.z, k)).project(C); this.tagX = (v.x + 1) / 2; this.tagY = (1 - v.y) / 2; } this.sun.target.position.set(this.cx, 0, this.cz * .5); this.sun.position.set(this.cx - 46, 62, this.cz * .5 - 38); this.r.render(this.scene, C);
  }
}
