#!/usr/bin/env node
// Coin pusher payout simulator: plays many rounds of js/pusher.js and reports coins won per coin dropped.
//   node tools/pusher-sim.js [--rounds 2000] [--drops 5,10,20] [--cfg '{"gutter":11}']
'use strict';
const path = require('path');
const { PusherModel, rng } = require(path.join(__dirname, '..', 'app', 'assets', 'www', 'js', 'pusher.js'));
const a = {}; process.argv.slice(2).forEach((v, i, arr) => { if (v.startsWith('--')) a[v.slice(2)] = arr[i + 1]; });
const rounds = +(a.rounds || 2000), drops = (a.drops || '5,10,20').split(',').map(Number), cfg = a.cfg ? JSON.parse(a.cfg) : {};
const AIM = !!a.center, DT = 1 / 30, GAP = +(a.gap || 0.9), SETTLE = +(a.settle || 6);
for (const n of drops) {
  const R = rng(1234 + n); let won = 0, won2 = 0, wonCoins = 0, lost = 0, zero = 0;
  for (let k = 0; k < rounds; k++) {
    const m = new PusherModel({ rnd: R, cfg });
    for (let d = 0; d < n; d++) { m.drop(AIM ? 40 + R() * 20 : 15 + R() * 70); for (let t = 0; t < GAP; t += DT) m.step(DT); }
    for (let t = 0; t < SETTLE; t += DT) m.step(DT);
    won += m.won; won2 += m.won * m.won; wonCoins += m.wonCount; lost += m.lost; if (!m.won) zero++;
  }
  const mean = won / rounds, sd = Math.sqrt(won2 / rounds - mean * mean);
  console.log(`${n} drops: won ${mean.toFixed(2)} coin-values/round (sd ${sd.toFixed(1)}) = ${(mean / n).toFixed(2)} per drop, coins off front ${(wonCoins / rounds).toFixed(1)}, lost ${(lost / rounds).toFixed(1)}, nothing won ${(100 * zero / rounds).toFixed(0)}%`);
}
