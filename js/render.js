// All drawing. Every texture is painted here on a canvas; there are no image or model files.
const Kits = {
  // paint a wrapped shirt: u = .5 is the back, u = 0/1 the front
  paint(g, w, h, T, num, plain, name) {
    const f = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); }; f(T.c1, 0, 0, w, h); g.lineJoin = 'round';
    const S = T.style, c = T.c2;
    if (S === 'halves') { f(c, 0, 0, w * .25, h); f(c, w * .5, 0, w * .25, h); }
    if (S === 'stripes') for (let i = 0; i < 12; i += 2) f(c, i * w / 12 + w / 24, 0, w / 12, h);
    if (S === 'hoops') for (let i = 0; i < 6; i += 2) f(c, 0, i * h / 6 + h / 12, w, h / 6);
    if (S === 'pin') for (let i = 0; i < 16; i++) f(c, i * w / 16, 0, w / 90, h);
    if (S === 'band') f(c, 0, h * .36, w, h * .22);
    if (S === 'sleeves') { f(c, w * .2, 0, w * .1, h); f(c, w * .7, 0, w * .1, h); }
    if (S === 'sash' || S === 'chevron') for (const o of [0, w * .5, w]) { g.strokeStyle = c; g.lineWidth = h * .2; g.beginPath(); if (S === 'sash') { g.moveTo(o - w * .2, 0); g.lineTo(o + w * .2, h); } else { g.moveTo(o - w * .2, h * .2); g.lineTo(o, h * .6); g.lineTo(o + w * .2, h * .2); } g.stroke(); }
    if (num && !plain) { g.font = `900 ${h * .52}px "Changa One", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = h * .06; g.strokeStyle = T.c1; g.strokeText(num, w / 2, h * .52); g.fillStyle = T.num; g.fillText(num, w / 2, h * .52); }
    if (name) { // name above the number, then cloth folds and side shading
      g.font = `900 ${h * .125}px "Barlow Semi Condensed", Arial, sans-serif`; g.lineWidth = h * .026; const s = name.toUpperCase(), k = Math.min(1, w * .285 / g.measureText(s).width), W = g.measureText(s).width * k, r = w * .3; for (const pen of ['strokeText', 'fillText']) { let x = -W / 2; for (const c of s) { const l = g.measureText(c).width * k, a = (x + l / 2) / r; g.save(); g.translate(w / 2 + Math.sin(a) * r, h * .155 + (1 - Math.cos(a)) * r); g.rotate(a); g.scale(k, 1); g[pen](c, 0, 0); g.restore(); x += l; } }   // letter by letter along an arc across the shoulders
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
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; this.retro = true;
    const s = this.scene = new THREE.Scene(); s.fog = new THREE.Fog(0xc9b299, 130, 420);
    this.cam = new THREE.PerspectiveCamera(24, 16 / 9, 1, 900); this.look = new THREE.Vector3(0, 0, 0); this.cx = 0; this.cz = 0;
    s.add(this.hemi = new THREE.HemisphereLight(0xf2f1f4, 0x6e6a66, .67)); const sun = this.sun = new THREE.DirectionalLight(0xfff3e0, .85); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 40, bottom: -40, near: 10, far: 200 }); sun.shadow.bias = -.0012; sun.shadow.radius = 1.6; s.add(sun, sun.target);
    this.mats = {}; this.men = []; this.t = 0; this.excite = 0;
    this.sky(); this.pitch(); this.ground(); this.fans(); this.goals(); this.ballMesh(); this.marker(); this.resize();
  }
  tex(w, h, fn, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); } return t; }
  mat(c) { return this.mats[c] ||= new THREE.MeshLambertMaterial({ color: c }); }
  mesh(g, m, x = 0, y = 0, z = 0, parent = this.scene) { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); parent.add(k); return k; }
  box(w, h, d, c, x, y, z, parent) { return this.mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'object' ? c : this.mat(c), x, y, z, parent); }

  sky() {
    const t = this.tex(1024, 512, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, 0, h * .56); [[0, '#4a5a78'], [.45, '#8a8b98'], [.78, '#d3b093'], [1, '#e8cfa8']].forEach(a => k.addColorStop(...a)); g.fillStyle = k; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) { const y = h * (.2 + Math.random() * .3), x = Math.random() * w, l = 50 + Math.random() * 150; g.fillStyle = `rgba(240,${215 + Math.random() * 20 | 0},200,${.05 + Math.random() * .1})`; g.beginPath(); g.ellipse(x, y, l, 3 + Math.random() * 6, 0, 0, 7); g.fill(); }
    });
    const m = this.dome = this.mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false })); m.rotation.y = 1;
    for (const [z, c, a, b] of [[-260, 0x80808c, 26, 1], [-215, 0x5f626c, 17, 7]]) { const sh = new THREE.Shape(); sh.moveTo(-400, -5); for (let x = -400; x <= 400; x += 10) sh.lineTo(x, a + Math.sin(x * .017 + b) * a * .4 + Math.sin(x * .05 + b) * a * .16); sh.lineTo(400, -5); (this.hills ||= []).push(this.mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: c, fog: false }), 0, 0, z)); }
  }
  pitchTex(night) {
    const S = 20, W = 125, H = 88; return this.tex(W * S, H * S, (g, w, h) => {
      // mown in both directions; the mower leaves ragged edges
      g.fillStyle = '#67804f'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(34,52,20,.3)';
      for (let i = 1; i < 31; i += 2) { const a = i * w / 31, b = (i + 1) * w / 31; g.beginPath(); g.moveTo(a, 0); for (let y = 0; y <= h; y += 3) g.lineTo(a + (Math.random() - .5) * 5, y); g.lineTo(b, h); for (let y = h; y >= 0; y -= 3) g.lineTo(b + (Math.random() - .5) * 5, y); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(34,52,20,.2)'; for (let i = 0; i < 22; i += 2) { const y0 = i * h / 22, y1 = y0 + h / 22; g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= w; x += 9) g.lineTo(x, y0 + (Math.random() - .5) * 4); for (let x = w; x >= 0; x -= 9) g.lineTo(x, y1 + (Math.random() - .5) * 4); g.closePath(); g.fill(); }
      for (let i = 0; i < 260; i++) { const x = Math.random() * w, y = Math.random() * h, r = 30 + Math.random() * 90, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 2 ? 'rgba(150,140,80,.10)' : 'rgba(40,66,26,.10)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(30,60,20,.06)' : 'rgba(200,215,130,.035)'; g.fillRect(Math.random() * w, Math.random() * h, 9, 3); }
      const cx = w / 2, cy = h / 2, wear = (x, y, a, b, n) => { for (let i = 0; i < n; i++) { const t = Math.random() * 7, q = Math.random(), X = cx + (x + Math.cos(t) * q * a) * S, Y = cy + (y + Math.sin(t) * q * b) * S, k = 14 + Math.random() * 34, z = g.createRadialGradient(X, Y, 0, X, Y, k); z.addColorStop(0, `rgba(${108 + Math.random() * 18 | 0},${106 + Math.random() * 14 | 0},70,.12)`); z.addColorStop(1, 'rgba(114,112,70,0)'); g.fillStyle = z; g.fillRect(X - k, Y - k, k * 2, k * 2); } }; wear(47.5, 0, 5, 5.5, 130); wear(-47.5, 0, 5, 5.5, 130); wear(0, 0, 7, 3.4, 60); wear(41.5, 0, 1.5, 1.5, 12); wear(-41.5, 0, 1.5, 1.5, 12);
      g.strokeStyle = 'rgba(226,232,210,.5)'; g.lineWidth = .13 * S; const R = (x, y, a, b) => g.strokeRect(cx + x * S, cy + y * S, a * S, b * S), A = (x, y, r, a, b) => { g.beginPath(); g.arc(cx + x * S, cy + y * S, r * S, a, b); g.stroke(); };
      R(-HL, -HW, HL * 2, HW * 2); g.beginPath(); g.moveTo(cx, cy - HW * S); g.lineTo(cx, cy + HW * S); g.stroke(); A(0, 0, 9.15, 0, 7); g.fillStyle = '#fffcee';
      for (const s of [-1, 1]) { R(s < 0 ? -HL : HL - 16.5, -20.15, 16.5, 40.3); R(s < 0 ? -HL : HL - 5.5, -9.15, 5.5, 18.3); const a = Math.acos(5.5 / 9.15); A(s * (HL - 11), 0, 9.15, s < 0 ? -a : Math.PI - a, s < 0 ? a : Math.PI + a); g.beginPath(); g.arc(cx + s * (HL - 11) * S, cy, .14 * S, 0, 7); g.fill(); for (const q of [-1, 1]) { const a = s > 0 ? (q > 0 ? 2 : 1) : (q > 0 ? 3 : 0); A(s * HL, q * HW, 1, a * Math.PI / 2, (a + 1) * Math.PI / 2); } }
      g.beginPath(); g.arc(cx, cy, .14 * S, 0, 7); g.fill();
      if (night) return;
      // the stands' shade: a solid strip along the near side and over one goal, edged by the roof beams. Painted once, so nothing doubles up
      const c = document.createElement('canvas'); c.width = w / 2; c.height = h / 2; const q = c.getContext('2d'); q.scale(.5, .5); q.fillStyle = q.strokeStyle = '#0c1a08'; const y0 = cy + 24 * S, y1 = cy + 16 * S, x0 = cx + 37 * S, x1 = cx + 28 * S; q.fillRect(0, y0, w, h); q.fillRect(x0, 0, w, h);
      const truss = (a, b, n, P) => { q.lineWidth = .9 * S; q.beginPath(); q.moveTo(...P(a, 1)); q.lineTo(...P(b, 1)); q.stroke(); q.lineWidth = .75 * S; q.beginPath(); for (let i = 0; i <= n; i++) q[i ? 'lineTo' : 'moveTo'](...P(a + (b - a) * i / n, i % 2)); q.stroke(); }; truss(0, x1, 14, (t, k) => [t, k ? y1 : y0]); truss(0, y1, 9, (t, k) => [k ? x1 : x0, t]);
      g.globalAlpha = .4; g.filter = 'blur(3px)'; g.drawImage(c, 0, 0, w, h); g.filter = 'none'; g.globalAlpha = 1;
    });
  }
  pitch() {
    const m = this.grass = this.mesh(new THREE.PlaneGeometry(125, 88), new THREE.MeshLambertMaterial({ map: this.pitchTex(false), color: new THREE.Color(.98, .93, .99) })); this.grassMaps = [m.material.map]; this.blades(m.material); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
    const o = this.mesh(new THREE.PlaneGeometry(700, 600), this.mat(0x77736b), 0, -.06, 0); o.rotation.x = -Math.PI / 2; o.receiveShadow = true;
    for (const s of [-1, 1]) for (const q of [-1, 1]) { this.box(.06, 1.6, .06, 0xfff1d0, s * HL, .8, q * HW); const f = this.mesh(new THREE.PlaneGeometry(.55, .38), new THREE.MeshLambertMaterial({ color: 0xe4442c, side: 2 }), s * HL + .28, 1.4, q * HW); (this.flags ||= []).push(f); }
  }
  blades(mat) {   // the painted pitch is 5 cm a dot: a second, finer pattern of blades shows in close-ups and fades out with distance
    const t = this.tex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = Math.random() < .5 ? 40 + Math.random() * 50 : 165 + Math.random() * 80; g.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},.38)`; g.fillRect(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 2, 5 + Math.random() * 12); } }, { repeat: [1, 1] });
    mat.onBeforeCompile = q => { q.uniforms.uBlade = { value: t }; q.fragmentShader = 'uniform sampler2D uBlade;\n' + q.fragmentShader.replace('* getShadowMask()', '* mix(.36, 1., getShadowMask())').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(1., .5 + texture2D(uBlade, vUv * vec2(36., 25.)).g, .12 + .88 * smoothstep(.015, .045, gl_FragCoord.w));'); };
  }
  // evening, or a night match under four floodlights: each player then throws a faint four-pointed star of shadows
  setNight(on) {
    this.night = on; this.grassMaps[+on] ||= this.pitchTex(on); this.grass.material.map = this.grassMaps[+on]; this.grass.material.needsUpdate = true;
    this.hemi.color.set(on ? 0xdfe8ff : 0xf2f1f4); this.hemi.groundColor.set(on ? 0x46524a : 0x6e6a66); this.hemi.intensity = on ? .7 : .67; this.sun.color.set(on ? 0xf4f6ff : 0xfff3e0); this.sun.intensity = on ? .52 : .85; this.sun.castShadow = !on; this.scene.fog.color.set(on ? 0x141a33 : 0xc9b299);
    this.dome.material.color.set(on ? 0x232c55 : 0xffffff); this.hills.forEach((h, i) => h.material.color.set(on ? [0x1a1d3a, 0x12142a][i] : [0x80808c, 0x5f626c][i]));
    if (!this.star) {
      const t = this.tex(64, 128, (g, w, h) => { const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(0,0,0,.9)'); q.addColorStop(.6, 'rgba(0,0,0,.6)'); q.addColorStop(1, 'rgba(0,0,0,.15)'); g.fillStyle = q; for (const x of [21, 34]) g.fillRect(x, h * .52, 9, h * .48); g.beginPath(); g.moveTo(18, h * .56); g.lineTo(12, h * .2); g.lineTo(52, h * .2); g.lineTo(46, h * .56); g.fill(); g.beginPath(); g.ellipse(32, h * .11, 8, 11, 0, 0, 7); g.fill(); });
      const geo = new THREE.PlaneGeometry(.95, 1.9); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -.95); this.star = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: t, color: 0x0a1406, transparent: true, opacity: .4, depthWrite: false }), 92); this.star.frustumCulled = false; this.star.renderOrder = 1; this.scene.add(this.star);
    }
    this.star.visible = on;
  }
  stars() { const d = this.starO ||= new THREE.Object3D(); for (let i = 0; i < 23; i++) { const m = this.men[i], q = m && m.root.position, show = m && m.root.visible, flat = m ? Math.min(1, Math.abs(m.root.rotation.x) + Math.abs(m.root.rotation.z)) : 0; for (let k = 0; k < 4; k++) { const a = .62 + (k > 1 ? Math.PI : 0) + (k % 2 ? Math.PI - 1.24 : 0); if (show) { d.position.set(q.x - Math.sin(a) * q.y, .022 + k * .002, q.z - Math.cos(a) * q.y); d.rotation.y = a; d.scale.set(1, 1, 1 - flat * .5); } else { d.scale.set(0, 0, 0); } d.updateMatrix(); this.star.setMatrixAt(i * 4 + k, d.matrix); } } this.star.instanceMatrix.needsUpdate = true; }
  crowdTex(cs) {   // 36 m of terrace, 14 rows deep: people drawn one by one, back rows first, twice (sitting, and arms up)
    const rows = 14, cols = 72, seed = []; for (let i = 0; i < rows * cols; i++) seed.push([0, 0, 0, 0, 0].map(Math.random)); const skins = ['#b98f70', '#96684a', '#6b442e', '#a87c5e', '#49301f'], hair = ['#17120f', '#2a1d14', '#4a3826', '#0f0d0e', '#6b6560'];
    return [0, 1].map(f => this.tex(2048, 1024, (g, w, h) => {
      const cw = w / cols, rh = h / rows; for (let r = 0; r < rows; r++) { g.fillStyle = r % 2 ? '#2b2830' : '#262229'; g.fillRect(0, r * rh, w, rh); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, r * rh + rh * .86, w, rh * .14); }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const s = seed[r * cols + c], stair = c % 36 > 33; if (stair) { for (let k = 0; k < 2; k++) { g.fillStyle = '#6d6a62'; g.fillRect(c * cw, r * rh + k * rh / 2, cw, rh / 2 - 3); g.fillStyle = '#a89a3a'; g.fillRect(c * cw, r * rh + (k + 1) * rh / 2 - 5, cw, 4); } continue; }
        const x = (c + .5 + (r % 2 ? .22 : -.22) * (c % 36 > 0 && c % 36 < 33)) * cw + (s[0] - .5) * cw * .3, z = 1.12 + s[3] * .24, y = r * rh - 9 + s[1] * 15 + (r ? 0 : 12); if (s[2] < .04) { g.fillStyle = '#5b3a3c'; g.fillRect(c * cw + 3, (r + .5) * rh, cw - 6, rh * .42); continue; }
        // head, neck, sloping shoulders, sleeves, bare forearms: resting, folded, clapping, pointing or up in the air
        const up = f && s[1] > .35, d = up ? -rh * .13 : 0, sk = skins[s[3] * 5 | 0], col = cs[s[4] * cs.length | 0], how = s[2] * 7 % 1, Y = y + d, B = (r + 1) * rh, W = cw * .41 * z, limb = (pts, c1, lw) => { g.strokeStyle = c1; g.lineWidth = lw; g.beginPath(); pts.forEach((q, k) => k ? g.lineTo(x + q[0], Y + q[1]) : g.moveTo(x + q[0], Y + q[1])); g.stroke(); }; g.lineCap = g.lineJoin = 'round';
        g.fillStyle = 'rgba(8,7,12,.3)'; g.beginPath(); g.ellipse(x + 3, Y + 26, W + 4, 22, 0, 0, 7); g.fill(); g.fillStyle = how < .5 ? '#20222c' : how < .75 ? '#35435c' : '#4a443c'; g.fillRect(x - W * .8, B - 20, W * 1.6, 20);
        g.fillStyle = col; g.beginPath(); g.moveTo(x - W * .78, B - 14); g.lineTo(x - W, Y + 33); g.quadraticCurveTo(x - W * .95, Y + 25, x - 4, Y + 21); g.lineTo(x + 4, Y + 21); g.quadraticCurveTo(x + W * .95, Y + 25, x + W, Y + 33); g.lineTo(x + W * .78, B - 14); g.fill();
        const sh = g.createLinearGradient(x - W, 0, x + W, 0); sh.addColorStop(0, 'rgba(255,255,255,.1)'); sh.addColorStop(.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = sh; g.fillRect(x - W, Y + 24, W * 2, B - Y - 38); if (how > .8) { g.fillStyle = 'rgba(20,18,26,.75)'; g.fillRect(x - 2, Y + 23, 4, B - Y - 37); }
        if (up && s[2] > .3) for (const k of s[2] > .6 ? [-1, 1] : [s[0] > .5 ? 1 : -1]) { limb([[k * W * .8, 30], [k * W * 1.02, 15]], col, 6.5); limb([[k * W * 1.02, 13], [k * W * .8, -5]], sk, 4.5); }
        else if (how < .35) { limb([[-W * .8, 42], [W * .5, 38]], sk, 5); limb([[W * .8, 43], [-W * .4, 43]], sk, 4.5); } else if (how < .6) { limb([[-W * .85, 40], [-1, 33]], sk, 4.5); limb([[W * .85, 40], [2, 32]], sk, 4.5); } else { limb([[-W * .88, 32], [-W * .85, 46]], sk, 4); limb([[W * .88, 32], [W * .85, 46]], sk, 4); }
        g.fillStyle = sk; g.fillRect(x - 3, Y + 17, 6, 7); g.beginPath(); g.ellipse(x, Y + 12, 5.6 * z, 7.8 * z, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 1.5, Y + 7, 4, 11); g.fillRect(x - 3.5, Y + 10.5, 7, 2);
        g.fillStyle = s[1] > .88 ? col : hair[s[0] * 5 | 0]; g.beginPath(); g.ellipse(x, Y + 8, 6.4 * z, 5.6 * z, 0, Math.PI, 0); g.fill(); if (s[1] > .88) g.fillRect(x - 7, Y + 7, 9, 2); if (s[0] > .84 && !up) { g.fillStyle = s[3] > .5 ? '#a8382c' : '#c9b05a'; g.fillRect(x - 6, Y + 19, 12, 5); g.fillRect(x - 5, Y + 22, 4, 13); }
      }
    }, { repeat: [1, 1] }));
  }
  ground() {
    this.crowdMats = []; const cream = this.mat(0x9c9890), roof = new THREE.MeshLambertMaterial({ color: 0x565a66, side: 2 }), dark = this.mat(0x33323a), teal = this.mat(0x34343d), rail = this.mat(0xb4473f), flags = [0, 1].map(n => this.tex(2048, 96, (g, w, h) => { // cloth banners the fans have tied along the front of the upper tier, one after another
      const T = [['NORTH BANK', '#f4f2ec', '#1f3f86'], ['ALWAYS GOLDEN', '#f0b429', '#2b1238'], ['HARBOUR END', '#1f3f86', '#f4f2ec'], ['SING UP', '#b8322a', '#f4f2ec'], ['TILL THE LIGHTS GO OUT', '#1d1d24', '#f0b429'], ['OLD TOWN 1907', '#1f7d6f', '#f4f2ec'], ['ONE MORE GOAL', '#f4f2ec', '#b8322a'], ['EAST SIDE CHOIR', '#1f3f86', '#f0b429'], ['NEVER HOME EARLY', '#f4f2ec', '#1d1d24']]; g.fillStyle = '#2c2c35'; g.fillRect(0, 0, w, h);
      let x = 14 + n * 30; for (let i = n * 4; x < w - 120; i++) { const [t, a, b] = T[i % T.length]; g.font = '900 50px "Changa One", Impact, sans-serif'; const l = Math.min(w - 10 - x, g.measureText(t).width * .8 + 46), y = 5 + (i * 7 % 5), H = h - 15 - (i * 5 % 7); g.fillStyle = a; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + 7, x + l, y); g.lineTo(x + l - 2, y + H); g.quadraticCurveTo(x + l / 2, y + H + 5, x + 2, y + H - 2); g.fill();
        g.save(); g.translate(x + l / 2, y + H / 2 + 6); g.scale(.8, 1); g.fillStyle = b; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)'; g.fillRect(x + l * (k + .3) / 5, y + 3, l * .07, H - 4); } x += l + 10 + (i * 13 % 34); }
    }));
    const arch = this.tex(256, 256, (g, w, h) => { g.fillStyle = '#6f6c6c'; g.fillRect(0, 0, w, h); g.fillStyle = '#26242c'; g.beginPath(); g.moveTo(40, h); g.lineTo(40, 120); g.arc(128, 120, 88, Math.PI, 0); g.lineTo(216, h); g.fill(); g.fillStyle = '#8d7a58'; g.fillRect(108, 176, 40, 80); }, { repeat: [14, 1] });
    const tier = (len, y0, z0, y1, z1, rep, grp, k) => { const cols = [['#a8382c', '#e4e2de', '#1c1b22', '#c9c8c8', '#f4f3f0', '#17161c', '#5d7ea6', '#2b2a33', '#88898f', '#33415f'], ['#dddbd8', '#3f6590', '#1a191f', '#b9b8ba', '#7d2f2b', '#24232b', '#efeeec', '#6f7078', '#15141a', '#4c5a74']][k], tx = this.crowdTex(cols); tx.forEach(t => { t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); }); const m = new THREE.MeshLambertMaterial({ map: tx[0] }); m.color.setScalar(k ? .82 : 1.02); this.crowdMats.push({ m, tx, o: Math.random() * 9 }); const L = Math.hypot(y1 - y0, z1 - z0), p = this.mesh(new THREE.PlaneGeometry(len, L), m, 0, (y0 + y1) / 2, (z0 + z1) / 2, grp); p.rotation.x = -Math.atan2(z0 - z1, y1 - y0) * -1; p.rotation.x = -Math.atan2(Math.abs(z1 - z0), y1 - y0); };
    const stand = (len, x, z, ry, par) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; (par || this.scene).add(g);
      this.box(len, 1.5, .5, cream, 0, .75, 0, g); tier(len, 1.4, -.3, 8, -13, len / 36, g, 0); for (const y of [1.95, 2.4]) this.box(len, .06, .06, rail, 0, y, .1, g); { const n = Math.round(len / 2.6), im = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, .95, .07), rail, n), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, M.makeTranslation(-len / 2 + (i + .5) * len / n, 1.95, .1)); im.frustumCulled = false; g.add(im); } this.box(len, 2.6, .6, teal, 0, 9, -13.2, g); { const bt = flags[len > 100 ? 0 : 1], fm = new THREE.MeshLambertMaterial({ map: bt }); fm.color.setScalar(1.02); this.mesh(new THREE.PlaneGeometry(len, len * 96 / 2048 * (len > 100 ? .42 : .64)), fm, 0, 9.05, -12.86, g); } this.box(len, .35, .8, cream, 0, 10.4, -13.1, g); tier(len, 10.4, -13.6, 19, -25, len / 36, g, 1);
      const am = new THREE.MeshLambertMaterial({ map: arch.clone() }); am.map.needsUpdate = true; am.map.repeat.set(Math.round(len / 7), 1); this.mesh(new THREE.PlaneGeometry(len, 7.5), am, 0, 22.4, -25.4, g);
      const n = Math.round(len / 14); for (let i = 0; i < n; i++) { const c = this.mesh(new THREE.CylinderGeometry(len / n / 2, len / n / 2, 15, 10, 1, true, -Math.PI / 2, Math.PI), roof, -len / 2 + (i + .5) * len / n, 25.6, -19, g); c.rotation.x = Math.PI / 2; c.rotation.y = 0; c.scale.z = .42; } // scalloped shell roof
      for (let i = 0; i <= n; i++) this.box(.35, 16, .35, cream, -len / 2 + i * len / n, 18, -12.4, g);
    };
    stand(128, 0, -42, 0); stand(82, 66, 0, -Math.PI / 2); stand(82, -66, 0, Math.PI / 2); this.nearSide = new THREE.Group(); this.scene.add(this.nearSide); stand(128, 0, 47, Math.PI, this.nearSide);   // the near stand only shows in close-ups; the match camera sits above it
    for (const s of [-1, 1]) { const x = s * 78, z = -58; this.box(1.2, 46, 1.2, cream, x, 23, z); const b = this.box(11, 7, 1, dark, x, 47, z); b.lookAt(0, 0, 0); for (let i = 0; i < 12; i++) { const l = this.mesh(new THREE.CircleGeometry(.85, 8), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }), -4 + (i % 4) * 2.7, -2 + (i / 4 | 0) * 2, .56, b); } const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(64, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,200,.75)'); r.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), depthWrite: false, fog: false })); gl.scale.set(26, 26, 1); gl.position.set(x * .98, 47, z + 2); this.scene.add(gl); }
    const ads = [['FIZZWICK', '#e4442c', '#fff1d0'], ['Tandem Tyres', '#f7f5f0', '#2b1238'], ['Halcyon Radio', '#1f8f86', '#fff1d0'], ['Bolt & Daughter', '#2b1238', '#ffb765'], ['Mossy Tea', '#ffb765', '#5a1430'], ['Kite Post', '#f7f5f0', '#e4442c']].map(([s, a, b]) => new THREE.MeshLambertMaterial({ color: 0xffffff, map: this.tex(512, 64, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.font = '900 46px "Changa One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h / 2 + 3); }) })); ads.forEach(m => m.color.setScalar(1.42));   // lit from the front, so they read as clean white and strong colour
    const board = (n, x, z, y, h, o) => { for (let i = 0; i < n; i++) { const b = this.box(o.w, h, .2, ads[(i * o.step + o.from) % 6], x + (o.turn ? 0 : i * (o.w + .15)), y, z + (o.turn ? i * (o.w + .15) : 0)); if (o.turn) b.rotation.y = o.turn; const uv = b.geometry.attributes.uv; for (let k = 0; k < 16; k++) uv.setXY(k, .01, .95); } };   // lettering on the face only, plain edges
    board(15, -56, -37.8, .5, 1, { w: 7.9, step: 1, from: 0 }); board(15, -56, -40.4, 1.15, .75, { w: 7.9, step: 5, from: 3 }); for (const s of [-1, 1]) { board(10, s * 58.6, -35, .5, 1, { w: 7.9, step: 1, from: 2, turn: -s * Math.PI / 2 }); board(10, s * 61.6, -35, 1.15, .75, { w: 7.9, step: 5, from: 1, turn: -s * Math.PI / 2 }); }
    const at = []; for (let i = 0; i < 9; i++) at.push([-50 + i * 12.4 + (i * 37 % 5), -39.2, 0]); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) at.push([s * 60.2, -29 + i * 11.4 + (i * 13 % 4), -s * Math.PI / 2]);
    const M = new THREE.Matrix4(), part = (geo, c, y, f = 0) => { const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: c }), at.length); at.forEach(([x, z, a], i) => { M.makeRotationY(a); M.setPosition(x + Math.sin(a) * f, y, z + Math.cos(a) * f); im.setMatrixAt(i, M); }); im.frustumCulled = false; this.scene.add(im); };   // stewards in yellow, facing the pitch
    part(new THREE.CylinderGeometry(.15, .13, .88, 8), 0x1d1d26, .44); part(new THREE.CylinderGeometry(.24, .2, .62, 8), 0xb9c02c, 1.17); part(new THREE.CylinderGeometry(.205, .205, .08, 8), 0xd8d8d0, 1.05); part(new THREE.SphereGeometry(.115, 8, 6), 0xa87c5e, 1.63); part(new THREE.CylinderGeometry(.12, .125, .09, 8), 0x15151c, 1.72);
  }
  fans() {
    let spots = []; const put = (len, x, z, ry) => { for (let r = 0; r < 9; r++) for (let i = 0; i < len / .82; i++) { if (Math.random() < .14) continue; const f = (r + .55) / 13.4, lx = -len / 2 + .4 + i * .82 + Math.random() * .15, ly = 1.4 + 6.6 * f, lz = -.3 - 12.7 * f; spots.push([x + lx * Math.cos(ry) + lz * Math.sin(ry), ly, z - lx * Math.sin(ry) + lz * Math.cos(ry), ry]); } };
    put(128, 0, -42, 0); put(82, 66, 0, -Math.PI / 2); put(82, -66, 0, Math.PI / 2);
    this.banners = []; for (let i = 0; i < 16; i++) { const s = spots[Math.random() * spots.length | 0], T = [['#a8382a', '#c9c0a8'], ['#1f6f69', '#c9c0a8'], ['#a87a24', '#4a1a2a']][i % 3], g = new THREE.Group(); g.position.set(s[0], s[1] + 1, s[2]); g.rotation.y = s[3]; this.scene.add(g); this.mesh(new THREE.CylinderGeometry(.025, .025, 2.4, 5), this.mat(0xfff1d0), 0, .8, 0, g); const f = this.mesh(new THREE.PlaneGeometry(1.9, 1.15, 8, 1), new THREE.MeshLambertMaterial({ side: 2, map: this.tex(64, 32, (c, w, h) => { c.fillStyle = T[0]; c.fillRect(0, 0, w, h); c.fillStyle = T[1]; if (i % 2) c.fillRect(0, h * .36, w, h * .28); else c.fillRect(w * .36, 0, w * .28, h); }) }), .95, 1.4, 0, g); this.banners.push({ g, f, base: f.geometry.attributes.position.array.slice(), o: i }); }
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
    const t = this.tex(256, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2036';   // dark five-sided patches in two staggered rings, one on each pole
      const patch = (x, y, a, b, up) => { for (const o of [-w, 0, w]) { g.beginPath(); for (let k = 0; k < 5; k++) { const q = k / 5 * Math.PI * 2 + (up ? -1 : 1) * Math.PI / 2; g.lineTo(x + o + Math.cos(q) * a, y + Math.sin(q) * b); } g.fill(); } }; for (let i = 0; i < 5; i++) { patch(i * w / 5, h * .35, 14, 12, true); patch((i + .5) * w / 5, h * .65, 14, 12, false); } g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9); });
    this.ball = this.mesh(new THREE.SphereGeometry(.145, 16, 12), new THREE.MeshLambertMaterial({ map: t, emissive: 0x5c5c5c })); this.ball.castShadow = true;
    this.blob = this.mesh(new THREE.CircleGeometry(.19, 14), new THREE.MeshBasicMaterial({ color: 0x10190c, transparent: true, opacity: .62, depthWrite: false }), 0, .02, 0); this.blob.rotation.x = -Math.PI / 2;
  }
  marker() {
    const g = this.mark = new THREE.Group(); this.scene.add(g); const m = new THREE.MeshBasicMaterial({ color: 0xffe14a, fog: false });
    this.arrow = this.mesh(new THREE.ConeGeometry(.2, .3, 4), m, 0, 2.6, 0, g); this.ring = this.mesh(new THREE.RingGeometry(.52, .66, 20), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .8, depthWrite: false }), 0, .03, 0, g); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.arrow.rotation.x = Math.PI; this.arrow.rotation.order = 'YXZ';
    this.aim = this.mesh(new THREE.ConeGeometry(.35, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .85 }), 0, .1, 0); this.aim.rotation.order = 'YXZ'; this.aim.rotation.x = Math.PI / 2; this.aim.scale.z = .15;
  }
  setTeams(teams) {
    for (const m of this.men) this.drop(m); this.men = [];
    this.sides = [...teams, { ...teams[0], code: 'REF' }]; this.sides.forEach((T, tm) => { for (let i = 0; i < (tm === 2 ? 1 : 11); i++) this.men.push(this.man(tm, i, NUMS[i], T.players[i])); });
  }
  man(tm, i, num, name) {
    const gkc = [{ c1: '#2f7d4a', c2: '#16301f', shorts: '#16301f', num: '#f2efe0', style: 'sleeves' }, { c1: '#ff9ec4', c2: '#5a1430', shorts: '#5a1430', num: '#5a1430', style: 'sleeves' }, { c1: '#d8dc34', c2: '#1b1a22', shorts: '#1b1a22', num: '#1b1a22', style: 'plain' }];
    const T0 = this.sides[tm], skins = [0xe8b890, 0xcf9670, 0x9c6443, 0x6a412b, 0xdba67e], hairs = [0x231712, 0x4a2c1c, 0xb0803a, 0x141012, 0x7a3a1e];
      const id = tm * 11 + i, dice = num === NUMS[i] ? id : id + num * 29, R = n => { const x = Math.sin(dice * 91.7 + n * 37.3 + T0.code.charCodeAt(0)) * 9999; return x - Math.floor(x); }, hs = R(3);
      const m = Body.build(this, { T: i ? T0 : gkc[tm], num, name, skin: skins[R(1) * 5 | 0], hair: hairs[(R(1) * 5 | 0) === 2 || (R(1) * 5 | 0) === 3 ? (R(2) < .6 ? 3 : 0) : [0, 1, 3, 1, 0, 2, 4, 3][R(2) * 8 | 0]], bald: hs < .1, long: hs >= .87, band: hs > .94 || (hs > .74 && hs < .78), R, gk: !i && tm < 2, ref: tm === 2, boot: ['#1a1418', '#e9e4da', '#b8372a'][R(4) * 3 | 0] }, hs < .1 ? 0 : hs < .38 ? 1 : hs < .72 ? 2 : hs < .87 ? 3 : 4);
      const k = 1.05 + R(6) * .06, w = k * (.98 + R(5) * .11); m.root.scale.set(w, k, w); m.gait = [.9 + R(31) * .2, .75 + R(32) * .5, (R(33) - .5) * .7, R(34) ** 2 * .3, (R(35) - .5) * .2, .85 + R(36) * .3, R(37) * .025, .7 + R(38) * .9, (R(39) - .5) * .08]; this.scene.add(m.root); m.card = tm === 2 ? this.mesh(new THREE.BoxGeometry(.09, .13, .01), new THREE.MeshBasicMaterial({ color: 0xffd93b }), 0, -.4, 0, m.fR) : null; if (m.card) m.card.visible = false;
    return m;
  }
  drop(m) { this.scene.remove(m.root); m.mesh.material.map.dispose(); m.mesh.material.dispose(); m.mesh.skeleton.dispose(); }
  swap(p) { this.drop(this.men[p.id]); this.men[p.id] = this.man(p.team, p.i, p.num, p.name); }   // a substitute has his own face, name and number
  // the running cycle of one leg, thigh and knee in eighths of a stride: folded under him, driving forward, reaching, landing, standing on it, pushing, off the toes, shin lifting level behind
  leg(q, run) {
    const J = [-.12, -.42, -.46, -.3, -.02, .2, .32, .16], S = [-.42, -.84, -.86, -.5, -.1, .22, .42, .24], j = [1.0, .8, .42, .3, .46, .36, .34, .78], k = [1.72, 1.4, .8, .42, .56, .36, .24, 1.3], u = ((q / (Math.PI * 2)) % 1 + 1) % 1 * 8, i = u | 0, f = u - i;
    const c = (T, a) => { const p0 = T[(i + 7) % 8], p1 = T[i], p2 = T[(i + 1) % 8], p3 = T[(i + 2) % 8]; return p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0))); };
    return [lerp(c(J), c(S), run), lerp(c(j), c(k), run)];
  }
  // how far to tip the foot for a leg at these angles (flat on the grass as far as an ankle allows), and how far below the hip that foot then reaches
  foot(h, n) { const g = h + n, a = clamp(-g, -.42, .5), e = g + a; return [a, .44 * Math.cos(h) + .435 * Math.cos(g) + .055 * Math.cos(e) + Math.max(0, .15 * Math.sin(e), -.06 * Math.sin(e))]; }
  get kicks() { return this._k ||= {
    pass: { hit: .32, lR: [.25, .5, -.22, -.66, -.5], kR: [.5, .8, .2, .06, .15], lL: [-.4, -.3, -.05, .14, .15], kL: [.35, .52, .66, .62, .45], sp: [.2, .16, .08, -.1, 0], rz: [0, -.06, -.1, -.09, -.04], tw: [-.15, -.24, .1, .24, .15], aL: [.3, .45, -.5, -1.15, -.85], aR: [-.3, -.35, .3, .6, .4], zL: [.3, .6, .75, .6, .45], zR: [.3, .65, .8, .7, .45] },
    loft: { hit: .42, lR: [.35, .85, -.3, -1.2, -.8], kR: [.7, 1.35, .25, .08, .25], lL: [-.5, -.35, -.05, .16, .15], kL: [.3, .52, .66, .55, .4], sp: [.1, 0, -.12, -.2, -.05], rz: [0, -.13, -.21, -.17, -.06], tw: [-.2, -.34, .1, .32, .2], aL: [.4, .5, -.5, -1.2, -.9], aR: [-.2, .1, .4, .7, .4], zL: [.5, 1, 1.25, 1, .55], zR: [.5, .95, 1.1, 1, .55] },
    shoot: { hit: .46, lR: [.4, 1, -.2, -1.32, -.95], kR: [.9, 1.65, .4, .1, .3], lL: [-.55, -.4, -.05, .22, .2], kL: [.35, .62, .76, .6, .4], sp: [.25, .22, .3, .34, .2], rz: [0, -.17, -.28, -.22, -.08], tw: [-.3, -.52, .1, .52, .35], aL: [.4, .5, -.5, -1.1, -.8], aR: [0, .3, .6, .9, .5], zL: [.6, 1.15, 1.4, 1.1, .6], zR: [.6, 1.1, 1.35, 1.2, .6] } }; }
  pose(m, p, holding, t) {
    const s = hyp(p.vx, p.vz), a = clamp(s / 7.5, 0, 1), sn = Math.sin(p.phase), cs = Math.cos(p.phase), R = m.root.rotation, q = p.stD ? clamp(p.stT / p.stD, 0, 1) : 0;
    const run = clamp((s - 4.6) / 2.6, 0, 1), amp = clamp(s / 4.5, 0, 1) * lerp(.5, .84, run) * m.gait[0];   // run: 0 = jog, 1 = sprint
    const dt = clamp(t - (m.pt ?? t), 0, .1), ease = (k, v, r = 7) => m[k] = lerp(m[k] ?? v, v, 1 - Math.exp(-r * dt)); m.pt = t;
    const dir = p.watch && s > .4 ? Math.atan2(p.vz, p.vx) - p.h : 0, fw = ease('fw', Math.cos(dir), 12), sd = ease('sd', Math.abs(Math.sin(dir)), 12);   // which way the feet go compared with the chest
    const go = clamp(s / 3.4, 0, 1), G = m.gait[0], [hL, nL] = this.leg(p.phase, run), [hR, nR] = this.leg(p.phase + Math.PI, run); let lL = hL * go * G * fw, lR = hR * go * G * fw, kL = lerp(.12, nL, go), kR = lerp(.12, nR, go), aL = sn * a * lerp(.62, .95, run) + run * .12, aR = -sn * a * lerp(.62, .95, run) + run * .12, fL = -.34 - a * lerp(.75, .62, run) + sn * a * .3, fR = -.34 - a * lerp(.75, .62, run) - sn * a * .3, zL = lerp(.2 + a * .22, .56, run) + a * .08, zR = -zL, sp = a * lerp(.3, .46, run), hy = lerp(.925, Math.max(this.foot(lL, kL)[1], this.foot(lR, kR)[1]) + sn * sn * lerp(.01, .04, run), go), rx = 0, rz = 0, hd = 0, tw = -sn * a * lerp(.12, .3, run), wide = 0;
    kL = lerp(kL, .3, sd * .6); kR = lerp(kR, .3, sd * .6); const open = sd * amp * (.1 + .32 * (.5 + .5 * Math.sin(p.phase * 2)));   // side-steps: feet apart, feet together
    const idle = ease('idle', a < .1 && p.st === 'run' ? 1 : 0), ready = ease('ready', p.ready ? 1 : 0, 5); let bend = 0;
    if (idle > .01) { // standing: breathing, the weight moving from one leg to the other, hands on hips for some
      const b = Math.sin(t * 2 + m.root.id), sw = Math.sin(t * .45 + m.root.id * 1.7), e = idle * (1 - ready), hip = m.taker ? 1 : m.root.id % 3 === 0 && !holding && !m.guard ? clamp(sw * 3 + 1, 0, 1) : 0, g = (v, w) => lerp(v, w, e);
      sp = g(sp, .06 + b * .02); hy = g(hy, .91); kL = g(kL, .12 + Math.max(0, sw) * .24); kR = g(kR, .12 + Math.max(0, -sw) * .24); lL = g(lL, -.06 - Math.max(0, sw) * .12); lR = g(lR, -.06 - Math.max(0, -sw) * .12); tw = g(tw, sw * .07); rz = g(rz, sw * .03);
      aL = g(aL, lerp(-.08, .32, hip)); aR = g(aR, lerp(.02, .32, hip)); zL = g(zL, lerp(.17, .8, hip)); zR = -zL; fL = fR = g(fL, lerp(-.28, -.75, hip)); bend = hip * e * 1.75;
    }
    if (ready > .01) { const g = (v, w) => lerp(v, w, ready * .8), k = 1 - amp * .5; kL = g(kL, kL + .34 * k); kR = g(kR, kR + .34 * k); lL -= .24 * k * ready; lR -= .24 * k * ready; hy -= .045 * ready; sp = g(sp, .24); aL = g(aL, -.12 - aL * .3); aR = g(aR, -.12 - aR * .3); zL = g(zL, .36); zR = -zL; fL = fR = g(fL, -.95); }
    { const G = m.gait, e = a * (1 - ready); aL *= lerp(1, G[1], e); aR *= lerp(1, G[1], e); fL += G[2] * e; fR += G[2] * e; zL += G[3] * e; zR -= G[3] * e; sp += G[4] * run; kL *= lerp(1, G[5], run); kR *= lerp(1, G[5], run); tw *= lerp(1, G[7], e); rz += cs * G[8] * e; hd += G[4] * -.4 * run; }   // everybody runs in their own way
    const st = p.wall && p.st === 'head' ? 'run' : p.st;
    if (st === 'kick') { // five moments from the clip: stepping in, drawn back, on the ball, through it, coming down. He sits onto a bent standing leg, leans away from the ball and throws his arms wide
      const K = this.kicks[p.kk] || this.kicks.pass, T = [0, .5 * K.hit, K.hit, K.hit + (1 - K.hit) * .42, 1], i = q < T[1] ? 0 : q < T[2] ? 1 : q < T[3] ? 2 : 3, u = clamp((q - T[i]) / (T[i + 1] - T[i]), 0, 1), f = i === 2 ? 1 - (1 - u) ** 2 : i === 1 ? u * u : u * u * (3 - 2 * u), k = n => lerp(K[n][i], K[n][i + 1], f);
      lR = k('lR'); kR = k('kR'); lL = k('lL'); kL = k('kL'); sp = k('sp'); rz = k('rz'); tw = k('tw'); aL = k('aL'); aR = k('aR'); zL = k('zL'); zR = -k('zR'); fL = fR = -.32; hd = .12; hy = this.foot(lL, kL)[1]; }
    else if (st === 'slide') { const e = Math.min(1, q * 6); rx = -1.12 * e; lR = -.35; kR = .05; lL = -.9; kL = 1.5; aL = .9; aR = .7; zL = .9; zR = -.9; sp = .55; hy = .82; }
    else if (st === 'dive') { const e = Math.min(1, q * 4.5), hi = clamp((p.jump - .3) / .5, 0, 1); // low: flat along the ground; high: stretched up into the corner
      rz = p.side * lerp(1.52, 1.12, hi) * e; const top = lerp(-2.45, -3.05, hi); aL = aR = lerp(-.8, top, e); fL = fR = -.08; lL = lerp(-.55, -.1, hi); lR = lerp(-.1, .45, hi); kL = lerp(.9, .25, hi); kR = lerp(.25, .9, hi); sp = lerp(.18, -.12, hi); }
    else if (st === 'smother') { const e = Math.min(1, q * 5); rz = p.side * 1.45 * e; aL = aR = -1.5; fL = fR = -.55; zL = -.1; zR = .1; lL = -.9 * e; lR = -.6 * e; kL = 1.4 * e; kR = 1.1 * e; sp = .5 * e; hd = .2; }
    else if (st === 'fall') { rx = 1.42 * Math.min(1, q * 4); aL = aR = -2.2; lL = .15; lR = -.1; kR = .7; sp = -.1; }
    else if (st === 'getup') { rx = .75 * (1 - q); hy = lerp(.55, .92, q); lL = -1.2 * (1 - q); kL = 1.7 * (1 - q); kR = 1.4 * (1 - q); aL = aR = -.6 * (1 - q); }
    else if (st === 'head') { // up with the arms, body arched like a bow, then the snap forward
      const u = clamp(q / .38, 0, 1), k = clamp((q - .38) / .22, 0, 1), dn = clamp((q - .72) / .28, 0, 1), hi = clamp((p.jump || 0) / .6, .25, 1); aL = lerp(-.4, -1.55, u) + k * 1.5; aR = lerp(-.4, -1.35, u) + k * 1.3; zL = lerp(.3, .85, u); zR = -zL; fL = fR = -.9; lL = lerp(-.7, .42 * hi, u) - k * .75 * hi; lR = lerp(.1, .5 * hi, u) - k * .55 * hi; kL = lerp(.9, 1.1 * hi, u) - k * .7 * hi + dn * .5; kR = lerp(.3, 1.25 * hi, u) - k * .8 * hi + dn * .5; sp = lerp(.2, -.34 * hi, u) + k * .8 * hi; hd = lerp(0, -.35, u) + k * .75; if (p.id % 11 === 0) { aL = aR = -2.9; zL = .1; zR = -.1; } }
    else if (st === 'hold') { aL = aR = -2.8; fL = fR = -.5; zL = -.12; zR = .12; sp = -.08; }
    else if (st === 'throw') { const u = clamp(q / .4, 0, 1), k = clamp((q - .4) / .35, 0, 1); aL = aR = lerp(lerp(-2.6, -3.35, u), -1.1, k); fL = fR = lerp(lerp(-.5, -1.5, u), -.15, k); zL = -.12; zR = .12; sp = lerp(-.28 * u, .42, k); hd = .1; lL = -.4; lR = lerp(.2, .42, k); kL = .25; kR = .2 + .3 * k; hy = .9; }
    else if (st === 'cheer') { const b = Math.abs(Math.sin(t * 7 + p.id)); hy += b * .22; aL = aR = -2.6 - b * .4; zL = .35; zR = -.35; kL = kR = .2 + (1 - b) * .4; lL = lR = -.2 * (1 - b); }
    else if (st === 'sad') { aR = -1.05; fR = -2.15; zR = .3; aL = .05; fL = -.15; sp = .16; hd = .42; hy = .915; }
    else if (st === 'card') { aR = -2.95; fR = -.1; zR = -.05; aL = .1; }
    else if (st === 'stumble') { const e = Math.sin(clamp(q, 0, 1) * Math.PI) * .6 + .4, o = p.id % 2 ? 1 : -1; sp = .62 * e; hd = -.3 * e; rz = o * .2 * e; hy = .925 - .09 * e; aL = -1.3 * e; aR = o * .7 * e; zL = .95 * e; zR = -1.1 * e; fL = fR = -.4; lL = lerp(lL, o > 0 ? -.95 : .5, e); lR = lerp(lR, o > 0 ? .5 : -.95, e); kL = lerp(kL, .75, e); kR = lerp(kR, .7, e); }
    if (st === 'run' && s > 2.2 && p.wx !== undefined) { // turning: lean in, drop the hips and plant the outside leg; braking: sit back on the heels
      const w = hyp(p.wx, p.wz), c = (p.vx * p.wz - p.vz * p.wx) / s, back = w < .5 ? 1 : clamp((.35 - (p.vx * p.wx + p.vz * p.wz) / (s * w)) * 1.4, 0, 1); rz = clamp(c * .055, -.36, .36); const t = Math.min(1, Math.abs(rz) / .3); hy -= t * .07 + back * .09; wide = t * .22 * Math.sign(rz || 1); zL += .5 * t + .4 * back; zR -= .5 * t + .4 * back;
      if (back > .05) { sp = lerp(sp, -.12, back); lL = lerp(lL, -.75, back); lR = lerp(lR, -.25, back); kL = lerp(kL, .45, back); kR = lerp(kR, .8, back); }
    }
    { // stop and turn: he sits down over a foot planted out in front, arms wide, and springs off it the other way
      const w = p.wx === undefined ? 0 : hyp(p.wx, p.wz), against = w > .5 && s > .5 ? (p.vx * p.wx + p.vz * p.wz) / (s * w) : 1; if (st === 'run' && against < -.7 && s > 2.6 && !(m.plantT > t - .3 && m.plantT <= t)) { m.plantT = t; m.plantA = Math.atan2(p.vz, p.vx); m.plantK = clamp(s / 7, .4, 1); }
      const u = t - (m.plantT ?? -9); if (st === 'run' && u >= 0 && u < .34) {
        const e = m.plantK * Math.sin(Math.min(1, u / .1) * Math.PI / 2) * clamp((.34 - u) / .14, 0, 1), rel = m.plantA - p.h, F = Math.cos(rel), S = Math.sin(rel), R = p.id % 2 === 0, reach = -.72 * F, trail = .12 * F;   // F: the old way is in front of him; S: it is off to one side
        lL = lerp(lL, R ? trail : reach, e); lR = lerp(lR, R ? reach : trail, e); kL = lerp(kL, R ? 1.05 : .22, e); kR = lerp(kR, R ? .22 : 1.05, e); hy -= .12 * e; sp = lerp(sp, .3 - .28 * F, e); rx = -.2 * F * e; rz = lerp(rz, .26 * S, e); wide = lerp(wide, .3 * Math.sign(S || 1), e * Math.abs(S)); aL = lerp(aL, .35, e); aR = lerp(aR, -.35, e); zL = lerp(zL, 1, e); zR = lerp(zR, -1, e); fL = fR = lerp(fL, -.8, e); }
    }
    if (m.guard > 0 && st === 'run' && s < 2) { const e = Math.min(1, m.guard); aL = lerp(aL, -.42, e); aR = lerp(aR, -.42, e); zL = lerp(zL, -.2, e); zR = lerp(zR, .2, e); fL = fR = lerp(fL, -.5, e); bend = lerp(bend, .55, e); hd = lerp(hd, .1, e); const h = m.hop || 0; if (h) { kL = kR = .25 + h * .9; lL = lR = -.15 - h * .35; } }   // in the wall: hands together in front
    if (p.shield > 0 && st === 'run') { // back into the man, low, elbows out
      const e = Math.min(1, p.shield) * (1 - a * .4), o = p.shieldSide; kL = lerp(kL, kL + .45, e); kR = lerp(kR, kR + .45, e); lL -= .32 * e; lR -= .32 * e; hy -= .06 * e; sp = lerp(sp, .3, e); rz = lerp(rz, o * -.13, e); aL = lerp(aL, .1, e); aR = lerp(aR, .1, e); zL = lerp(zL, o < 0 ? 1.15 : .7, e); zR = lerp(zR, o > 0 ? -1.15 : -.7, e); fL = lerp(fL, -.7, e); fR = lerp(fR, -.7, e); }
    if (st === 'lunge' || (p.jab > 0 && st === 'run')) { // going for the ball: 0 block, 1 long poke, 2 hook round from behind
      const e = st === 'lunge' ? Math.sin(Math.min(1, q * 1.15) * Math.PI * .86) : Math.sin(p.jab / .34 * Math.PI), k = p.jabKind || 0, R = p.jabSide > 0, reach = [-.75, -1.2, -.95][k], bend = [.45, .08, .75][k], back = [.25, .62, .3][k], out = [.2, .05, .5][k];
      if (R) { lR = lerp(lR, reach, e); kR = lerp(kR, bend, e); lL = lerp(lL, back, e); kL = lerp(kL, .75, e); wide = lerp(wide, -out, e); } else { lL = lerp(lL, reach, e); kL = lerp(kL, bend, e); lR = lerp(lR, back, e); kR = lerp(kR, .75, e); wide = lerp(wide, out, e); }
      hy -= [.05, .16, .08][k] * e; sp = lerp(sp, [.3, .12, .4][k], e); tw = lerp(tw, R ? .3 : -.3, e); aL = lerp(aL, R ? -.7 : .6, e); aR = lerp(aR, R ? .6 : -.7, e); zL = lerp(zL, .85, e); zR = lerp(zR, -.85, e);
    }
    if (p.trap > 0 && st === 'run') { const e = Math.sqrt(Math.sin(clamp(p.trap / .26, 0, 1) * Math.PI)); lR = lerp(lR, -.62, e); kR = lerp(kR, .3, e); lL = lerp(lL, -.1, e); kL = lerp(kL, .72, e); hy = lerp(hy, this.foot(-.1, .72)[1], e); sp = lerp(sp, .04, e); hd += .15 * e; rz = lerp(rz, -.06, e); aL = lerp(aL, -.55, e); aR = lerp(aR, .35, e); zL = lerp(zL, .85, e); zR = lerp(zR, -.8, e); fL = fR = lerp(fL, -.5, e); }   // first touch: sits back on one leg, the other foot out to cushion the ball
    if (p.lean > 0 && st === 'run') { // shoulder to shoulder: into each other, the defender's arm across, the runner's arm held out to shield
      const e = p.lean, L = p.side > 0; rz = clamp(rz - p.side * .15 * e, -.4, .4); sp += .06 * e; if (p.press) { if (L) { aL = lerp(aL, -1.05, e); zL = lerp(zL, .75, e); fL = lerp(fL, -.45, e); } else { aR = lerp(aR, -1.05, e); zR = lerp(zR, -.75, e); fR = lerp(fR, -.45, e); } } else if (L) { aL = lerp(aL, .35, e); zL = lerp(zL, .8, e); fL = lerp(fL, -.9, e); } else { aR = lerp(aR, .35, e); zR = lerp(zR, -.8, e); fR = lerp(fR, -.9, e); }
    }
    if (holding && (st === 'run' || st === 'getup')) { aL = aR = -.95; fL = fR = -.75; zL = -.22; zR = .22; }
    // a change of action is blended over a tenth of a second, so nothing snaps
    const J = [rx, rz, hy, tw, sp, -tw * 2, hd - sp * .6, lL, .055 + Math.max(0, wide) + open + ready * .1, lR, -.055 + Math.min(0, wide) - open - ready * .1, kL, kR, aL, zL, aR, zR, fL, fR]; if (m.st !== st) { m.from = m.J && m.J.slice(); m.t0 = t; m.st = st; } const w = m.from ? (t - m.t0) / .1 : 1; if (w >= 1 || w < 0) m.from = null; else for (let i = 0; i < J.length; i++) J[i] = lerp(m.from[i], J[i], w); m.J = J;
    R.set(J[0], Math.PI / 2 - p.h, J[1]); m.hips.position.y = J[2]; m.hips.rotation.y = J[3]; m.spine.rotation.set(J[4], J[5], 0); m.head.rotation.x = J[6]; m.head.rotation.y = ease('look', st === 'run' && p.eye !== undefined ? clamp(Math.atan2(Math.sin(p.h - p.eye), Math.cos(p.h - p.eye)), -1.15, 1.15) : 0, 6) - J[3] - J[5]; const apart = idle * (1 - ready) * .085; m.lL.rotation.set(J[7], 0, J[8] + apart); m.lR.rotation.set(J[9], 0, J[10] - apart); m.kL.rotation.x = J[11]; m.kR.rotation.x = J[12];
    { const up = clamp(1 - (Math.abs(J[0]) + Math.abs(J[1]) - .3) * 3, 0, 1); for (const [n, c, h, k, w] of [[m.nL, m.cL, J[7], J[11], 0], [m.nR, m.cR, J[9], J[12], 1]]) { const [a, d] = this.foot(h, k), on = clamp(1.15 - (J[2] - d) / .16, 0, 1) * up; // near the grass the sole lies flat, in the air the toes hang; the ball is struck with the toes pointed
      n.rotation.x = lerp(st === 'kick' && w ? .5 : .28, a, st === 'kick' && w ? on * .4 : on); c.rotation.set(clamp(-h * .24 + Math.sin(p.phase * 2 + w * Math.PI + 1) * .07 * Math.min(1, s / 6), -.24, .24), 0, (w ? -.05 : .05) * Math.min(1, s / 6)); } } m.aL.rotation.set(J[13], 0, J[14]); m.aR.rotation.set(J[15], 0, J[16]); const br = p.phase * 2, air = Math.min(1, s / 7.5), tl = ease('tail', clamp(-sp * .75 + air * .16, -.5, .5), 9);   // the shirt tail lags behind the body and jumps with every stride
    m.hem.rotation.set(tl + Math.sin(br + .8) * .09 * air, 0, ease('swing', clamp(rz * .8 + tw * .5, -.3, .3), 8) + Math.sin(p.phase + .6) * .07 * air); m.hem.scale.set(1 + .05 * air, 1 + Math.max(0, Math.sin(br)) * -.16 * air, 1 + .1 * air); m.fL.rotation.set(J[17], 0, -bend); m.fR.rotation.set(J[18], 0, bend);
  }
  showCard(c) { const m = this.men[22]; if (!this.ref || !m) return; m.card.material.color.set(c === 'red' ? 0xe0261c : 0xffd93b); this.cardT = 2.6; }
  referee(b, dt, view) {   // trails play, a few metres off the ball; he is only drawn, he never touches it
    const m = this.men[22]; if (!m) return; const r = this.ref ||= { x: -8, z: -9, vx: 0, vz: 0, h: 0, phase: 0, st: 'run', stD: 0, id: 22 }; m.root.visible = view !== 'replay' && view !== 'cheer' && view !== 'sad'; if (!dt) return; this.cardT = Math.max(0, (this.cardT || 0) - dt); const up = this.cardT > 0; m.card.visible = up; r.st = up ? 'card' : 'run'; if (up) { r.vx = r.vz = 0; m.root.position.set(r.x, 0, r.z); this.pose(m, r, false, this.t); return; }
    const dx = b.x - (b.x > 0 ? 11 : -11) * .9 - r.x, dz = clamp(b.z - 9, -26, 20) - r.z, d = Math.hypot(dx, dz), v = d < 2 ? 0 : Math.min(6.6, d * .8), k = 1 - Math.exp(-4 * dt); r.vx = lerp(r.vx, dx / (d || 1) * v, k); r.vz = lerp(r.vz, dz / (d || 1) * v, k); r.x += r.vx * dt; r.z += r.vz * dt; if (Math.hypot(b.x - r.x, b.z - r.z) < 4) r.z -= 4 * dt; const s = Math.hypot(r.vx, r.vz); r.phase += s * dt * 1.75; const w = s > 1 ? Math.atan2(r.vz, r.vx) : Math.atan2(b.z - r.z, b.x - r.x); r.h += clamp(angDiff(w, r.h), -7 * dt, 7 * dt); m.root.position.set(r.x, 0, r.z); this.pose(m, r, false, this.t);
  }
  resize() { const w = innerWidth, h = innerHeight, k = this.retro ? Math.min(1, 720 / h) : Math.min(devicePixelRatio || 1, 2); this.r.setPixelRatio(1); this.r.setSize(Math.round(w * k), Math.round(h * k), false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  snapCam(x, z) { this.cx = x; this.cz = z; }
  // f = { players, ball, ctrl, set, k (blend between the last two sim steps), view }
  draw(f, dt) {
    this.t += dt; const k = f.k ?? 1, b = f.ball, bx = lerp(b.ox, b.x, k), by = lerp(b.oy, b.y, k), bz = lerp(b.oz, b.z, k);
    f.players.forEach((p, i) => { const m = this.men[i]; m.root.visible = !p.off; if (p.off) return; m.root.position.set(lerp(p.ox, p.x, k), lerp(p.oy, p.y, k), lerp(p.oz, p.z, k)); m.taker = f.taker === p; m.guard = p.wall ? 1 : Math.max(0, (m.guard || 0) - dt * 1.6);
      m.hop = p.wall ? Math.min(1, p.y / .25) : 0;   // the wall's jump comes from the match itself
      p.eye = f.holder === i ? p.h : Math.hypot(b.x - p.x, b.z - p.z) > .8 ? Math.atan2(b.z - p.z, b.x - p.x) : undefined; this.pose(m, f.sad === p ? { ...p, vx: 0, vz: 0, st: 'sad' } : p, f.holder === i, this.t); const sh = this.night ? 1 : p.z > 24 || p.x > 37 ? .66 : 1; m.sh = lerp(m.sh ?? sh, sh, .15); m.mesh.material.color.setScalar(m.sh); });
    this.referee(b, dt, f.view); this.ball.position.set(bx, Math.max(by, .11) + .035, bz); const v = hyp(b.vx, b.vz); if (v > .2) this.ball.rotateOnWorldAxis(new THREE.Vector3(b.vz / v, 0, -b.vx / v), v * dt / .145); this.blob.position.set(bx + (this.night ? 0 : .07 + by * .1), .025, bz + (this.night ? 0 : .03)); this.blob.scale.setScalar(1 + by * .12); this.blob.material.opacity = .62 / (1 + Math.max(0, by - .11) * .25);
    const c = f.ctrl; const markOn = !!c && (!f.view || f.view === 'low'); this.mark.visible = markOn && f.view !== 'low'; if (markOn) { this.mark.position.set(lerp(c.ox, c.x, k), 0, lerp(c.oz, c.z, k)); this.arrow.position.y = 2.65 + c.y + Math.sin(this.t * 6) * .07; this.arrow.rotation.y = this.t * 2; }
    const s = f.set; this.aim.visible = !!s; if (s) { this.aim.position.set(s.x + Math.cos(s.a) * 2.2, .08, s.z + Math.sin(s.a) * 2.2); this.aim.rotation.y = Math.PI / 2 - s.a; }
    this.nearSide.visible = !!f.view && f.view !== 'menu'; 
    for (const q of this.banners) { const a = q.f.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = q.base[i * 3] + .95; a.array[i * 3 + 2] = Math.sin(this.t * 6 - x * 3 + q.o) * .13 * x; } a.needsUpdate = true; q.g.rotation.z = Math.sin(this.t * (1.2 + this.excite * 2.4) + q.o) * (.12 + this.excite * .3); }
    for (const q of this.flash) { q.t -= dt; if (q.t < 0 && Math.random() < dt * (.12 + this.excite * 1.6)) { const p = this.fanSpots[Math.random() * this.fanSpots.length | 0]; q.s.position.set(p[0], p[1] + 1, p[2] + .3); q.t = .09; } q.s.visible = q.t > 0; }
    for (const g of this.flags) g.rotation.y = Math.sin(this.t * 5 + g.position.x) * .35; const beat = 1 + this.excite * 7; for (const q of this.crowdMats) q.m.map = q.tx[Math.sin(this.t * beat + q.o) > (this.excite > .3 ? 0 : .8) ? 1 : 0];
    for (const n of this.nets) { const u = n.userData; if (u.k > .01) { u.k *= Math.exp(-2.2 * dt); const a = n.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const z = -a.array[i * 3], d = z - u.z; a.array[i * 3 + 2] = u.s * .8 * u.k * Math.exp(-d * d * .6) * Math.cos(this.t * 14) ** 2; } a.needsUpdate = true; } }
    if (f.view !== 'cheer') this.starT = 0; const C = this.cam, fov = (f.view ? (f.view === 'low' ? 30 : 24) : 14) * (C.aspect < 1.5 ? 1.2 : 1); if (C.fov !== fov) { C.fov = fov; C.updateProjectionMatrix(); } const e = 1 - Math.exp(-3.2 * dt), tx = clamp(bx + clamp(b.vx * .28, -5, 5), -39, 39), tz = clamp(bz, -30, 30) * (f.wide ? .3 : 1); this.cx = lerp(this.cx, tx, e); this.cz = lerp(this.cz, tz, e);
    if (f.view === 'sad') { const p = f.sad, a = p.h + .75 + this.t * .04 % 1; C.position.set(clamp(p.x + Math.cos(a) * 3.3, -56, 56), 2.6, clamp(p.z + Math.sin(a) * 3.3, -36.5, 39)); C.lookAt(p.x, 1.38, p.z); }
    else if (f.view === 'replay' && f.angle === 'net') { const g = Math.sign(f.gx || 1); C.position.set(g * (HL + 9), 4.6, bz * .25 + 1.5); C.lookAt(lerp(bx, g * 38, .3), .9, bz * .8); }
    else if (f.view === 'replay' && f.angle === 'low') { const g = Math.sign(f.gx || 1); C.position.set(g * (HL - 7), 1.1, -15); C.lookAt(lerp(bx, g * HL, .55), 1.1, bz * .7); }
    else if (f.view === 'replay') { const g = Math.sign(f.gx || 1); C.position.set(g * 34 , 5.5, 27); C.lookAt(lerp(bx, g * 47, .35), 1, bz * .7); }
    else if (f.view === 'low') { const L = f.low, fx = Math.cos(L.a), fz = Math.sin(L.a); C.position.set(L.x - fx * L.back + fz * 1.9, L.up, L.z - fz * L.back - fx * 1.9); C.lookAt(L.x + fx * 14, .6, L.z + fz * 14); }
    else if (f.view === 'cheer') { const p = f.star; if (!this.starT) this.starT = this.t; const w = this.t - this.starT, a = p.h + (w < 1.7 ? Math.PI - .25 + w * .12 : Math.PI * .42 - w * .1); C.position.set(clamp(p.x + Math.cos(a) * 3.7, -56, 56), 2.75 + p.y * .3, clamp(p.z + Math.sin(a) * 3.7, -36.5, 39)); C.lookAt(p.x, 1.4 + p.y * .6, p.z); }
    else if (f.view === 'stand') { const g = Math.sign(bx || 1); C.position.set(g * 22, 11.5, 45); C.lookAt(g * 42, 1, 4); }
    else if (f.view === 'ref' && this.ref) { const q = this.ref, h = q.h + .35; C.position.set(q.x + Math.cos(h) * 5.2, 1.7, q.z + Math.sin(h) * 5.2); C.lookAt(q.x, 1.6, q.z); }
    else if (f.view === 'menu') { const a = this.t * .06; C.position.set(Math.sin(a) * 40, 13, 58); C.lookAt(this.cx * .5, 3, -6); }
    else { const k = this.close ? .8 : 1, z = this.cz * .9 - 3.6 * k;   // aimed a little beyond the ball, so the far boards and crowd come into view as in the clip
      C.position.set(this.cx, 29 * k, z + 70 * k); C.lookAt(this.cx, 0, z); }
    if (c && !f.view) { const v = this.tag ||= new THREE.Vector3(); v.set(lerp(c.ox, c.x, k), 3.0 + c.y, lerp(c.oz, c.z, k)).project(C); this.tagX = (v.x + 1) / 2; this.tagY = (1 - v.y) / 2; } this.sun.target.position.set(this.cx, 0, this.cz * .5); this.sun.position.set(this.cx - 46, 62, this.cz * .5 - 38); if (this.night) this.stars(); this.r.render(this.scene, C);
  }
}
