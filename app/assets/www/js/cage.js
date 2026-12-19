// Ultimate Bingo – lotto ball cage drawn on a canvas beside the DRAW button.
// Idle: balls rest in the bottom of a slowly turning wire drum.
// cage.spin(ms): the drum whirls and the balls tumble.  cage.release(color, n, toEl): a ball drops out of the
// chute at the bottom and flies to the "current ball" spot; resolves when it lands.
(function (root) {
  'use strict';
  const COLS = ['#ff2d87', '#ff8a00', '#1fbf4a', '#13a3ff', '#8a3dff'];

  function Cage(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.angle = 0; this.speed = 0.25;      // drum rotation (rad/s)
    this.spinUntil = 0; this.running = false; this.idleFrames = 0;
    this.balls = [];
    for (let k = 0; k < 14; k++) this.balls.push({ x: 0, y: 0, vx: 0, vy: 0, c: COLS[k % 5] });
    this.count = 14;
    this.resize();
    this.balls.forEach(b => { const a = Math.random() * Math.PI * 2, r = Math.random() * this.R * 0.5; b.x = Math.cos(a) * r; b.y = Math.abs(Math.sin(a)) * r; });
    this.settle(180);
    this.draw();
  }

  Cage.prototype.resize = function () {
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const w = this.cv.clientWidth || 80, h = this.cv.clientHeight || 112;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
    this.R = Math.min(w / 2 - 4, (h - 30) / 2);    // drum radius
    this.cx = w / 2; this.cy = this.R + 4;
    this.br = Math.max(4, this.R * 0.17);           // ball radius
  };

  // number of balls shown inside follows the balls left in the game (max 14)
  Cage.prototype.setLeft = function (left, total) {
    const n = total ? Math.max(left > 0 ? 1 : 0, Math.round(14 * left / total)) : 14;
    if (n !== this.count) { this.count = n; if (!this.running) this.draw(); }
  };

  Cage.prototype.step = function (dt) {
    const R = this.R - this.br - 2, spinning = performance.now() < this.spinUntil;
    const target = spinning ? 9 : 0.25;
    this.speed += (target - this.speed) * Math.min(1, dt * (spinning ? 6 : 2.5));
    this.angle += this.speed * dt;
    const balls = this.balls.slice(0, this.count);
    balls.forEach(b => {
      b.vy += 420 * dt;                                    // gravity
      if (spinning) { b.vx += (Math.random() - 0.5) * 900 * dt; b.vy += (Math.random() - 0.62) * 1100 * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      const d = Math.hypot(b.x, b.y);
      if (d > R) {                                         // bounce off the drum, dragged along by its spin
        const nx = b.x / d, ny = b.y / d;
        b.x = nx * R; b.y = ny * R;
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; }
        const tx = -ny, ty = nx, drag = this.speed * R * 0.6;
        b.vx += (drag * tx - b.vx * 0.2) * Math.min(1, dt * 8); b.vy += (drag * ty - b.vy * 0.2) * Math.min(1, dt * 8);
      }
      b.vx *= 1 - 0.8 * dt; b.vy *= 1 - 0.3 * dt;
    });
    // ball-to-ball pushes
    const m = this.br * 2;
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
      if (d < m) { const p = (m - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { a.vx += rv * nx * 0.5; a.vy += rv * ny * 0.5; b.vx -= rv * nx * 0.5; b.vy -= rv * ny * 0.5; } }
    }
  };
  Cage.prototype.settle = function (n) { for (let k = 0; k < n; k++) this.step(1 / 60); };

  function ball(ctx, x, y, r, c) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 0.42, r * 0.28, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  }

  Cage.prototype.draw = function () {
    const c = this.ctx, cx = this.cx, cy = this.cy, R = this.R;
    c.clearRect(0, 0, this.w, this.h);
    // stand + chute
    c.fillStyle = '#ffc531'; c.strokeStyle = '#b07a00'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(cx - R * 0.7, this.h - 4); c.lineTo(cx - 6, cy + R - 2); c.lineTo(cx + 6, cy + R - 2); c.lineTo(cx + R * 0.7, this.h - 4); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#7a1a8c'; c.beginPath(); c.ellipse(cx, this.h - 12, this.br + 5, this.br * 0.7 + 3, 0, 0, Math.PI * 2); c.fill();
    // drum back
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2);
    const g = c.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
    g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(120,40,200,.35)');
    c.fillStyle = g; c.fill();
    // balls
    this.balls.slice(0, this.count).forEach(b => ball(c, cx + b.x, cy + b.y, this.br, b.c));
    // wire spokes and rim, turning with the drum
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.4;
    for (let k = 0; k < 8; k++) {
      const a = this.angle + k * Math.PI / 4;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke();
    }
    c.lineWidth = 3; c.strokeStyle = '#ffc531';
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,.6)';
    c.beginPath(); c.arc(cx, cy, R * 0.62, 0, Math.PI * 2); c.stroke();
    // hub
    c.fillStyle = '#ffc531'; c.beginPath(); c.arc(cx, cy, 4.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#b07a00'; c.lineWidth = 1; c.stroke();
  };

  Cage.prototype.loop = function () {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const tick = now => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      this.step(dt); this.draw();
      const busy = now < this.spinUntil + 1800;   // keep animating while it slows and the balls settle
      if (busy) requestAnimationFrame(tick); else { this.running = false; this.speed = 0.25; }
    };
    requestAnimationFrame(tick);
  };

  Cage.prototype.spin = function (ms) {
    this.spinUntil = performance.now() + ms;
    this.loop();
    return new Promise(res => setTimeout(res, ms));
  };

  // a ball pops out of the chute and flies to toEl (the current-ball spot)
  Cage.prototype.release = function (color, n, toEl) {
    return new Promise(res => {
      const from = this.cv.getBoundingClientRect(), to = toEl.getBoundingClientRect();
      const fly = document.createElement('div');
      fly.className = 'ball flyball'; fly.textContent = n; fly.style.setProperty('--bc', color);
      const sx = from.left + this.cx - 29, sy = from.top + this.h - 12 - 29;
      fly.style.left = sx + 'px'; fly.style.top = sy + 'px';
      document.body.appendChild(fly);
      const dx = to.left + to.width / 2 - 29 - sx, dy = to.top + to.height / 2 - 29 - sy;
      const anim = fly.animate([
        { transform: 'translate(0,0) scale(.25)', offset: 0 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 40}px) scale(.7) rotate(160deg)`, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(1) rotate(360deg)`, offset: 1 },
      ], { duration: 420, easing: 'cubic-bezier(.3,.6,.4,1)' });
      anim.onfinish = () => { fly.remove(); res(); };
    });
  };

  root.UBCage = Cage;
})(typeof window !== 'undefined' ? window : this);
