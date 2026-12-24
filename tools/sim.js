#!/usr/bin/env node
// Ultimate Bingo balance simulator. Plays the real game engine (app/assets/www/js/engine.js)
// with a sensible automatic player, and reports bingos, coins and blackouts per game.
//
//   node tools/sim.js --mode classic --cards 4 --games 20000 --talents wild=5,extra=3 --loadout wild
//   node tools/sim.js --matrix [--games N] [--workers 4] [--out results.json]   (every talent x level x mode)
//
// The player auto-daubs, uses an active ability as soon as it has the energy for it, and makes
// reasonable choices (Sleight of Hand / Chain Reaction target the squares closest to a bingo,
// level-2 bombs pick whichever shape daubs more, Peek buries the peeked ball that helps least).
'use strict';
const path = require('path');
const WWW = path.join(__dirname, '..', 'app', 'assets', 'www', 'js');
const D = require(path.join(WWW, 'data.js'));
const { Game } = require(path.join(WWW, 'engine.js'));

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let NO_CORNERS = false;
if (process.env.BOMBS) Game.BOMBS_PER_USE = +process.env.BOMBS;
if (process.env.LINE_LEVELS) Game.LINE_LEVELS = JSON.parse(process.env.LINE_LEVELS);
const origLines = Game.prototype._lines;
Game.prototype._lines = function () {
  const L = origLines.call(this);
  return NO_CORNERS ? L.filter(l => l.id !== 'x4') : L;
};

// How much daubing this open square would help: big bonus for completing a line.
function cellValue(g, card, i) {
  let v = 0;
  for (const l of g._lines()) {
    if (card.lines[l.id] || l.cells.indexOf(i) < 0) continue;
    let m = 0; for (const k of l.cells) if (card.cells[k].marked) m++;
    const need = l.cells.length - m;
    v += need === 1 ? 1000 : Math.pow(m / l.cells.length, 2) * 10;
  }
  return v;
}
function bestCells(g, k) {
  const all = [];
  g.cards.forEach(cd => cd.cells.forEach(x => { if (!x.marked && x.link < 0 && !x.bomb) all.push({ card: cd.id, i: x.i, v: cellValue(g, cd, x.i) }); }));
  all.sort((a, b) => b.v - a.v);
  return all.slice(0, k);
}

function useAbility(g, id) {
  const lvl = g.talents[id];
  let params = {};
  if (id === 'chain') {
    const c = bestCells(g, lvl * 2), pairs = [];
    for (let j = 0; j + 1 < c.length; j += 2) pairs.push([c[j], c[j + 1]]);
    params = { pairs };
  } else if (id === 'bomb') {
    // card with the most open squares near unfinished lines
    let best = 0, bv = -1;
    g.cards.forEach(cd => { let v = 0; cd.cells.forEach(x => { if (!x.marked) v += cellValue(g, cd, x.i); }); if (v > bv) { bv = v; best = cd.id; } });
    params = { card: best };
  } else if (id === 'line') {
    // pick the square + direction that daubs the most useful squares
    const LL = Game.LINE_LEVELS[lvl], reach = LL.reach, shots = LL.shots, blasts = [], used = new Set();
    const DIRS = { h: [[0, -1], [0, 1]], v: [[-1, 0], [1, 0]], d1: [[-1, -1], [1, 1]], d2: [[-1, 1], [1, -1]] };
    for (let s2 = 0; s2 < shots; s2++) {
      let best = null, bv = -1;
      g.cards.forEach(cd => cd.cells.forEach(x => Object.keys(DIRS).forEach(dir => {
        if (!LL.choose && dir !== 'h') return; // random direction: score as if a row
        const hit = LL.self === false ? [] : [x];
        DIRS[dir].forEach(([dr, dc]) => { for (let k = 1; k <= reach; k++) { const y = g.at(cd, x.r + dr * k, x.c + dc * k); if (y) hit.push(y); } });
        let v = 0; hit.forEach(y => { if (!y.marked && !used.has(cd.id + ':' + y.i)) v += 1 + cellValue(g, cd, y.i); });
        if (v > bv) { bv = v; best = { card: cd.id, i: x.i, dir, hit: hit.map(y => cd.id + ':' + y.i) }; }
      })));
      if (!best) break;
      best.hit.forEach(h => used.add(h));
      blasts.push({ card: best.card, i: best.i, dir: best.dir });
    }
    params = { blasts };
  }
  if (id === 'line' && !Game.LINE_LEVELS[lvl].choose) params.blasts.forEach(b => { b.dir = null; });
  const r = g.use(id, params);
  if (r.ok && id === 'peek' && r.peek && r.peek.length) {
    // bury the peeked ball that helps least (ideally one that hits nothing)
    const worth = n => g.hitsFor(n).reduce((v, h) => v + 1 + cellValue(g, g.cards[h.card], h.i), 0);
    let worst = r.peek[0];
    r.peek.forEach(n => { if (worth(n) < worth(worst)) worst = n; });
    if (worth(worst) < 1000) g.bury(worst); // never bury a ball that completes a bingo
  }
  if (r.ok && id === 'sleight') {
    while (g.sleight > 0) { const c = bestCells(g, 1)[0]; if (!c) { g.sleight = 0; break; } g.tap(c.card, c.i); }
  }
  return r.ok;
}

function resolveBombs(g) {
  while (g.pendingBombs.length) {
    const p = g.pendingBombs[0], card = g.cards[p.card], x = card.cells[p.i];
    const score = offs => offs.reduce((s, [dr, dc]) => { const y = g.at(card, x.r + dr, x.c + dc); return s + (y && !y.marked ? 1 + cellValue(g, card, y.i) : 0); }, 0);
    const plus = score([[-1, 0], [1, 0], [0, -1], [0, 1]]), cross = score([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
    g.detonate(cross > plus ? 'x' : 'plus');
  }
}

function play(opts, rnd) {
  const g = new Game(Object.assign({ autoDaub: true, rnd, level: 1 }, opts));
  const actives = Object.keys(g.talents).filter(id => D.TALENT[id].tier);
  // spend on the most expensive affordable ability first, so 100-tier ones get used
  actives.sort((a, b) => D.TALENT[b].tier - D.TALENT[a].tier);
  let uses = 0;
  const SLEIGHT = process.env.SLEIGHT || 'pick'; // pick | random | smart
  while (g.canDraw() || g.redrawChoice) {
    if (!g.redrawChoice) g.draw();
    if (g.redrawChoice) {
      // Sleight of Hand: pick the most useful open number, or take a random unused ball
      const b = bestCells(g, 1)[0];
      let pickIt = SLEIGHT !== 'random' && b;
      if (pickIt && SLEIGHT === 'smart' && b.v < 1000 && g.inStack(g.cards[b.card].cells[b.i].n)) pickIt = false;
      if (pickIt) g.pickRedraw(g.cards[b.card].cells[b.i].n); else g.randomRedraw();
    }
    resolveBombs(g);
    // Wild Ball perk: keep it until the second half, then daub the most useful square
    if (g.wildBalls > 0 && g.ballsUsed >= g.ballsTotal / 2 && g.useWildBall()) { const b = bestCells(g, 1)[0]; if (b) g.tap(b.card, b.i); else g.wildArmed = false; }
    for (const id of actives) {
      if (g.energy >= D.TALENT[id].tier && g.canUse(id)) {
        if (useAbility(g, id)) uses++;
        resolveBombs(g);
        break;
      }
    }
  }
  const s = g.finish();
  return { bingos: s.bingos, coins: s.coins, blackouts: s.blackouts, uses, any: s.bingos > 0 ? 1 : 0 };
}

function run(cfg) {
  NO_CORNERS = !!cfg.noCorners;
  const rnd = rng(cfg.seed || 12345);
  const acc = { bingos: 0, bingos2: 0, coins: 0, blackouts: 0, uses: 0, any: 0 };
  for (let k = 0; k < cfg.games; k++) {
    const r = play({ mode: cfg.mode, cards: cfg.cards, talents: cfg.talents, loadout: cfg.loadout, level: cfg.level || 1, perks: cfg.perks }, rnd);
    acc.bingos += r.bingos; acc.bingos2 += r.bingos * r.bingos; acc.coins += r.coins; acc.blackouts += r.blackouts; acc.uses += r.uses; acc.any += r.any;
  }
  const n = cfg.games, mean = acc.bingos / n;
  return { bingos: mean, se: Math.sqrt(Math.max(0, acc.bingos2 / n - mean * mean) / n), coins: acc.coins / n,
    blackouts: acc.blackouts / n, uses: acc.uses / n, anyBingo: acc.any / n };
}

function parseArgs(a) {
  const o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); o[k] = (a[i + 1] && !a[i + 1].startsWith('--')) ? a[++i] : true; }
  return o;
}
function parseTalents(s) {
  const t = {}; if (!s || s === true) return t;
  s.split(',').forEach(p => { const [id, l] = p.split('='); t[id] = +l; }); return t;
}

if (require.main === module) {
  const a = parseArgs(process.argv.slice(2));
  if (process.env.SIM_JOB) { // worker
    const jobs = JSON.parse(process.env.SIM_JOB);
    const out = jobs.map(j => Object.assign({}, j, run(j)));
    process.stdout.write(JSON.stringify(out));
  } else if (a.matrix) {
    const gamesAll = +(a.games || 20000), games = gamesAll, workers = +(a.workers || 4);
    const modes = [['classic', 1], ['classic', 2], ['classic', 4], ['big', 1]];
    const jobs = [];
    let seed = 1;
    modes.forEach(([mode, cards0]) => {
      const cards = cards0, games = mode === 'big' ? Math.max(1000, Math.round(gamesAll / 5)) : gamesAll;
      jobs.push({ mode, cards, games, talents: {}, label: 'none', tlevel: 0, seed: seed++ });
      jobs.push({ mode, cards, games, talents: {}, label: 'none (no corners)', tlevel: 0, noCorners: true, seed: seed++ });
      D.TALENTS.forEach(t => { for (let l = 1; l <= 5; l++) jobs.push({ mode, cards, games, talents: { [t.id]: l }, loadout: t.tier ? [t.id] : [], label: t.id, tlevel: l, seed: seed++ }); });
      // everything maxed with the strongest-looking loadouts
      const all = {}; D.TALENTS.forEach(t => all[t.id] = 5);
      [['wild', 'lightning', 'bomb', 'chain'], ['wild', 'sleight', 'line', 'chain'], ['peek', 'midas', 'magnet', 'wild'], ['bomb', 'lightning', 'line', 'chain']]
        .forEach(lo => jobs.push({ mode, cards, games, talents: all, loadout: lo, label: 'ALL L5: ' + lo.join('+'), tlevel: 5, seed: seed++ }));
    });
    const { spawn } = require('child_process');
    const chunks = Array.from({ length: workers }, () => []);
    jobs.forEach((j, k) => chunks[k % workers].push(j));
    const t0 = Date.now();
    Promise.all(chunks.map(ch => new Promise((res, rej) => {
      const p = spawn(process.execPath, [__filename], { env: Object.assign({}, process.env, { SIM_JOB: JSON.stringify(ch) }) });
      let buf = ''; p.stdout.on('data', d => buf += d); p.stderr.pipe(process.stderr);
      p.on('close', c => c ? rej(new Error('worker ' + c)) : res(JSON.parse(buf)));
    }))).then(rs => {
      const all = [].concat(...rs);
      const outFile = a.out || 'sim-results.json';
      require('fs').writeFileSync(outFile, JSON.stringify({ games, when: new Date().toISOString(), results: all }, null, 1));
      console.log(`${all.length} configs x ${games} games in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${outFile}`);
    });
  } else {
    const r = run({ mode: a.mode || 'classic', cards: +(a.cards || 1), games: +(a.games || 10000), talents: parseTalents(a.talents),
      loadout: a.loadout ? String(a.loadout).split(',') : undefined, noCorners: !!a['no-corners'], seed: +(a.seed || 12345), level: +(a.level || 1),
      perks: a.perks ? JSON.parse(a.perks) : (a.level ? undefined : {}) });
    console.log(JSON.stringify(r, null, 1));
  }
}
module.exports = { run, play };
