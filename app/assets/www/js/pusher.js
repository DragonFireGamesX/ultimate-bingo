// Ultimate Bingo – Coin Pusher bonus game (2nd version: a real pile).
// PusherModel is pure logic (no drawing) so it can be simulated in node (tools/pusher-sim.js).
//
// Table coordinates: x 0..100 left to right, y 0 (back wall) .. 100 (front edge), z = height above the table
// in coin thicknesses. A shelf (the pusher) slides forward and back at the rear. Its top is SHELF_H high and
// coins can sit on it; its front face shoves the coins on the table. Coins pile up: a coin rests on the table,
// on the shelf, or on whichever coins are under it, and slides off a coin it only half covers, so the pile has
// natural slopes and coins topple off stacks. Coins pushed over the front edge are won, the side gutters lose.
(function (root) {
  'use strict';

  // Things that can be on the table. v = value in pusher coins (x10 game coins), r = radius, h = thickness.
  const KINDS = {
    gold:   { v: 1,  r: 4.8, h: 1,   w: 74 },   // w = how common it is when the table is filled
    silver: { v: 2,  r: 5.3, h: 1,   w: 16 },
    chip:   { v: 3,  r: 4.8, h: 1.2, w: 6 },
    ruby:   { v: 5,  r: 4.6, h: 2.6, w: 3 },
    gift:   { v: 10, r: 6.0, h: 5,   w: 1 },
  };
  const CFG = {
    pushMin: 6, pushMax: 26, period: 2.8,   // where the shelf's front face travels between, seconds per cycle
    shelfH: 3,           // height of the shelf top (coin thicknesses)
    gutter: 12,          // width of each side gutter at the front edge (coins that fall there are lost)
    fill: 270,           // things on the table and shelf at the start
    towers: 3,           // little stacks of gold coins placed on top of the pile
    gravity: 70, slide: 9, carry: 0.85, iters: 4,
  };

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function PusherModel(opts) {
    opts = opts || {};
    this.rnd = opts.rnd || Math.random;
    this.cfg = Object.assign({}, CFG, opts.cfg || {});
    this.t = 0;
    this.coins = [];
    this.falling = [];
    this.won = 0; this.wonCount = 0; this.lost = 0; this.dropped = 0;
    this.events = [];
    this._id = 1;
    this._prefill();
  }
  const P = PusherModel.prototype;

  P.front = function (t) {
    const c = this.cfg, ph = (t === undefined ? this.t : t) / c.period * Math.PI * 2;
    return c.pushMin + (c.pushMax - c.pushMin) * (0.5 - 0.5 * Math.cos(ph));
  };
  P.value = function (o) { return o.v; };
  P._make = function (kind, x, y, z) {
    const k = KINDS[kind];
    return { id: this._id++, kind, v: k.v, r: k.r, h: k.h, x, y, z, vz: 0, rest: false, rot: this.rnd() * Math.PI * 2, tilt: 0, tx: 0, ty: 0 };
  };
  P._randomKind = function () {
    let tot = 0; for (const k in KINDS) tot += KINDS[k].w;
    let x = this.rnd() * tot;
    for (const k in KINDS) { x -= KINDS[k].w; if (x <= 0) return k; }
    return 'gold';
  };

  // Rain coins onto the table and let them settle into a pile, then put a few towers on top.
  P._prefill = function () {
    const c = this.cfg;
    for (let k = 0; k < c.fill; k++) {
      // denser towards the middle and the back, like a machine that has been played
      const x = 6 + (this.rnd() + this.rnd() + this.rnd()) / 3 * 88;
      const y = c.pushMax - 14 + Math.pow(this.rnd(), 0.8) * (100 - c.pushMax + 8);
      const o = this._make(this._randomKind(), x, Math.min(97, y), 2 + this.rnd() * 14);
      this.coins.push(o);
      if (k % 25 === 24) this._settle(25);
    }
    this._settle(150);
    // a few coins sitting on the shelf, ready to be scraped off its front edge
    for (let k = 0; k < 14; k++) this.coins.push(this._make(this.rnd() < 0.8 ? 'gold' : 'silver', 6 + this.rnd() * 88, 5 + this.rnd() * (c.pushMin - 1), c.shelfH + 1 + this.rnd() * 6));
    for (let k = 0; k < c.towers; k++) {
      const x = 22 + this.rnd() * 56, y = 52 + this.rnd() * 30, n = 4 + Math.floor(this.rnd() * 4);
      for (let j = 0; j < n; j++) this.coins.push(this._make('gold', x + (this.rnd() - 0.5) * 0.6, y + (this.rnd() - 0.5) * 0.6, 8 + j * 1.05));
    }
    this._settle(480); // about 8 seconds of pushing, so the pile is stable before the player starts
    // anything that fell while settling doesn't count
    this.won = 0; this.wonCount = 0; this.lost = 0; this.falling = []; this.events = [];
  };
  P._settle = function (n) { for (let k = 0; k < n; k++) this.step(1 / 60, true); };

  /** Drop a coin at table x (0..100). It falls from above onto the shelf or just in front of it. */
  P.drop = function (x) {
    const r = KINDS.gold.r;
    x = Math.max(r, Math.min(100 - r, x + (this.rnd() - 0.5) * 2.5));
    const o = this._make('gold', x, this.front() - 3 + this.rnd() * 9, 16);
    o.fresh = 1;
    this.coins.push(o);
    this.dropped++;
    this.events.push({ t: 'drop', coin: o });
    return o;
  };

  // spatial grid so each coin only checks its neighbours
  P._grid = function () {
    const G = new Map(), S = 11;
    for (const o of this.coins) {
      const k = Math.floor(o.x / S) * 1000 + Math.floor((o.y + 20) / S);
      let a = G.get(k); if (!a) G.set(k, a = []); a.push(o);
    }
    this._G = G; this._S = S;
  };
  P._near = function (o, fn) {
    const S = this._S, gx = Math.floor(o.x / S), gy = Math.floor((o.y + 20) / S);
    for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) {
      const a = this._G.get(i * 1000 + j); if (!a) continue;
      for (const b of a) if (b !== o) fn(b);
    }
  };

  P.step = function (dt, quiet) {
    const c = this.cfg, cs = this.coins;
    const f0 = this.front(); this.t += dt; const f = this.front(), df = f - f0;
    for (const o of cs) { o.px = o.x; o.py = o.y; if (o.fresh) o.fresh = Math.max(0, o.fresh - dt); }

    // 1. the shelf: coins on top ride with it (the back wall stops them); its face shoves coins on the table
    for (const o of cs) {
      if (o.z >= c.shelfH - 0.3 && o.y < f) {
        if (o.rest && o.sup === 'shelf') o.y += df * 0.95;
        if (o.y < o.r) o.y = o.r;
      } else if (o.z < c.shelfH - 0.3 && o.y < f + o.r) {
        if (df > 0 || o.y < f + o.r - 0.05) o.y = f + o.r;
      }
    }

    // 2. coins at the same height push each other apart (only when they really overlap)
    for (let it = 0; it < c.iters; it++) {
      this._grid();
      for (const a of cs) {
        this._near(a, b => {
          if (b.id < a.id) return;
          const dz = a.z - b.z;
          if (Math.abs(dz) >= Math.min(a.h, b.h) * 0.6) return;
          const dx = b.x - a.x, dy = b.y - a.y, dd = dx * dx + dy * dy, R = a.r + b.r;
          if (dd >= R * R || dd === 0) return;
          const d = Math.sqrt(dd), push = R - d, nx = dx / d, ny = dy / d;
          const aJam = a.z < c.shelfH - 0.3 && a.y <= f + a.r + 0.05, bJam = b.z < c.shelfH - 0.3 && b.y <= f + b.r + 0.05;
          let wa = ny > 0 ? 0.25 : 0.75;      // the one in front gives way more (it's being shoved)
          // heavier things (gifts) move less
          const ma = a.h, mb = b.h; { const ka = wa / ma, kb = (1 - wa) / mb; wa = ka / (ka + kb); }
          if (aJam && !bJam) wa = 0; else if (bJam && !aJam) wa = 1;
          const wb = 1 - wa;
          a.x -= nx * push * wa; a.y -= ny * push * wa;
          b.x += nx * push * wb; b.y += ny * push * wb;
        });
      }
      for (const o of cs) { if (o.x < o.r) o.x = o.r; else if (o.x > 100 - o.r) o.x = 100 - o.r; }
    }

    // 3. support, carrying and sliding, from the bottom of the pile up
    this._grid();
    cs.sort((p, q) => p.z - q.z);
    for (const a of cs) {
      // what's under this coin: the table (or the shelf top), or the highest coin it overlaps
      let ground = a.y > 100 ? -40 : (a.y < f && a.z >= c.shelfH - 0.5 ? c.shelfH : 0), sup = ground === c.shelfH ? 'shelf' : null;
      let sx = 0, sy = 0, cnt = 0, carryX = 0, carryY = 0;
      this._near(a, b => {
        const dz = a.z - b.z;
        if (dz < Math.min(a.h, b.h) * 0.6) return;                 // not under a
        const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), R = (a.r + b.r) * 0.92;
        if (d >= R) return;
        const top = b.z + b.h;
        if (top > ground + 0.15) { ground = top; sup = b; sx = sy = 0; cnt = 0; carryX = carryY = 0; }
        if (top >= ground - 0.15) {
          // how far off-centre a is on b: past b's rim it slides off outwards
          const off = d / b.r;
          if (off > 0.62 && d > 0) { const k = (off - 0.62); sx += dx / d * k; sy += dy / d * k; }
          carryX += b.x - b.px; carryY += b.y - b.py; cnt++;
        }
      });
      a.sup = sup;
      // ride along with what it sits on (friction)
      if (a.rest && cnt) { a.x += carryX / cnt * c.carry; a.y += carryY / cnt * c.carry; }
      // gravity
      if (a.z > ground + 0.01) { a.vz -= c.gravity * dt; a.z += a.vz * dt; a.rest = false; }
      if (a.z <= ground) { if (!a.rest && a.vz < -14 && !quiet) this.events.push({ t: 'land', coin: a }); a.z = ground; a.vz = 0; a.rest = true; }
      else if (a.z > ground + 0.05) a.rest = false;
      // slide off coins it only half covers (supports on opposite sides cancel out, so bridges hold)
      if (a.rest && cnt) {
        const s = Math.hypot(sx, sy);
        a.tilt = Math.min(0.5, s * 0.6); a.tx = sx; a.ty = sy;
        if (s > 0.12) { /* static friction: a nearly balanced coin stays put */ a.x += sx / s * Math.min(s, 0.6) * c.slide * dt; a.y += sy / s * Math.min(s, 0.6) * c.slide * dt; }
      } else a.tilt *= 0.9;
    }

    // 4. over the front edge (or through the floor while settling)
    for (let i = cs.length - 1; i >= 0; i--) {
      const o = cs[i];
      if (o.y > 100 && o.z < -2) {
        cs.splice(i, 1);
        if (quiet) continue;
        const won = o.x > c.gutter && o.x < 100 - c.gutter;
        if (won) { this.won += o.v; this.wonCount++; } else this.lost++;
        this.falling.push({ c: o, won, age: 0 });
        this.events.push({ t: won ? 'win' : 'lost', coin: o });
      }
    }
    this.falling.forEach(fl => fl.age += dt);
    this.falling = this.falling.filter(fl => fl.age < 0.9);
  };

  P.takeEvents = function () { const e = this.events; this.events = []; return e; };

  // =========================== drawing ===========================
  // Perspective view: the back of the table is narrower and higher up the screen; z lifts things up.
  function PusherView(canvas, model) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.m = model;
    this.sparks = [];
    this.resize();
  }
  const V = PusherView.prototype;
  V.resize = function () {
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = this.cv.clientWidth || 360, h = this.cv.clientHeight || 480;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
    this.top = h * 0.30; this.bot = h * 0.90;
    this.backW = w * 0.70; this.frontW = w * 1.04;
    this.bg = null;
  };
  V.P = function (x, y, z) {
    const k = Math.max(-0.3, Math.min(1.15, y / 100));
    const ww = this.backW + (this.frontW - this.backW) * k, s = ww / 100;
    return { x: this.w / 2 + (x - 50) * s, y: this.top + (this.bot - this.top) * k - (z || 0) * s * 0.95, s };
  };
  V.tableX = function (sx) { const s = this.P(0, 40).s; return 50 + (sx - this.w / 2) / s; };

  // the cabinet and back wall don't change, so they're drawn once into an offscreen canvas
  V._background = function () {
    const dpr = this.cv.width / this.w;
    const bg = document.createElement('canvas'); bg.width = this.cv.width; bg.height = this.cv.height;
    const ctx = bg.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = this.w, h = this.h;
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b1460'); g.addColorStop(1, '#050a2e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // mirrored tile back wall
    const bl = this.P(0, -8, 0), br = this.P(100, -8, 0), wallTop = h * 0.04;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(bl.x - 30, wallTop); ctx.lineTo(br.x + 30, wallTop); ctx.lineTo(br.x, bl.y); ctx.lineTo(bl.x, bl.y); ctx.closePath(); ctx.clip();
    const wg = ctx.createLinearGradient(0, wallTop, 0, bl.y); wg.addColorStop(0, '#1d4fd8'); wg.addColorStop(1, '#0a2a9a');
    ctx.fillStyle = wg; ctx.fillRect(0, wallTop, w, bl.y - wallTop);
    const ts = 13;
    for (let yy = wallTop; yy < bl.y; yy += ts) for (let xx = bl.x - 40; xx < br.x + 40; xx += ts) {
      const lum = 0.15 + 0.35 * Math.abs(Math.sin(xx * 0.05 + yy * 0.08));
      ctx.fillStyle = `rgba(140,200,255,${lum})`; ctx.fillRect(xx + 1, yy + 1, ts - 2, ts - 2);
    }
    ctx.restore();
    // side walls
    const fl = this.P(0, 100, 0), fr = this.P(100, 100, 0);
    [[bl, fl, -1], [br, fr, 1]].forEach(([b, f2, sgn]) => {
      ctx.fillStyle = '#0c2a8f';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + sgn * 30, wallTop); ctx.lineTo(f2.x + sgn * 40, f2.y - h * 0.25); ctx.lineTo(f2.x, f2.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5ad1ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(f2.x, f2.y); ctx.stroke();
    });
    // table
    const a = this.P(0, -8), b = this.P(100, -8);
    const tg = ctx.createLinearGradient(0, a.y, 0, fl.y); tg.addColorStop(0, '#1b2f8a'); tg.addColorStop(1, '#3552c9');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(fr.x, fr.y); ctx.lineTo(fl.x, fl.y); ctx.closePath(); ctx.fill();
    // gutters
    const c = this.m.cfg;
    [[0, c.gutter], [100 - c.gutter, 100]].forEach(([x0, x1]) => {
      const p0 = this.P(x0, 86), p1 = this.P(x1, 86), p2 = this.P(x1, 100), p3 = this.P(x0, 100);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.closePath(); ctx.fill();
    });
    // front lip
    ctx.fillStyle = '#0a1a5c'; ctx.fillRect(fl.x, fl.y, fr.x - fl.x, h - fl.y);
    this.bg = bg;
  };

  // ---- the things on the table ----
  function shade(hex, k) { // k < 0 darker, > 0 lighter
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = k < 0 ? 0 : 255, p = Math.abs(k);
    r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
    return `rgb(${r},${g},${b})`;
  }
  const COIN_COL = { gold: ['#ffd23c', '#b37400', '★'], silver: ['#e8eef7', '#7d8aa0', '2'] };

  V.item = function (o, x, y, z, alpha) {
    const ctx = this.ctx, p = this.P(x, y, z), R = o.r * p.s, ry = R * (0.52 - (o.tilt || 0) * 0.25);
    const th = o.h * p.s * 0.95;
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    const tilt = (o.tilt || 0) * (o.tx >= 0 ? 1 : -1) * 0.4;
    if (o.kind === 'gold' || o.kind === 'silver') {
      const [face, rim, mark] = COIN_COL[o.kind];
      // rim (thickness)
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, R, ry, tilt, 0, Math.PI); ctx.lineTo(p.x - R * Math.cos(tilt), p.y - th); ctx.ellipse(p.x, p.y - th, R, ry, tilt, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 0.6;
      for (let k = -4; k <= 4; k++) { const xx = p.x + R * k / 5; ctx.beginPath(); ctx.moveTo(xx, p.y - th + ry * Math.sqrt(1 - (k / 5) ** 2)); ctx.lineTo(xx, p.y + ry * Math.sqrt(1 - (k / 5) ** 2)); ctx.stroke(); }
      // face
      const fy = p.y - th;
      const g = ctx.createRadialGradient(p.x - R * 0.4, fy - ry * 0.5, R * 0.05, p.x, fy, R * 1.05);
      g.addColorStop(0, shade(face.startsWith('#') ? face : '#ffd23c', 0.75)); g.addColorStop(0.45, face); g.addColorStop(1, shade(rim, 0.1));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(p.x, fy, R, ry, tilt, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = shade(rim, -0.1); ctx.lineWidth = Math.max(0.8, R * 0.09);
      ctx.beginPath(); ctx.ellipse(p.x, fy, R * 0.74, ry * 0.74, tilt, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(p.x, fy); ctx.rotate(tilt); ctx.scale(1, ry / R);
      ctx.fillStyle = shade(rim, -0.05); ctx.font = `800 ${Math.max(6, R * 1.0)}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(mark, 0, R * 0.06); ctx.restore();
      // shine
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(p.x - R * 0.35, fy - ry * 0.35, R * 0.28, ry * 0.18, -0.5, 0, Math.PI * 2); ctx.fill();
    } else if (o.kind === 'chip') {
      ctx.fillStyle = '#8a0f2a';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, R, ry, 0, 0, Math.PI); ctx.lineTo(p.x - R, p.y - th); ctx.ellipse(p.x, p.y - th, R, ry, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      const fy = p.y - th;
      ctx.fillStyle = '#e0234e'; ctx.beginPath(); ctx.ellipse(p.x, fy, R, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.2, R * 0.22);
      for (let k = 0; k < 6; k++) { const a0 = o.rot + k * Math.PI / 3; ctx.beginPath(); ctx.ellipse(p.x, fy, R * 0.88, ry * 0.88, 0, a0, a0 + 0.35); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(p.x, fy, R * 0.55, ry * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(p.x, fy); ctx.scale(1, ry / R); ctx.fillStyle = '#e0234e'; ctx.font = `800 ${Math.max(6, R * 0.8)}px Fredoka, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('3', 0, R * 0.05); ctx.restore();
    } else if (o.kind === 'ruby') {
      // a cut gem: crown polygon on top, darker pavilion below
      const W = R * 1.1, Hh = R * 0.75, cy = p.y - Hh * 0.9;
      ctx.fillStyle = '#9b0a2e';
      ctx.beginPath(); ctx.moveTo(p.x - W, cy); ctx.lineTo(p.x + W, cy); ctx.lineTo(p.x, cy + Hh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff3b6b';
      ctx.beginPath(); ctx.moveTo(p.x - W, cy); ctx.lineTo(p.x - W * 0.55, cy - Hh * 0.6); ctx.lineTo(p.x + W * 0.55, cy - Hh * 0.6); ctx.lineTo(p.x + W, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8fab';
      ctx.beginPath(); ctx.moveTo(p.x - W * 0.55, cy - Hh * 0.6); ctx.lineTo(p.x - W * 0.2, cy); ctx.lineTo(p.x + W * 0.2, cy); ctx.lineTo(p.x + W * 0.55, cy - Hh * 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(p.x - W * 0.45, cy - Hh * 0.5); ctx.lineTo(p.x - W * 0.25, cy - Hh * 0.5); ctx.lineTo(p.x - W * 0.5, cy - Hh * 0.1); ctx.closePath(); ctx.fill();
    } else if (o.kind === 'gift') {
      const W = R * 0.8, D = ry * 0.8, top = p.y - th;
      // sides
      ctx.fillStyle = '#1e7d3a'; ctx.beginPath(); ctx.moveTo(p.x - W, top); ctx.lineTo(p.x - W, p.y); ctx.lineTo(p.x, p.y + D); ctx.lineTo(p.x, top + D); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2aa14d'; ctx.beginPath(); ctx.moveTo(p.x + W, top); ctx.lineTo(p.x + W, p.y); ctx.lineTo(p.x, p.y + D); ctx.lineTo(p.x, top + D); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#43c766'; ctx.beginPath(); ctx.moveTo(p.x, top - D); ctx.lineTo(p.x + W, top); ctx.lineTo(p.x, top + D); ctx.lineTo(p.x - W, top); ctx.closePath(); ctx.fill();
      // ribbon
      ctx.strokeStyle = '#e0234e'; ctx.lineWidth = Math.max(1.5, R * 0.18);
      ctx.beginPath(); ctx.moveTo(p.x - W / 2, top - D / 2); ctx.lineTo(p.x + W / 2, top + D / 2); ctx.lineTo(p.x + W / 2, p.y + D / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x + W / 2, top - D / 2); ctx.lineTo(p.x - W / 2, top + D / 2); ctx.lineTo(p.x - W / 2, p.y + D / 2); ctx.stroke();
      ctx.fillStyle = '#ff3b6b'; ctx.beginPath(); ctx.ellipse(p.x - R * 0.25, top - R * 0.15, R * 0.3, R * 0.18, -0.5, 0, Math.PI * 2); ctx.ellipse(p.x + R * 0.25, top - R * 0.15, R * 0.3, R * 0.18, 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  V.draw = function (aimX) {
    const ctx = this.ctx, m = this.m, w = this.w, h = this.h, c = m.cfg;
    if (!this.bg) this._background();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.bg, 0, 0);
    const dpr = this.cv.width / w; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // marquee lights along the top
    for (let k = 0; k < 16; k++) {
      const on = (Math.floor(m.t * 5) + k) % 3 === 0;
      ctx.fillStyle = on ? '#ffe066' : '#6b4a00';
      ctx.beginPath(); ctx.arc(w * (k + 0.5) / 16, h * 0.022, 3, 0, Math.PI * 2); ctx.fill();
    }
    // win edge glow
    const wl = this.P(c.gutter, 100), wr = this.P(100 - c.gutter, 100);
    const glow = 0.55 + 0.45 * Math.sin(m.t * 5);
    ctx.strokeStyle = `rgba(255,213,74,${0.5 + 0.5 * glow})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wl.x, wl.y); ctx.lineTo(wr.x, wr.y); ctx.stroke();

    // the shelf: top surface and front face
    const f = m.front(), H = c.shelfH;
    const t0 = this.P(0, -8, H), t1 = this.P(100, -8, H), t2 = this.P(100, f, H), t3 = this.P(0, f, H), b2 = this.P(100, f, 0), b3 = this.P(0, f, 0);
    const sg = ctx.createLinearGradient(0, t0.y, 0, t2.y); sg.addColorStop(0, '#3b4a7a'); sg.addColorStop(0.6, '#7d8cc0'); sg.addColorStop(1, '#b9c4e8');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.lineTo(t2.x, t2.y); ctx.lineTo(t3.x, t3.y); ctx.closePath(); ctx.fill();
    // brushed-metal grooves that move with the shelf
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    for (let yy = f - 3; yy > -8; yy -= 4) { const l = this.P(0, yy, H), r = this.P(100, yy, H); ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke(); }
    ctx.fillStyle = '#ff2d87'; ctx.beginPath(); ctx.moveTo(t3.x, t3.y); ctx.lineTo(t2.x, t2.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(b3.x, b3.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(t3.x, t3.y, t2.x - t3.x, 2);

    // everything on the table, back to front and bottom to top
    const items = m.coins.slice().sort((p, q) => (p.y + p.z * 1.6) - (q.y + q.z * 1.6));
    for (const o of items) this.item(o, o.x, o.y, o.z + (o.fresh ? 0 : 0));
    // coins going over the edge
    m.falling.forEach(fl => {
      const o = fl.c, k = fl.age / 0.9;
      this.item(o, o.x, 100 + k * 6, o.z - k * k * 30, 1 - k);
      if (fl.won && k < 0.8) {
        const p = this.P(o.x, 100);
        ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#7a3d00'; ctx.lineWidth = 3;
        ctx.font = '800 17px Fredoka, sans-serif'; ctx.textAlign = 'center';
        const txt = '+' + o.v * (c.unit || 10); ctx.strokeText(txt, p.x, p.y - 24 - k * 40); ctx.fillText(txt, p.x, p.y - 24 - k * 40); ctx.globalAlpha = 1;
      }
    });
    // sparkles on the pile
    if (Math.random() < 0.25 && m.coins.length) { const o = m.coins[Math.floor(Math.random() * m.coins.length)]; this.sparks.push({ o, age: 0 }); }
    this.sparks = this.sparks.filter(s => (s.age += 1 / 60) < 0.5);
    this.sparks.forEach(s => {
      const p = this.P(s.o.x, s.o.y, s.o.z + s.o.h), a = 1 - s.age / 0.5, L = 6 * a + 2;
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(p.x - L, p.y); ctx.lineTo(p.x + L, p.y); ctx.moveTo(p.x, p.y - L); ctx.lineTo(p.x, p.y + L); ctx.stroke();
    });
    // label and aim marker
    const ty = this.bot + 10;
    ctx.fillStyle = '#ffc531'; ctx.font = '700 14px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('▼ everything that falls here is yours ▼', w / 2, Math.min(h - 4, ty + 16));
    if (aimX !== null && aimX !== undefined) {
      const p = this.P(aimX, f - 3, 16);
      ctx.fillStyle = 'rgba(255,224,102,.9)';
      ctx.beginPath(); ctx.moveTo(p.x, p.y + 10); ctx.lineTo(p.x - 9, p.y - 6); ctx.lineTo(p.x + 9, p.y - 6); ctx.closePath(); ctx.fill();
    }
  };

  const api = { PusherModel, PusherView, CFG, KINDS, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UBPusher = api;
})(typeof window !== 'undefined' ? window : globalThis);
