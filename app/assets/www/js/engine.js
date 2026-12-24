// Ultimate Bingo game rules. Pure logic (no drawing), so it can be tested on its own.
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.UBData;

  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }
  function sample(arr, k, rnd) { return shuffle(arr.slice(), rnd).slice(0, k); }

  const DIRS = { h: [[0, -1], [0, 1]], v: [[-1, 0], [1, 0]], d1: [[-1, -1], [1, 1]], d2: [[-1, 1], [1, -1]] };
  const DIR_KEYS = ['h', 'v', 'd1', 'd2'];
  const BOMB_FUSE = 6; // draws before an untouched bomb goes off by itself
  const NEIGH8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const PLUS = [[-1, 0], [1, 0], [0, -1], [0, 1]], CROSS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  /**
   * opts: { mode: 'classic'|'big', cards: 1|2|4, level, talents: {id: level}, autoDaub, rnd }
   */
  function Game(opts) {
    if (!opts) return; // used by Game.restore
    const rnd = opts.rnd || Math.random;
    const R = D.RULES[opts.mode];
    // Passive talents always apply; only the chosen active ones (max 4) come into the game.
    const T = {};
    const loadout = opts.loadout || null;
    Object.keys(opts.talents || {}).forEach(id => {
      const t = D.TALENT[id];
      if (!t || !opts.talents[id]) return;
      if (t.tier && loadout && loadout.indexOf(id) < 0) return;
      T[id] = opts.talents[id];
    });
    this.mode = opts.mode;
    this.size = R.size;
    this.maxNum = R.maxNum;
    this.cardCount = opts.mode === 'big' ? 1 : (opts.cards || 1);
    this.talents = Object.assign({}, T);
    // Level reward perks (every 10 levels). opts.perks overrides them (used by the simulator).
    const PK = this.perks = opts.perks || (D.perksFor ? D.perksFor(opts.level || 1) : {});
    const big = opts.mode === 'big';
    this.autoDaub = !!opts.autoDaub;
    // Big Board has far more balls, so Extra Balls and Redraw are stronger there (x5 and x3).
    this.ballsTotal = D.ballsFor(opts.mode, opts.level || 1) + ((T.extra || 0) + (PK.second || 0)) * (big ? 5 : 1);
    this.ballsUsed = 0;
    this.pool = shuffle(Array.from({ length: R.maxNum }, (_, i) => i + 1), rnd);
    this.drawn = [];
    this.called = {};         // number -> true once it has been drawn (or redrawn)
    this.energy = 0;
    this.coins = 0;           // coins earned this game
    this.bingos = 0;
    this.blackouts = 0;
    this.segments = 0;
    this.magnet = 0; this.magnetMult = 0;
    this.midas = 0;
    this.pendingBombs = [];   // level-2 bombs that went off and wait for the player to pick + or X
    this.lineBlasts = [];     // pending: 'h' | 'v' | 'd1' | 'd2' | null (random)
    this.peeked = {};         // number -> energy multiplier (old saves)
    this.peekShown = [];      // numbers Peek is showing
    this.buryLeft = 0;        // Peek: balls the player may still send to the bottom
    // Fewer active abilities in the game = the meter charges faster (4: normal, 3: +15%, 2: +30%, 1: +45%)
    this.activeCount = Object.keys(T).filter(id => D.TALENT[id].tier).length;
    this.energyBoost = Game.ENERGY_BOOST[this.activeCount] || 0;
    this.energyPerHit = D.energyPerHitFor(opts.mode, this.cardCount) * (1 + this.energyBoost);
    this.sleight = 0;         // (old saves) swaps waiting for a square tap
    this.redrawChoice = null; // Sleight of Hand: a Redraw waiting for the player to pick a number or a random ball
    this.sleightChance = Game.SLEIGHT_CHANCE[T.sleight || 0] || 0;
    this.wildBalls = PK.wildball || 0;   // Wild Ball perk: free "daub any number" uses left
    this.wildArmed = false;
    this.gildLeft = PK.gilded || 0;      // Gilded Ball perk
    this.gildAt = PK.gilded ? (big ? 20 + Math.floor(rnd() * 80) : 4 + Math.floor(rnd() * 16)) : 0;
    this.doubleLeft = PK.double || 0;    // Double Daub perk: first N balls each daub a bonus square
    this.streakDue = 0;                  // Lucky Streak perk: free abilities waiting to go off
    this.energy = PK.head || 0;
    this.over = false;
    this.stats = { coinSquares: 0, goldenHits: 0, bombs: 0, strikes: 0, meteors: 0, abilities: 0, purseProcs: 0,
      jackpots: 0, doubleBingos: 0, goldTouch: 0, quick15: 0, quick10: 0, lastBall: 0, bullseye: 0, fullHouses: 0, blackouts: 0, redraws: 0,
      gilded: 0, streaks: 0 };
    // Redraw budget
    const rl = T.redraw || 0;
    this.redraws = [0, 1, 1 + (rnd() < 0.5 ? 1 : 0), 2, 2 + (rnd() < 0.5 ? 1 : 0), 3][rl] * (opts.mode === 'big' ? 3 : 1);
    this.meteorChance = [0, 0.005, 0.0075, 0.01, 0.0125, 0.015][T.meteor || 0];

    this.cards = [];
    for (let k = 0; k < this.cardCount; k++) this.cards.push(this._makeCard(k, rnd, R, T));
    this.rnd = rnd;
    // Lucky Start: squares already daubed when the game begins (plain squares, so no coins or lines)
    if (PK.lucky) this.cards.forEach(cd => sample(cd.cells.filter(x => !x.marked && !x.coin && !x.golden), PK.lucky * (big ? 5 : 1), rnd)
      .forEach(x => { x.marked = true; x.lucky = true; }));
    // Jackpot Row: one row per card pays double
    if (PK.jackrow) this.cards.forEach(cd => { cd.jackRow = 'r' + Math.floor(rnd() * this.size); });
  }

  Game.prototype._makeCard = function (k, rnd, R, T) {
    const n = this.size, cells = [];
    const mid = (n - 1) / 2;
    const cols = [];
    let scattered = null;
    if (R.randomPlace) { // (old 1.0.x Big Board: numbers anywhere; every board now uses sorted columns)
      // Big Board: numbers picked from the whole range and scattered anywhere on the card
      scattered = sample(Array.from({ length: R.maxNum }, (_, i) => i + 1), n * n - 1, rnd);
    } else for (let c = 0; c < n; c++) {
      const lo = Math.floor(c * R.maxNum / n) + 1, hi = Math.floor((c + 1) * R.maxNum / n);
      const nums = []; for (let x = lo; x <= hi; x++) nums.push(x);
      cols.push(sample(nums, n, rnd).sort((a, b) => a - b));
    }
    let si = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const free = r === mid && c === mid;
      const num = free ? 0 : scattered ? scattered[si++] : cols[c][r];
      cells.push({ i: r * n + c, r, c, n: num, free, marked: free, coin: 0, golden: 0, bomb: null, link: -1 });
    }
    const card = { id: k, cells, lines: {}, segs: {}, bingos: 0, coinTotal: 0, coinGot: 0, blackout: false };
    const open = cells.filter(x => !x.free);
    // Lucky Purse: +1 coin square per card per level
    let coinCount = D.RULES.coinSquaresPerCard + (T.purse || 0);
    if (T.purse) { card.purse = true; this.stats.purseProcs++; }
    const picks = sample(open, coinCount + (T.golden ? 1 : 0), rnd);
    picks.slice(0, coinCount).forEach(x => { x.coin = R.coinSquare; });
    card.coinTotal = coinCount;
    if (T.golden) picks[coinCount].golden = 50 * T.golden;
    return card;
  };

  // ---------- helpers ----------
  Game.prototype.cell = function (cardId, i) { return this.cards[cardId].cells[i]; };
  Game.prototype.at = function (card, r, c) {
    if (r < 0 || c < 0 || r >= this.size || c >= this.size) return null;
    return card.cells[r * this.size + c];
  };
  Game.prototype.openCells = function () {
    const out = [];
    this.cards.forEach(cd => cd.cells.forEach(x => { if (!x.marked) { x._card = cd.id; out.push(x); } }));
    return out;
  };
  Game.prototype.ballsLeft = function () { return Math.max(0, this.ballsTotal - this.ballsUsed); };
  // The pool is drawn from the end. The top ballsLeft() balls are this game's stack; the rest were never
  // going to come out, and Redraw takes its ball from those unused ones.
  Game.prototype.unusedCount = function () { return Math.max(0, this.pool.length - this.ballsLeft()); };
  Game.prototype.inStack = function (num) {
    const k = this.pool.indexOf(num);
    return k >= 0 && k >= this.unusedCount();
  };
  Game.prototype.canDraw = function () { return !this.over && this.ballsLeft() > 0 && this.pool.length > 0; };
  Game.prototype.hitsFor = function (num) {
    const out = [];
    this.cards.forEach(cd => cd.cells.forEach(x => { if (x.n === num && !x.marked) out.push({ card: cd.id, i: x.i }); }));
    return out;
  };
  Game.prototype.onField = function (num) {
    return this.cards.some(cd => cd.cells.some(x => x.n === num));
  };

  // ---------- drawing ----------
  /** Draws the next ball. Returns a list of events for the screen to animate. */
  Game.prototype.draw = function () {
    const ev = [];
    if (!this.canDraw() || this.redrawChoice) return ev;
    // Patience Pays: drawing while the meter is full sprinkles coin squares
    if (this.talents.patience && this.energy >= 100) {
      const k = this.talents.patience + 1;
      const R = D.RULES[this.mode];
      const spots = sample(this.openCells().filter(x => !x.coin && !x.golden), k, this.rnd);
      spots.forEach(x => { x.coin = R.coinSquare; this.cards[x._card].coinTotal++; ev.push({ t: 'patience', card: x._card, i: x.i }); });
    }
    this.ballsUsed++;
    this._drawOne(ev, false);
    // Bombs whose fuse has run out go off on their own
    this.cards.forEach(cd => cd.cells.forEach(x => {
      if (x.bomb && !x.marked && x.bomb.fuse && x.bomb.fuse <= this.ballsUsed) {
        ev.push({ t: 'fuse', card: cd.id, i: x.i });
        this.daub(cd.id, x.i, 'bomb', ev);
      }
    }));
    if (this.ballsLeft() === 0) ev.push({ t: 'lastball' });
    return ev;
  };

  Game.prototype._drawOne = function (ev, isRedraw, chosen) {
    let num;
    if (chosen) num = chosen;
    else if (isRedraw) num = this.pool.splice(Math.floor(this.rnd() * this.unusedCount()), 1)[0]; // a random unused ball
    else num = this.pool.pop();
    // a ball already called by a Sleight of Hand pick: wasted, and it doesn't trigger a Redraw
    if (!isRedraw && this.called[num]) {
      this.drawn.push(num); this.lastBall = num;
      ev.push({ t: 'ball', n: num, dud: true });
      ev.push({ t: 'dud', n: num });
      return;
    }
    this.drawn.push(num);
    this.called[num] = true;
    this.lastBall = num;
    if (this.peekShown && this.peekShown.length) {
      this.peekShown = this.peekShown.filter(n => n !== num);
      if (!this.peekShown.length) this.buryLeft = 0;
    }
    ev.push({ t: 'ball', n: num, redraw: isRedraw });
    const hits = this.hitsFor(num);
    // Coin Magnet pulls one coin square per draw without daubing it
    if (this.magnet > 0) {
      this.magnet--;
      const coins = this.openCells().filter(x => x.coin > 0);
      if (coins.length) {
        const x = pick(coins, this.rnd);
        const pay = Math.ceil(x.coin * (1 + this.magnetMult)); // L1 pays double ... L5 x4
        this.coins += pay; x.coin = 0; this.cards[x._card].coinGot++;
        this.stats.coinSquares++;
        ev.push({ t: 'magnet', card: x._card, i: x.i, coins: pay });
        this._checkJackpot(this.cards[x._card], ev);
      } else ev.push({ t: 'magnet', none: true });
    }
    // Double Daub: each of the first few balls also daubs a random open square
    if (this.doubleLeft > 0 && !isRedraw) {
      this.doubleLeft--;
      const open = this.openCells().filter(x => !(x.n === num));
      if (open.length) { const x = pick(open, this.rnd); ev.push({ t: 'double', card: x._card, i: x.i }); this.daub(x._card, x.i, 'perk', ev); }
    }
    // Gilded Ball: once a game (after a few draws) a ball that hits turns gold and daubs around itself
    if (this.gildLeft > 0 && hits.length && this.ballsUsed >= this.gildAt) {
      this.gildLeft--; this.stats.gilded++;
      this.gildAt = this.ballsUsed + (this.mode === 'big' ? 40 : 12);
      ev.push({ t: 'gilded', n: num, hits });
      const before = this.bingos;
      hits.forEach(h => {
        const card = this.cards[h.card], x = card.cells[h.i];
        this.daub(h.card, h.i, 'draw', ev);
        // the squares either side of it, along a random row or column
        DIRS[this.rnd() < 0.5 ? 'h' : 'v'].forEach(([dr, dc]) => { const y = this.at(card, x.r + dr, x.c + dc); if (y) this.daub(h.card, y.i, 'perk', ev); });
      });
      this._afterBall(before, false, false);
      return;
    }
    if (hits.length === 0) {
      // at most one free redraw per DRAW tap, so redraws don't all go at once on the first draw
      if (this.redraws > 0 && this.unusedCount() > 0 && !isRedraw) {
        this.redraws--; this.stats.redraws++;
        ev.push({ t: 'redraw', missed: num });
        if (this.sleightChance && this.rnd() < this.sleightChance) {
          // Sleight of Hand: the game waits for the player to pick a number on their cards or a random ball
          this.redrawChoice = { missed: num };
          this.stats.sleights = (this.stats.sleights || 0) + 1;
          ev.push({ t: 'redrawchoice', missed: num });
        } else this._drawOne(ev, true);
      }
      return;
    }
    if (this.autoDaub) {
      const before = this.bingos;
      let golden = false, coin = false;
      hits.forEach(h => {
        const x = this.cell(h.card, h.i);
        if (x.golden) golden = true;
        if (x.coin) coin = true;
        this.daub(h.card, h.i, 'draw', ev);
      });
      this._afterBall(before, golden, coin);
    }
  };

  Game.prototype._afterBall = function (before, golden, coin) {
    if (this.bingos - before >= 2) this.stats.doubleBingos++;
    if (golden && coin) this.stats.goldTouch++;
  };

  /** The player tapped a square. Daubs it if its number has been called. */
  Game.prototype.tap = function (cardId, i) {
    const ev = [];
    const x = this.cell(cardId, i);
    if (!x || x.marked) return { ok: false, ev };
    if (this.wildArmed) {
      this.wildArmed = false;
      ev.push({ t: 'wildball', card: cardId, i });
      this.daub(cardId, i, 'wildball', ev);
      return { ok: true, ev };
    }
    if (this.redrawChoice && !this.called[x.n] && !x.free) return { ok: true, ev: this.pickRedraw(x.n) };
    if (this.sleight > 0) {
      this.sleight--;
      ev.push({ t: 'sleight', card: cardId, i });
      this.daub(cardId, i, 'sleight', ev);
      return { ok: true, ev };
    }
    if (!this.called[x.n]) return { ok: false, ev };
    const before = this.bingos;
    const golden = !!x.golden, coin = !!x.coin;
    this.daub(cardId, i, 'draw', ev);
    this._afterBall(before, golden, coin);
    return { ok: true, ev };
  };

  /** Sleight of Hand: the Redraw ball becomes this number (an open, uncalled number on the cards).
   *  If it was still to come in the stack, that ball will be wasted when it comes out. */
  Game.prototype.pickRedraw = function (num) {
    const ev = [];
    if (!this.redrawChoice || this.called[num] || !this.onField(num)) return ev;
    this.redrawChoice = null;
    const k = this.pool.indexOf(num), stacked = k >= this.unusedCount();
    if (k >= 0 && !stacked) this.pool.splice(k, 1); // it came from the unused balls
    if (stacked) this.stats.sleightStacked = (this.stats.sleightStacked || 0) + 1;
    ev.push({ t: 'sleightpick', n: num, stacked });
    const auto = this.autoDaub; this.autoDaub = true; // the picked number is daubed straight away
    this._drawOne(ev, true, num);
    this.autoDaub = auto;
    return ev;
  };
  /** Sleight of Hand: take a random unused ball instead of picking. */
  Game.prototype.randomRedraw = function () {
    const ev = [];
    if (!this.redrawChoice) return ev;
    this.redrawChoice = null;
    if (this.unusedCount() > 0) this._drawOne(ev, true);
    return ev;
  };

  /** Called numbers that are still open on the cards (only happens with auto-daub off). */
  Game.prototype.missed = function () {
    let m = 0;
    this.cards.forEach(cd => cd.cells.forEach(x => { if (!x.marked && this.called[x.n]) m++; }));
    return m;
  };

  // ---------- daubing ----------
  /** source: 'draw' (a natural ball: charges energy) or an ability name */
  Game.prototype.daub = function (cardId, i, source, ev) {
    const card = this.cards[cardId];
    const x = card.cells[i];
    if (!x || x.marked) return;
    x.marked = true;
    ev.push({ t: 'daub', card: cardId, i, src: source });
    const R = D.RULES[this.mode];
    if (source === 'draw') {
      const mult = this.peeked[x.n] || 1;
      const was = this.energy;
      this.energy = Math.min(100, this.energy + (this.energyPerHit || D.RULES.energyPerHit) * mult);
      if (was < 100 && this.energy >= 100) ev.push({ t: 'full' });
    }
    if (x.coin > 0) {
      this.coins += x.coin; card.coinGot++; this.stats.coinSquares++;
      ev.push({ t: 'coin', card: cardId, i, coins: x.coin });
      x.coin = 0;
      this._checkJackpot(card, ev);
    }
    if (x.golden) {
      this.coins += x.golden; this.stats.goldenHits++;
      ev.push({ t: 'golden', card: cardId, i, coins: x.golden });
    }
    if (this.midas > 0) {
      this.midas--;
      this.coins += R.coinSquare;
      ev.push({ t: 'midas', card: cardId, i, coins: R.coinSquare });
    }
    this._checkLines(card, x, ev);
    // chain links
    if (x.link >= 0) {
      const other = x.linkTo; x.link = -1;
      if (other) { ev.push({ t: 'chain', from: { card: cardId, i }, to: other }); this.daub(other.card, other.i, 'chain', ev); }
    }
    // bombs
    if (x.bomb) this._detonate(card, x, ev);
    // line blast: the next number(s) daubed from a ball
    if (source === 'draw' && this.lineBlasts.length) {
      let dir = this.lineBlasts.shift();
      if (!dir) dir = pick(DIR_KEYS, this.rnd);
      ev.push({ t: 'lineblast', card: cardId, i, dir });
      DIRS[dir].forEach(([dr, dc]) => { const y = this.at(card, x.r + dr, x.c + dc); if (y) this.daub(cardId, y.i, 'line', ev); });
    }
    // meteor (only from real balls so they don't snowball)
    if (source === 'draw' && this.meteorChance && this.rnd() < this.meteorChance) this._meteor(ev);
    // Lucky Streak: free abilities earned by bingos go off once this daub has finished
    if (this.streakDue > 0 && !this._inStreak) {
      this._inStreak = true;
      while (this.streakDue > 0) { this.streakDue--; this._freeAbility(ev); }
      this._inStreak = false;
    }
  };

  // A free ability from Lucky Streak: one that needs no aiming, at the player's level (level 1 if not owned)
  Game.prototype._freeAbility = function (ev) {
    const id = pick(Game.STREAK_ABILITIES, this.rnd), lvl = 1; // always level 1 so it can't snowball
    this.stats.streaks++;
    ev.push({ t: 'streak', id });
    if (id === 'wild') sample(this.openCells(), lvl + 1, this.rnd).forEach(x => this.daub(x._card, x.i, 'wild', ev));
    else if (id === 'lightning') {
      const spots = sample(this.openCells(), 2 + lvl, this.rnd);
      this.stats.strikes += spots.length;
      ev.push({ t: 'lightning', hits: spots.map(x => ({ card: x._card, i: x.i })) });
      spots.forEach(x => this.daub(x._card, x.i, 'lightning', ev));
    } else if (id === 'midas') this.midas += 4 + lvl;
    else if (id === 'magnet') { this.magnet = 5; this.magnetMult = Math.max(this.magnetMult || 0, [0, 1, 1.5, 2, 2.5, 3][lvl]); }
  };

  /** Wild Ball perk: the next square tapped is daubed, whatever its number. */
  Game.prototype.useWildBall = function () {
    if (this.over || this.wildBalls <= 0 || this.wildArmed) return false;
    this.wildBalls--; this.wildArmed = true;
    return true;
  };

  Game.prototype._checkJackpot = function (card, ev) {
    if (card.coinTotal > 0 && card.coinGot >= card.coinTotal && !card.jackpot) {
      card.jackpot = true; this.stats.jackpots++;
      ev.push({ t: 'jackpot', card: card.id });
    }
  };

  Game.prototype._lines = function () {
    if (this._lineCache) return this._lineCache;
    const n = this.size, L = [];
    for (let r = 0; r < n; r++) L.push({ id: 'r' + r, cells: Array.from({ length: n }, (_, c) => r * n + c) });
    for (let c = 0; c < n; c++) L.push({ id: 'c' + c, cells: Array.from({ length: n }, (_, r) => r * n + c) });
    L.push({ id: 'd1', cells: Array.from({ length: n }, (_, k) => k * n + k) });
    L.push({ id: 'd2', cells: Array.from({ length: n }, (_, k) => k * n + (n - 1 - k)) });
    // Four corners also count as a bingo.
    L.push({ id: 'x4', cells: [0, n - 1, n * (n - 1), n * n - 1] });
    this._lineCache = L;
    return L;
  };

  // 5-in-a-row windows (Big Board only) that pay a few coins each
  Game.prototype._segments = function () {
    if (this._segCache) return this._segCache;
    const n = this.size, S = [];
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) dirs.forEach(([dr, dc], di) => {
      const er = r + dr * 4, ec = c + dc * 4;
      if (er < 0 || er >= n || ec < 0 || ec >= n) return;
      S.push({ id: r + ':' + c + ':' + di, cells: [0, 1, 2, 3, 4].map(k => (r + dr * k) * n + (c + dc * k)) });
    });
    this._segCache = S;
    return S;
  };

  Game.prototype._checkLines = function (card, x, ev) {
    const R = D.RULES[this.mode];
    const touches = l => l.cells.indexOf(x.i) >= 0;
    this._lines().forEach(l => {
      if (card.lines[l.id] || !touches(l)) return;
      if (l.cells.every(k => card.cells[k].marked)) {
        card.lines[l.id] = true; card.bingos++; this.bingos++;
        const pk = this.perks || {};
        const jack = pk.jackrow && card.jackRow === l.id;
        const pay = Math.round(R.bingo * (jack ? 2 : 1) * (1 + (pk.fortune || 0)));
        this.coins += pay;
        if (pk.streak && this.bingos % pk.streak === 0 && this.stats.streaks + this.streakDue < Game.STREAK_MAX) this.streakDue++;
        if (this.ballsUsed <= 15 && this.mode === 'classic') this.stats.quick15 = 1;
        if (this.ballsUsed <= 10 && this.mode === 'classic') this.stats.quick10 = 1;
        if (this.ballsLeft() === 0) this.stats.lastBall = 1;
        ev.push({ t: 'bingo', card: card.id, line: l.id, cells: l.cells, coins: pay, jack });
      }
    });
    if (this.mode === 'big') this._segments().forEach(s => {
      if (card.segs[s.id] || !touches(s)) return;
      if (s.cells.every(k => card.cells[k].marked)) {
        card.segs[s.id] = true; this.segments++; this.coins += R.segment;
        ev.push({ t: 'segment', card: card.id, coins: R.segment });
      }
    });
    if (!card.blackout && card.cells.every(k => k.marked)) {
      card.blackout = true; this.blackouts++; this.coins += R.blackout;
      if (this.mode === 'classic') this.stats.blackouts++;
      ev.push({ t: 'blackout', card: card.id, coins: R.blackout });
    }
  };

  Game.prototype._detonate = function (card, x, ev, chosen) {
    const b = x.bomb; x.bomb = null;
    if (b.pattern === 'choose' && !chosen) {
      // Bomb level 2: the player picks the blast shape now that it has gone off
      this.pendingBombs.push({ card: card.id, i: x.i, shrapnel: b.shrapnel });
      ev.push({ t: 'bombarmed', card: card.id, i: x.i });
      return;
    }
    if (chosen) b.pattern = chosen;
    this.stats.bombs++;
    let offs;
    if (b.pattern === 'plus') offs = PLUS;
    else if (b.pattern === 'x') offs = CROSS;
    else if (b.pattern === 'all') offs = NEIGH8;
    else offs = sample(NEIGH8, 4, this.rnd);
    const hit = [];
    offs.forEach(([dr, dc]) => { const y = this.at(card, x.r + dr, x.c + dc); if (y) hit.push({ card: card.id, i: y.i }); });
    ev.push({ t: 'bomb', card: card.id, i: x.i, hits: hit });
    hit.forEach(h => this.daub(h.card, h.i, 'bomb', ev));
    if (b.shrapnel) {
      const sp = sample(this.openCells(), b.shrapnel, this.rnd);
      ev.push({ t: 'shrapnel', hits: sp.map(y => ({ card: y._card, i: y.i })) });
      sp.forEach(y => this.daub(y._card, y.i, 'bomb', ev));
    }
  };

  /** Set off the oldest waiting level-2 bomb with the chosen shape ('plus' or 'x'). Returns the events. */
  Game.prototype.detonate = function (pattern) {
    const ev = [];
    const p = this.pendingBombs.shift();
    if (!p) return ev;
    const card = this.cards[p.card];
    this._detonate(card, { r: card.cells[p.i].r, c: card.cells[p.i].c, i: p.i, bomb: { pattern: 'choose', shrapnel: p.shrapnel } }, ev, pattern === 'x' ? 'x' : 'plus');
    return ev;
  };

  Game.prototype._meteor = function (ev) {
    const card = pick(this.cards, this.rnd);
    const x = pick(card.cells, this.rnd);
    this.stats.meteors++;
    if (this.mode === 'classic' && x.free) this.stats.bullseye = 1;
    const hits = [];
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const y = this.at(card, x.r + dr, x.c + dc); if (y && !y.marked) hits.push({ card: card.id, i: y.i });
    }
    ev.push({ t: 'meteor', card: card.id, i: x.i, hits });
    hits.forEach(h => this.daub(h.card, h.i, 'meteor', ev));
  };

  // ---------- abilities ----------
  Game.prototype.canUse = function (id) {
    const t = D.TALENT[id];
    if (!t || !t.tier || !this.talents[id] || this.over) return false;
    if (this.energy < t.tier) return false;
    if (id === 'sleight' && (!this.lastBall || this.sleight > 0)) return false;
    if (id === 'peek' && !this.pool.length) return false;
    return true;
  };

  /**
   * Uses an active talent. params depend on the talent:
   *  bomb: { card }  (level 2 bombs ask for + or X when they go off: see detonate)   line: { blasts: [{card,i,dir}, ...] }   chain: { pairs: [[{card,i},{card,i}], ...] }
   * Returns { ok, ev, ...extra }.
   */
  Game.prototype.use = function (id, params) {
    params = params || {};
    const ev = [];
    if (!this.canUse(id)) return { ok: false, ev };
    const lvl = this.talents[id], t = D.TALENT[id];
    this.energy -= t.tier;
    this.stats.abilities++;
    const out = { ok: true, ev };
    ev.push({ t: 'ability', id });
    switch (id) {
      case 'peek': {
        const k = Math.min(lvl, this.pool.length);
        out.peek = this.pool.slice(-k).reverse();
        this.peekShown = out.peek.slice();
        this.buryLeft = 1;
        break;
      }
      case 'wild': {
        const k = lvl + 1; // 2,3,4,5,6
        const spots = sample(this.openCells(), k, this.rnd);
        spots.forEach(x => this.daub(x._card, x.i, 'wild', ev));
        break;
      }
      case 'midas': this.midas += 4 + lvl; break;
      case 'magnet': this.magnet = 5; this.magnetMult = [0, 1, 1.5, 2, 2.5, 3][lvl]; break;
      case 'sleight': {
        this.sleight = lvl >= 5 ? 2 : 1;
        const refund = [0, 0, 0.2, 0.35, 0.5, 0.2][lvl];
        if (refund && this.rnd() < refund) { this.energy += t.tier; out.refund = true; ev.push({ t: 'refund', id }); }
        break;
      }
      case 'lightning': {
        const k = 2 + lvl;
        const spots = sample(this.openCells(), k, this.rnd);
        this.stats.strikes += spots.length;
        ev.push({ t: 'lightning', hits: spots.map(x => ({ card: x._card, i: x.i })) });
        spots.forEach(x => this.daub(x._card, x.i, 'lightning', ev));
        break;
      }
      case 'line': {
        // Goes off now on squares the player picks: L1 1 each side (random way), L2 you pick the way,
        // L3 2 each side, L4 two blasts (1 each side), L5 two blasts (2 each side).
        const L = Game.LINE_LEVELS[lvl], shots = L.shots, reach = L.reach;
        (params.blasts || []).slice(0, shots).forEach(b => {
          const card = this.cards[b.card], x = card && card.cells[b.i];
          if (!x) return;
          const dir = !L.choose || DIR_KEYS.indexOf(b.dir) < 0 ? pick(DIR_KEYS, this.rnd) : b.dir;
          ev.push({ t: 'lineblast', card: card.id, i: x.i, dir });
          if (L.self !== false) this.daub(card.id, x.i, 'line', ev);
          DIRS[dir].forEach(([dr, dc]) => {
            for (let k = 1; k <= reach; k++) { const y = this.at(card, x.r + dr * k, x.c + dc * k); if (y) this.daub(card.id, y.i, 'line', ev); }
          });
        });
        break;
      }
      case 'chain': {
        (params.pairs || []).slice(0, lvl).forEach(([p, q]) => {
          const a = this.cell(p.card, p.i), b = this.cell(q.card, q.i);
          if (!a || !b || a.marked || b.marked || a === b) return;
          const id2 = (this._links = (this._links || 0) + 1);
          a.link = id2; a.linkTo = { card: q.card, i: q.i };
          b.link = id2; b.linkTo = { card: p.card, i: p.i };
          ev.push({ t: 'link', a: p, b: q, id: id2 });
        });
        break;
      }
      case 'bomb': {
        const card = this.cards[params.card || 0];
        const pattern = lvl === 1 ? 'rand' : lvl === 2 ? 'choose' : 'all';
        const shrapnel = [0, 0, 0, 1, 2, 4][lvl];
        const fuse = this.ballsUsed + BOMB_FUSE;
        const spots = sample(card.cells.filter(x => !x.marked && !x.bomb), Game.BOMBS_PER_USE, this.rnd);
        spots.forEach(x => { x.bomb = { pattern, shrapnel, fuse }; ev.push({ t: 'bombset', card: card.id, i: x.i }); });
        break;
      }
    }
    return out;
  };

  /** Peek: send one of the peeked balls to the bottom of the pile. */
  Game.prototype.bury = function (num) {
    if (!this.buryLeft) return false;
    const k = this.pool.indexOf(num);
    if (k < 0 || this.peekShown.indexOf(num) < 0) return false;
    this.pool.splice(k, 1);
    this.pool.unshift(num); // pool is drawn from the end, so index 0 is the bottom
    this.buryLeft--;
    this.peekShown = this.peekShown.filter(n => n !== num);
    return true;
  };

  /** Ends the game and returns a summary. */
  Game.prototype.finish = function () {
    if (this.redrawChoice) this.randomRedraw();
    while (this.pendingBombs && this.pendingBombs.length) this.detonate('plus');
    this.over = true;
    if (this.cardCount === 4 && this.cards.every(c => c.bingos > 0)) this.stats.fullHouses = 1;
    return {
      mode: this.mode, cards: this.cardCount, bingos: this.bingos, coins: this.coins, blackouts: this.blackouts,
      segments: this.segments, missed: this.missed(), stats: this.stats, ballsUsed: this.ballsUsed,
    };
  };

  // ---------- save / restore ----------
  Game.prototype.toJSON = function () {
    const o = {};
    Object.keys(this).forEach(k => { if (k !== 'rnd' && k[0] !== '_') o[k] = this[k]; });
    return o;
  };
  Game.restore = function (o, rnd) {
    const g = new Game();
    Object.assign(g, o);
    g.rnd = rnd || Math.random;
    g.pendingBombs = g.pendingBombs || [];
    return g;
  };

  Game.DIR_KEYS = DIR_KEYS;
  Game.BOMBS_PER_USE = 1;
  Game.STREAK_ABILITIES = ['wild', 'lightning', 'midas', 'magnet'];
  Game.STREAK_MAX = 2;
  Game.ENERGY_BOOST = [0, 0.45, 0.30, 0.15, 0]; // by number of active abilities taken into the game
  Game.SLEIGHT_CHANCE = [0, 0.40, 0.55, 0.70, 0.85, 1]; // Sleight of Hand: chance a Redraw lets you choose // Lucky Streak goes off at most this many times a game
  // Line Blast per level: blasts per use, squares each side, whether the player picks the direction
  Game.LINE_LEVELS = [null,
    { shots: 1, reach: 1, choose: false, self: false }, { shots: 1, reach: 2, choose: false, self: false },
    { shots: 1, reach: 3, choose: false, self: false }, { shots: 2, reach: 2, choose: false, self: false },
    { shots: 2, reach: 3, choose: false, self: false }];
  const api = { Game, shuffle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UBEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
