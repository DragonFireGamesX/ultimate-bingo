// Ultimate Bingo – Coin Pusher bonus game.
// PusherModel is pure logic (no drawing) so it can be simulated in node (tools/pusher-sim.js).
// Table coordinates: x 0..100 left to right, y 0 (back) .. 100 (front edge). The pusher shelf slides
// forward and back at the rear; dropped coins land just in front of it and get shoved forward.
// Coins pushed over the front edge are won; coins pushed into the side gutters are lost.
(function (root) {
  'use strict';

  const CFG = {
    coinR: 4.6,          // coin radius
    pushMin: 6, pushMax: 24, period: 2.6,   // pusher front travels between these y values, seconds per cycle
    gutter: 14,          // width of each side gutter at the front edge (coins that fall here are lost)
    frontRow: 97,        // y of the front row of coins at the start (100 = the edge)
    fill: 0.97,          // share of the packed starting layout that has a coin
    goldenEvery: 20,     // about 1 in N table coins is a golden coin
    goldenValue: 5,      // a golden coin pays this many coins' worth
    iters: 10,            // collision relaxation passes per step
    stacks: 3,           // coin stacks placed on the table at the start
    stackMin: 3, stackMax: 5,   // coins in each stack (a stack pays for every coin in it)
    stackYMin: 62, stackYMax: 86, // where stacks start (away from the edge so they take some pushing)
  };

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function PusherModel(opts) {
    opts = opts || {};
    this.rnd = opts.rnd || Math.random;
    this.cfg = Object.assign({}, CFG, opts.cfg || {});
    this.t = 0;
    this.coins = [];
    this.falling = [];      // coins going over an edge (for the animation): {c, won, age}
    this.won = 0;           // value won (in pusher coins)
    this.wonCount = 0; this.lost = 0; this.dropped = 0;
    this.events = [];
    this._prefill();
  }

  PusherModel.prototype.front = function (t) {
    const c = this.cfg, ph = (t === undefined ? this.t : t) / c.period * Math.PI * 2;
    return c.pushMin + (c.pushMax - c.pushMin) * (0.5 - 0.5 * Math.cos(ph));
  };

  // Fill the table with a packed layer of coins from the front edge back to where the pusher reaches,
  // so it is "loaded" and every new coin pushed in shoves the pile forward.
  PusherModel.prototype._prefill = function () {
    const c = this.cfg, r = c.coinR, dx = 2 * r * 1.01, dy = dx * 0.866;
    let row = 0;
    for (let y = c.frontRow; y >= c.pushMax + r + 0.5; y -= dy, row++) {
      for (let x = r + (row % 2 ? dx / 2 : 0); x <= 100 - r; x += dx) {
        if (this.rnd() > c.fill) continue;
        this.coins.push({ x: x + (this.rnd() - 0.5) * 0.4, y: y + (this.rnd() - 0.5) * 0.4,
          v: this.rnd() < 1 / c.goldenEvery ? c.goldenValue : 1, h: 1, id: Math.floor(this.rnd() * 1e9) });
      }
    }
    // turn a few plain coins in the middle of the table into stacks
    const spots = this.coins.filter(o => o.v === 1 && o.y >= c.stackYMin && o.y <= c.stackYMax && o.x > c.gutter + r && o.x < 100 - c.gutter - r);
    for (let k = 0; k < c.stacks && spots.length; k++) {
      const o = spots.splice(Math.floor(this.rnd() * spots.length), 1)[0];
      o.h = c.stackMin + Math.floor(this.rnd() * (c.stackMax - c.stackMin + 1));
      // keep stacks apart so they don't all move as one
      for (let i = spots.length - 1; i >= 0; i--) if (Math.hypot(spots[i].x - o.x, spots[i].y - o.y) < 6 * r) spots.splice(i, 1);
    }
  };
  /** Value of a coin or stack, in pusher coins. */
  PusherModel.prototype.value = function (o) { return o.v * (o.h || 1); };

  /** Drop a coin at table x (0..100). It lands just in front of the pusher. */
  PusherModel.prototype.drop = function (x) {
    const c = this.cfg, r = c.coinR;
    x = Math.max(r, Math.min(100 - r, x));
    const y = this.front() + r + 1 + this.rnd() * 6;
    const coin = { x: x + (this.rnd() - 0.5) * 3, y, v: 1, h: 1, id: Math.floor(this.rnd() * 1e9), fresh: 0.35 };
    this.coins.push(coin);
    this.dropped++;
    this.events.push({ t: 'drop', coin });
    return coin;
  };

  PusherModel.prototype.step = function (dt) {
    const c = this.cfg, r = c.coinR, d2 = (2 * r) ** 2;
    const prevFront = this.front();
    this.t += dt;
    const f = this.front(), pushing = f > prevFront;
    const cs = this.coins;
    cs.forEach(o => { if (o.fresh) o.fresh = Math.max(0, o.fresh - dt); });
    for (let it = 0; it < c.iters; it++) {
      // the pusher only shoves while it moves forward; on the way back coins stay put
      for (const o of cs) {
        if (o.y < f + r) { if (pushing || o.y < f + r - 0.01) o.y = f + r; }
        if (o.x < r) o.x = r; else if (o.x > 100 - r) o.x = 100 - r;
      }
      // coins push each other apart; the one nearer the back is treated as heavier (it's being pushed)
      for (let i = 0; i < cs.length; i++) {
        const a = cs[i];
        for (let j = i + 1; j < cs.length; j++) {
          const b = cs[j];
          const dx = b.x - a.x, dy = b.y - a.y, dd = dx * dx + dy * dy;
          if (dd >= d2 || dd === 0) continue;
          const dist = Math.sqrt(dd), push = (2 * r - dist), nx = dx / dist, ny = dy / dist;
          // share the overlap; a coin pressed against the pusher can't move back
          const aStuck = a.y <= f + r + 0.01, bStuck = b.y <= f + r + 0.01;
          // the coin further back is being shoved, so the one in front gives way most
          let wa = ny > 0 ? 0.2 : 0.8, wb = 1 - wa;
          // a stack is heavier, so it moves less than a single coin it bumps into
          const ma = a.h || 1, mb = b.h || 1;
          if (ma !== mb) { const ka = wa / ma, kb = wb / mb; wa = ka / (ka + kb); wb = 1 - wa; }
          if (aStuck && !bStuck) { wa = 0; wb = 1; } else if (bStuck && !aStuck) { wa = 1; wb = 0; }
          a.x -= nx * push * wa; a.y -= ny * push * wa;
          b.x += nx * push * wb; b.y += ny * push * wb;
        }
      }
    }
    // coins whose centre crosses the front edge fall off
    for (let i = cs.length - 1; i >= 0; i--) {
      const o = cs[i];
      if (o.y > 100) {
        cs.splice(i, 1);
        const won = o.x > c.gutter && o.x < 100 - c.gutter;
        const n = o.h || 1;
        if (won) { this.won += this.value(o); this.wonCount += n; } else this.lost += n;
        this.falling.push({ c: o, won, age: 0 });
        this.events.push({ t: won ? 'win' : 'lost', coin: o });
      }
    }
    this.falling.forEach(fl => fl.age += dt);
    this.falling = this.falling.filter(fl => fl.age < 0.8);
  };

  PusherModel.prototype.takeEvents = function () { const e = this.events; this.events = []; return e; };

  // ---------------- drawing ----------------
  // Simple perspective: the back of the table is narrower and higher up the screen.
  function PusherView(canvas, model) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.m = model;
    this.resize();
  }
  PusherView.prototype.resize = function () {
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = this.cv.clientWidth || 360, h = this.cv.clientHeight || 480;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
    this.top = h * 0.16; this.bot = h * 0.86;          // screen y of table back and front edge
    this.backW = w * 0.62; this.frontW = w * 0.94;
  };
  // table (x,y) -> screen {x, y, s} where s is the scale at that depth
  PusherView.prototype.P = function (x, y) {
    const k = Math.max(0, Math.min(1.1, y / 100));
    const ww = this.backW + (this.frontW - this.backW) * k;
    return { x: this.w / 2 + (x - 50) / 100 * ww, y: this.top + (this.bot - this.top) * k, s: ww / 100 };
  };
  // screen x at the drop line -> table x
  PusherView.prototype.tableX = function (sx) { return 50 + (sx - this.w / 2) / this.backW * 100; };

  PusherView.prototype.coin = function (x, y, v, alpha, lift, h) {
    h = h || 1;
    if (h > 1) {   // a stack: coin edges piled up, the top coin drawn as a normal face
      const p = this.P(x, y), R = this.m.cfg.coinR * p.s, step = R * 0.36, ctx = this.ctx;
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      for (let k = 0; k < h - 1; k++) {
        const yy = p.y - (lift || 0) - k * step;
        ctx.fillStyle = k % 2 ? '#d99400' : '#c47f00';
        ctx.beginPath(); ctx.ellipse(p.x, yy + R * 0.18, R, R * 0.62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(110,60,0,.6)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(p.x, yy + R * 0.18, R, R * 0.62, 0, 0, Math.PI); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      this.coin(x, y, v, alpha, (lift || 0) + (h - 1) * step, 1);
      // badge with how many coins are in the stack
      const by = p.y - (lift || 0) - (h - 1) * step - R * 1.05;
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.fillStyle = '#ff2d87'; ctx.beginPath(); ctx.arc(p.x + R * 0.8, by, Math.max(7, R * 0.42), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.max(9, R * 0.5)}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('×' + h, p.x + R * 0.8, by + 0.5);
      ctx.globalAlpha = 1;
      return;
    }
    const ctx = this.ctx, p = this.P(x, y), R = this.m.cfg.coinR * p.s, ry = R * 0.62;
    const yy = p.y - (lift || 0);
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    const gold = v > 1;
    // edge
    ctx.fillStyle = gold ? '#b8860b' : '#c98a00';
    ctx.beginPath(); ctx.ellipse(p.x, yy + R * 0.18, R, ry, 0, 0, Math.PI * 2); ctx.fill();
    // face
    const g = ctx.createRadialGradient(p.x - R * 0.35, yy - ry * 0.4, R * 0.1, p.x, yy, R);
    if (gold) { g.addColorStop(0, '#fffbe0'); g.addColorStop(0.45, '#ffd84a'); g.addColorStop(1, '#e0a000'); }
    else { g.addColorStop(0, '#fff6c4'); g.addColorStop(0.5, '#ffc531'); g.addColorStop(1, '#d98a00'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(p.x, yy, R, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,90,0,.55)'; ctx.lineWidth = Math.max(1, R * 0.08);
    ctx.beginPath(); ctx.ellipse(p.x, yy, R * 0.72, ry * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = gold ? '#a0522d' : '#b56b00';
    ctx.font = `700 ${Math.max(8, R * (gold ? 0.9 : 0.8))}px Fredoka, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(p.x, yy); ctx.scale(1, 0.62); ctx.fillText(gold ? '5' : '★', 0, 1); ctx.restore();
    if (gold) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(p.x, yy, R + 1.5, ry + 1.5, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1;
  };

  PusherView.prototype.draw = function (aimX) {
    const ctx = this.ctx, m = this.m, w = this.w, h = this.h, c = m.cfg;
    ctx.clearRect(0, 0, w, h);
    // cabinet
    const cab = ctx.createLinearGradient(0, 0, 0, h);
    cab.addColorStop(0, '#2a0a4a'); cab.addColorStop(1, '#140326');
    ctx.fillStyle = cab; ctx.fillRect(0, 0, w, h);
    // marquee lights
    for (let k = 0; k < 14; k++) {
      const on = (Math.floor(m.t * 4) + k) % 3 === 0;
      ctx.fillStyle = on ? '#ffe066' : '#7a4a00';
      ctx.beginPath(); ctx.arc(w * (k + 0.5) / 14, h * 0.035, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    // table surface
    const a = this.P(0, 0), b = this.P(100, 0), cc = this.P(100, 100), d = this.P(0, 100);
    const tg = ctx.createLinearGradient(0, a.y, 0, d.y);
    tg.addColorStop(0, '#4b1a86'); tg.addColorStop(1, '#8a2bc2');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(cc.x, cc.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    // grid lines for depth
    ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
    for (let y = 10; y < 100; y += 10) { const l = this.P(0, y), r = this.P(100, y); ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke(); }
    // gutters at the front corners
    [[0, c.gutter], [100 - c.gutter, 100]].forEach(([x0, x1]) => {
      const p0 = this.P(x0, 88), p1 = this.P(x1, 88), p2 = this.P(x1, 100), p3 = this.P(x0, 100);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.closePath(); ctx.fill();
    });
    // win zone glow along the front edge
    const wl = this.P(c.gutter, 100), wr = this.P(100 - c.gutter, 100);
    const glow = 0.55 + 0.45 * Math.sin(m.t * 5);
    ctx.strokeStyle = `rgba(255,213,74,${0.5 + 0.5 * glow})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wl.x, wl.y); ctx.lineTo(wr.x, wr.y); ctx.stroke();
    // coins, back to front
    const cs = m.coins.slice().sort((p, q) => p.y - q.y);
    // pusher shelf (drawn before coins in front of it)
    const f = m.front(), s0 = this.P(0, 0), s1 = this.P(100, 0), s2 = this.P(100, f), s3 = this.P(0, f);
    const pg = ctx.createLinearGradient(0, s0.y, 0, s2.y);
    pg.addColorStop(0, '#c7c9d9'); pg.addColorStop(1, '#8d90a8');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y); ctx.closePath(); ctx.fill();
    // pusher stripes and front lip
    ctx.strokeStyle = 'rgba(255,45,135,.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(s3.x, s3.y); ctx.lineTo(s2.x, s2.y); ctx.stroke();
    ctx.fillStyle = '#ff2d87';
    ctx.fillRect(s3.x, s3.y, s2.x - s3.x, Math.max(4, (this.bot - this.top) * 0.02));
    cs.forEach(o => this.coin(o.x, o.y, o.v, 1, o.fresh ? o.fresh * 60 : 0, o.h));
    // coins falling over the front edge
    m.falling.forEach(fl => {
      const o = fl.c, k = fl.age / 0.8;
      this.coin(o.x, 100 + k * 10, o.v, 1 - k, -k * k * 60, o.h);
      if (fl.won) {
        const p = this.P(o.x, 100);
        ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffe066'; ctx.font = '700 16px Fredoka, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('+' + m.value(o), p.x, p.y - 20 - k * 30); ctx.globalAlpha = 1;
      }
    });
    // front tray
    const ty = this.bot + 8;
    ctx.fillStyle = '#ffc531'; ctx.font = '700 15px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('▼ coins that fall here are yours ▼', w / 2, ty + 18);
    // drop slot / aim marker at the back
    const sl = this.P(0, 0), sr = this.P(100, 0);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(sl.x, sl.y - 26, sr.x - sl.x, 18);
    if (aimX !== null && aimX !== undefined) {
      const p = this.P(aimX, 0);
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 6); ctx.lineTo(p.x - 8, p.y - 20); ctx.lineTo(p.x + 8, p.y - 20); ctx.closePath(); ctx.fill();
    }
  };

  const api = { PusherModel, PusherView, CFG, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UBPusher = api;
})(typeof window !== 'undefined' ? window : globalThis);
