// The player's own pictures for a club: a crest and a shirt logo, picked from files on this device. They are kept in this browser only: never uploaded, never sent to an online opponent, and no picture ships with the game.
const Own = {
  KEY: 'ghf-own', pics: {}, data: {},
  get(code, kind) { return this.pics[code + '.' + kind]; },
  // draw a picture as large as fits in a box around x, y
  draw(g, pic, x, y, w, h) { const k = Math.min(w / pic.width, h / pic.height); g.drawImage(pic, x - pic.width * k / 2, y - pic.height * k / 2, pic.width * k, pic.height * k); },
  async read(blob) {
    try { return await createImageBitmap(blob); } catch { }   // drawings (svg) need an image element
    const url = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); });
    return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  },
  // shrink to at most 256 dots and trim the empty edge, so every crest fills its place
  tidy(pic) {
    const W = pic.width || 256, H = pic.height || 256, k = Math.min(1, 256 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); const g = c.getContext('2d'); g.drawImage(pic, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, x1 = -1, y0 = c.height, y1 = -1; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) throw new Error('empty'); const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return o;
  },
  keep() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); return true; } catch { return false; } },
  async set(code, kind, file) { const id = code + '.' + kind, pic = this.tidy(await this.read(file)); this.pics[id] = pic; this.data[id] = pic.toDataURL('image/png'); return this.keep(); },
  drop(code, kind) { delete this.pics[code + '.' + kind]; delete this.data[code + '.' + kind]; this.keep(); },
  async load() {
    let d = {}; try { d = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { }
    for (const id in d) try { const b = atob(d[id].split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); this.pics[id] = this.tidy(await this.read(new Blob([a], { type: 'image/png' }))); this.data[id] = d[id]; } catch { }
    return Object.keys(this.pics).length;
  }
};
