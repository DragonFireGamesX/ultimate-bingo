// Ultimate Bingo: all the tunable numbers live here.
(function (root) {
  'use strict';

  const RULES = {
    classic: { size: 5, maxNum: 99, balls: 55, coinSquare: 10, bingo: 50, blackout: 500 },
    big:     { size: 13, maxNum: 350, balls: 235, coinSquare: 25, bingo: 2000, blackout: 10000, segment: 3 },
    coinSquaresPerCard: 3,        // doubled to 6 when Lucky Purse triggers on a card
    energyPerHit: 5,              // Big Board and 4 cards; fewer cards charge faster (energyPerHitFor)
    maxActive: 4,                 // active talents you can take into one game              // 20 natural hits = full bar
    dailyCoins: 100,
    levelUpCoins: (lvl) => 50 + 10 * lvl,
  };

  // Energy per daubed number: fewer cards means fewer hits, so each hit charges more.
  function energyPerHitFor(mode, cards) {
    if (mode === 'big') return RULES.energyPerHit;
    return cards >= 4 ? 5 : cards === 2 ? 7 : 10;
  }

  // From level 100 and level 200 the draws shrink so higher players slow down.
  function ballsFor(mode, level) {
    if (mode === 'big') return level >= 200 ? 202 : level >= 100 ? 220 : 235;
    return level >= 200 ? 45 : level >= 100 ? 50 : 55;
  }

  // ---------- Levels: 3 games -> level 2, then the next prime number of wins per level ----------
  const PRIMES = [];
  (function () {
    const lim = 20000, sieve = new Uint8Array(lim);
    for (let i = 2; i < lim; i++) if (!sieve[i]) { PRIMES.push(i); for (let j = i * i; j < lim; j += i) sieve[j] = 1; }
  })();
  // wins needed to go from `level` to level+1 (for level >= 2)
  function winsForLevel(level) { return PRIMES[Math.min(PRIMES.length - 1, level - 2)]; }

  // ---------- Talents ----------
  // tier: energy needed (and spent) to use it. 0 = passive.
  const TALENTS = [
    { row: 'coin', id: 'purse', name: 'Lucky Purse', icon: '👛', tier: 0,
      levels: ['Every card gets 4 coin squares instead of 3', '5 coin squares per card', '6 coin squares per card', '7 coin squares per card', '8 coin squares per card'] },
    { row: 'coin', id: 'magnet', name: 'Coin Magnet', icon: '🧲', tier: 75,
      levels: ['For the next 5 draws, each draw pulls in a coin square anywhere on your cards and pays it double (the square stays open)', 'Pulled coins pay x2.5', 'Pulled coins pay x3', 'Pulled coins pay x3.5', 'Pulled coins pay x4'] },
    { row: 'coin', id: 'golden', name: 'Golden Ball', icon: '🌟', tier: 0,
      levels: ['One golden square on every card pays 50 coins', 'Golden square pays 100', 'Golden square pays 150', 'Golden square pays 200', 'Golden square pays 250'] },
    { row: 'coin', id: 'patience', name: 'Patience Pays', icon: '⏳', tier: 0,
      levels: ['Each draw while your meter is full adds 2 coin squares to random open squares', 'Adds 3 coin squares', 'Adds 4 coin squares', 'Adds 5 coin squares', 'Adds 6 coin squares'] },
    { row: 'coin', id: 'midas', name: 'Midas Touch', icon: '👑', tier: 50,
      levels: ['Your next 5 daubs each pay a coin square', 'Next 6 daubs pay coins', 'Next 7 daubs pay coins', 'Next 8 daubs pay coins', 'Next 9 daubs pay coins'] },

    { row: 'manip', id: 'extra', name: 'Extra Balls', icon: '➕', tier: 0,
      levels: ['+1 ball every game (+5 on the Big Board)', '+2 balls (+10 on the Big Board)', '+3 balls (+15 on the Big Board)', '+4 balls (+20 on the Big Board)', '+5 balls (+25 on the Big Board)'] },
    { row: 'manip', id: 'peek', name: 'Peek', icon: '👀', tier: 50,
      levels: ['See the next ball, and send it to the bottom of the pile if you don\'t want it', 'See the next 2 balls and send one to the bottom', 'See the next 3 balls and send one to the bottom', 'See the next 4 balls and send one to the bottom', 'See the next 5 balls and send one to the bottom'] },
    { row: 'manip', id: 'wild', name: 'Wild Daub', icon: '🎯', tier: 50,
      levels: ['Daubs 2 random open squares across your cards', 'Daubs 3 squares', 'Daubs 4 squares', 'Daubs 5 squares', 'Daubs 6 squares'] },
    { row: 'manip', id: 'redraw', name: 'Redraw', icon: '🔁', tier: 0,
      levels: ['If a ball hits nothing, a free ball comes out from the unused ones (once a game, 3 times on the Big Board)', 'Once, plus a 50% chance of a second redraw (all x3 on the Big Board)', '2 redraws a game (6 on the Big Board)', '2 redraws, plus a 50% chance of a third (all x3 on the Big Board)', '3 redraws a game (9 on the Big Board)'] },
    { row: 'manip', id: 'sleight', name: 'Sleight of Hand', icon: '🃏', tier: 0, needs: 'redraw',
      levels: ['When Redraw goes off, 40% of the time you choose: tap any open number on your cards, or take a random ball. A number you pick may still be waiting in the stack, and then that ball is wasted', 'You choose on 55% of Redraws', 'You choose on 70% of Redraws', 'You choose on 85% of Redraws', 'You choose on every Redraw'] },

    { row: 'destroy', id: 'bomb', name: 'Bomb', icon: '💣', tier: 100,
      levels: ['Plants a bomb on a card you pick. When it is daubed, or after 6 draws, it blasts 4 random squares around it', 'When a bomb goes off, you pick the blast: + shape or X shape', 'Blasts all 8 squares around it, plus shrapnel hits 1 random square', 'All 8, plus shrapnel hits 2 random squares', 'All 8, plus shrapnel hits 4 random squares'] },
    { row: 'destroy', id: 'lightning', name: 'Lightning Storm', icon: '⚡', tier: 100,
      levels: ['3 lightning strikes on random squares across your cards', '4 strikes', '5 strikes', '6 strikes', '7 strikes'] },
    { row: 'destroy', id: 'line', name: 'Line Blast', icon: '💥', tier: 75,
      levels: ['Pick a square: the square on each side of it, in a random line, is daubed', '2 squares each side', '3 squares each side', 'Two blasts, 2 squares each side', 'Two blasts, 3 squares each side'] },
    { row: 'destroy', id: 'chain', name: 'Chain Reaction', icon: '🔗', tier: 75,
      levels: ['Link 1 pair of numbers: when one is daubed so is the other', 'Link 2 pairs', 'Link 3 pairs', 'Link 4 pairs', 'Link 5 pairs'] },
    { row: 'destroy', id: 'meteor', name: 'Meteor', icon: '☄️', tier: 0,
      levels: ['0.5% chance per daubed number that a meteor smashes everything within 2 squares', '0.75% chance', '1% chance', '1.25% chance', '1.5% chance'] },
  ];
  const ROWS = [
    { id: 'coin', name: 'Coin Master', color: '#ffc531' },
    { id: 'manip', name: 'Manipulator', color: '#31d1ff' },
    { id: 'destroy', name: 'Destroyer', color: '#ff4d6d' },
  ];
  const TALENT = {}; TALENTS.forEach(t => TALENT[t.id] = t);
  // Each talent level bought makes the next one 6% dearer (any talent).
  function talentCost(purchased) { return Math.round(100 * Math.pow(1.09, purchased) / 5) * 5; }

  // ---------- Skins ----------
  // Every skin you own goes into your pool; each card gets a random skin from the pool at the start of a game.
  //   frame: card background gradient   deco: emoji sprinkled on the card frame   hdr: B-I-N-G-O letter colours
  //   cell / ink: square and number colours   daub: marker colour   icon: what a daubed square shows   free: centre square
  //   style: 'round' (default) | 'vintage' (printed paper card, ink-dot daubs)
  const H = { rainbow: ['#ff2d87', '#ff8a00', '#1fbf4a', '#13a3ff', '#8a3dff'] };
  const SKINS = [
    { id: 'candy', name: 'Candy Pop', cat: 'Classic', price: 0, frame: ['#ffffff', '#ffe3f3'], deco: ['🍬', '⭐'], hdr: H.rainbow, cell: '#fff3fb', ink: '#4a1475', daub: '#ff2d87', icon: '⭐', free: '⭐' },
    { id: 'vred', name: 'Vintage Red', cat: 'Classic', price: 250, style: 'vintage', frame: ['#fbf3e4', '#f3e6cc'], hdr: ['#d62b2b'], cell: 'transparent', ink: '#d62b2b', daub: 'rgba(30,60,200,.55)', icon: '', free: '✕' },
    { id: 'ocean', name: 'Under the Sea', cat: 'Nature', price: 400, frame: ['#13b5c9', '#0b3c8c'], deco: ['🐠', '🐚', '🫧', '🐙'], hdr: ['#00a6e0', '#21d4b4', '#ffb703', '#ff6b6b', '#6a4cff'], cell: '#e9fbff', ink: '#0b3c8c', daub: '#00a6e0', icon: '🐠', free: '🐙' },
    { id: 'donut', name: 'Donut Shop', cat: 'Food', price: 600, frame: ['#ffd6e8', '#ffb3d1'], deco: ['🍩', '🧁', '🍪'], hdr: ['#ff6fae', '#c97b4a', '#ffd166', '#7bdff2', '#b388eb'], cell: '#fffaf3', ink: '#8a3b12', daub: '#ff8fc1', icon: '🍩', free: '🧁' },
    { id: 'vblue', name: 'Gold Medal Blue', cat: 'Classic', price: 800, style: 'vintage', frame: ['#f7f4ea', '#ebe6d6'], hdr: ['#1d4fa8'], cell: 'transparent', ink: '#1d4fa8', daub: 'rgba(220,40,40,.5)', icon: '', free: '★' },
    { id: 'hearts', name: 'Sweet Hearts', cat: 'Events', price: 1000, frame: ['#ff9ec4', '#ff4f8b'], deco: ['💖', '💌', '🌹'], hdr: ['#ff2d6f', '#ff6fa3', '#d6246f', '#ff8fb8', '#b0185a'], cell: '#fff0f5', ink: '#b0185a', daub: '#ff4fa3', icon: '💖', free: '💌' },
    { id: 'fruit', name: 'Fruit Machine', cat: 'Food', price: 1250, frame: ['#ffe14d', '#ff9a1f'], deco: ['🍒', '🍋', '🍉', '🍇'], hdr: ['#e63946', '#ffb703', '#2a9d8f', '#8338ec', '#fb5607'], cell: '#fffdf0', ink: '#7a2e00', daub: '#e63946', icon: '🍒', free: '🍉' },
    { id: 'footy', name: 'Aussie Rules', cat: 'Sports', price: 1500, frame: ['#2f9e44', '#1b5e20'], deco: ['🏉', '🏟️', '📣'], hdr: ['#ffd60a', '#003566', '#ffd60a', '#003566', '#ffd60a'], cell: '#f3fff2', ink: '#14532d', daub: '#f59f00', icon: '🏉', free: '🏟️' },
    { id: 'soccer', name: 'Soccer Stars', cat: 'Sports', price: 1750, frame: ['#43a047', '#1e5f21'], deco: ['⚽', '🥅', '👟'], hdr: ['#111', '#fff', '#111', '#fff', '#111'], cell: '#ffffff', ink: '#1e3a1e', daub: '#1e88e5', icon: '⚽', free: '🥅' },
    { id: 'xmas', name: 'Christmas', cat: 'Events', price: 2000, frame: ['#c62828', '#7f0000'], deco: ['🎄', '🎁', '❄️', '🔔'], hdr: ['#1b8a3a', '#e53935', '#1b8a3a', '#e53935', '#1b8a3a'], cell: '#fffdf7', ink: '#7f0000', daub: '#1b8a3a', icon: '🎄', free: '🎅' },
    { id: 'halloween', name: 'Halloween', cat: 'Events', price: 2000, frame: ['#3d1a5b', '#1a0b2e'], deco: ['🦇', '👻', '🕸️', '🍬'], hdr: ['#ff7a00', '#7b2cbf', '#ff7a00', '#7b2cbf', '#ff7a00'], cell: '#2b1640', ink: '#ffb347', daub: '#ff7a00', icon: '🎃', free: '👻' },
    { id: 'easter', name: 'Easter', cat: 'Events', price: 2000, frame: ['#c7f0db', '#ffe5f1'], deco: ['🐣', '🌷', '🐰', '🥚'], hdr: ['#ff9ecb', '#9be7c4', '#ffe066', '#a5c8ff', '#d7b4ff'], cell: '#ffffff', ink: '#6a3d9a', daub: '#b993ff', icon: '🥚', free: '🐰' },
    { id: 'racing', name: 'Race Day', cat: 'Cars', price: 2500, frame: ['#2b2b2b', '#111111'], deco: ['🏁', '🏎️', '🏆'], hdr: ['#e10600', '#fff', '#e10600', '#fff', '#e10600'], cell: '#f5f5f5', ink: '#111', daub: '#e10600', icon: '🏎️', free: '🏁', checker: true },
    { id: 'hoops', name: 'Hoops', cat: 'Sports', price: 3000, frame: ['#ff8c1a', '#b34700'], deco: ['🏀', '⛹️', '🔥'], hdr: ['#1a1a1a', '#ff8c1a', '#1a1a1a', '#ff8c1a', '#1a1a1a'], cell: '#fff6ec', ink: '#7a2e00', daub: '#ff7a00', icon: '🏀', free: '🏆' },
    { id: 'cricket', name: 'Summer Cricket', cat: 'Sports', price: 3500, frame: ['#8bc34a', '#33691e'], deco: ['🏏', '☀️', '🧢'], hdr: ['#1565c0', '#ffd600', '#1565c0', '#ffd600', '#1565c0'], cell: '#fffff5', ink: '#1b3a0a', daub: '#c62828', icon: '🏏', free: '🏆' },
    { id: 'tennis', name: 'Grand Slam', cat: 'Sports', price: 4000, frame: ['#1e88e5', '#0d47a1'], deco: ['🎾', '🏆'], hdr: ['#c6ff00', '#fff', '#c6ff00', '#fff', '#c6ff00'], cell: '#f3f9ff', ink: '#0d47a1', daub: '#9ccc00', icon: '🎾', free: '🏆' },
    { id: 'vgreen', name: 'Retro Green', cat: 'Classic', price: 4500, style: 'vintage', frame: ['#e9f7d8', '#d4efb4'], hdr: ['#0f6b52'], cell: 'transparent', ink: '#0f6b52', daub: 'rgba(200,30,60,.5)', icon: '', free: '✿' },
    { id: 'birthday', name: 'Birthday Bash', cat: 'Events', price: 5000, frame: ['#7c4dff', '#ff4fa3'], deco: ['🎈', '🎉', '🎁'], hdr: H.rainbow, cell: '#fff', ink: '#5a1a8a', daub: '#ff4fa3', icon: '🎂', free: '🎈' },
    { id: 'newyear', name: "New Year's Eve", cat: 'Events', price: 6000, frame: ['#1a1a40', '#000014'], deco: ['🎆', '✨', '🥂'], hdr: ['#ffd700', '#c0c0c0', '#ffd700', '#c0c0c0', '#ffd700'], cell: '#1f1f4d', ink: '#ffe9a8', daub: '#ffd700', icon: '🎆', free: '🥂' },
    { id: 'clover', name: 'Lucky Clover', cat: 'Events', price: 7000, frame: ['#3ecf6a', '#127a3a'], deco: ['🍀', '🌈', '🪙'], hdr: ['#ffd700', '#127a3a', '#ffd700', '#127a3a', '#ffd700'], cell: '#f2fff5', ink: '#0b5a2a', daub: '#1fbf4a', icon: '🍀', free: '🌈' },
    { id: 'trucks', name: 'Monster Trucks', cat: 'Cars', price: 8000, frame: ['#5d4037', '#2b1a12'], deco: ['🛻', '🔥', '💥'], hdr: ['#ffeb3b', '#ff5722', '#ffeb3b', '#ff5722', '#ffeb3b'], cell: '#fff8e1', ink: '#3e2723', daub: '#ff5722', icon: '🛻', free: '🔥' },
    { id: 'beach', name: 'Beach Day', cat: 'Nature', price: 9000, frame: ['#4fc3f7', '#ffe082'], deco: ['🏖️', '🌴', '🐚', '☀️'], hdr: ['#ff7043', '#29b6f6', '#ffca28', '#26a69a', '#ec407a'], cell: '#fffdf5', ink: '#01579b', daub: '#ff7043', icon: '🏖️', free: '☀️' },
    { id: 'jungle', name: 'Jungle Safari', cat: 'Nature', price: 10000, frame: ['#388e3c', '#1b3d1e'], deco: ['🌿', '🐒', '🦜', '🐘'], hdr: ['#fbc02d', '#8d6e63', '#fbc02d', '#8d6e63', '#fbc02d'], cell: '#fbfbe9', ink: '#33441a', daub: '#f57f17', icon: '🦁', free: '🐘' },
    { id: 'space', name: 'Outer Space', cat: 'Nature', price: 11000, frame: ['#1a0b4a', '#050018'], deco: ['🪐', '⭐', '☄️', '🌙'], hdr: ['#7c4dff', '#00e5ff', '#ff4081', '#ffd740', '#69f0ae'], cell: '#1d1450', ink: '#e8d9ff', daub: '#7c4dff', icon: '🚀', free: '🪐' },
    { id: 'winter', name: 'Winter Wonderland', cat: 'Nature', price: 12000, frame: ['#b3e5fc', '#e1f5fe'], deco: ['❄️', '⛄', '🧣'], hdr: ['#4fc3f7', '#81d4fa', '#29b6f6', '#4fc3f7', '#0288d1'], cell: '#ffffff', ink: '#01579b', daub: '#4fc3f7', icon: '⛄', free: '❄️' },
    { id: 'pizza', name: 'Pizza Party', cat: 'Food', price: 13000, frame: ['#ffb74d', '#e65100'], deco: ['🍕', '🧀', '🍅'], hdr: ['#c62828', '#2e7d32', '#fff', '#2e7d32', '#c62828'], cell: '#fff8ec', ink: '#7a2e00', daub: '#c62828', icon: '🍕', free: '🧀' },
    { id: 'disco', name: 'Disco Fever', cat: 'Events', price: 14000, frame: ['#e040fb', '#311b92'], deco: ['🪩', '🕺', '💃', '✨'], hdr: H.rainbow, cell: '#2a1450', ink: '#ffe0ff', daub: '#e040fb', icon: '🪩', free: '🕺' },
    { id: 'neon', name: 'Neon Nights', cat: 'Classic', price: 15000, frame: ['#302b63', '#0f0c29'], deco: ['✦'], hdr: ['#ff00e6', '#7df9ff', '#39ff14', '#ffe600', '#ff00e6'], cell: '#251f5a', ink: '#7df9ff', daub: '#ff00e6', icon: '◆', free: '★' },
    { id: 'arcade', name: 'Pixel Arcade', cat: 'Events', price: 16000, frame: ['#101040', '#000010'], deco: ['👾', '🕹️', '⭐'], hdr: ['#39ff14', '#ff2079', '#ffe600', '#00e5ff', '#ff2079'], cell: '#16164a', ink: '#39ff14', daub: '#ff2079', icon: '👾', free: '🕹️', pixel: true },
    { id: 'pets', name: 'Puppy Love', cat: 'Nature', price: 17500, frame: ['#ffcc80', '#ff8a65'], deco: ['🐾', '🦴', '🐶'], hdr: ['#8d6e63', '#ff7043', '#8d6e63', '#ff7043', '#8d6e63'], cell: '#fffaf3', ink: '#5d4037', daub: '#ff7043', icon: '🐶', free: '🦴' },
    { id: 'farm', name: 'Farmyard', cat: 'Nature', price: 19000, frame: ['#aed581', '#ffcc80'], deco: ['🌻', '🐔', '🚜'], hdr: ['#d32f2f', '#fbc02d', '#388e3c', '#d32f2f', '#fbc02d'], cell: '#fffdf2', ink: '#5d4037', daub: '#d32f2f', icon: '🐄', free: '🚜' },
    { id: 'rock', name: 'Rock Concert', cat: 'Events', price: 20000, frame: ['#212121', '#000'], deco: ['🎸', '🎵', '🤘', '⚡'], hdr: ['#ff1744', '#fff', '#ff1744', '#fff', '#ff1744'], cell: '#1c1c1c', ink: '#f5f5f5', daub: '#ff1744', icon: '🎸', free: '🎤' },
    { id: 'royal', name: 'Royal Gold', cat: 'Luxury', price: 22500, frame: ['#3a1c71', '#d76d77'], deco: ['👑', '💰'], hdr: ['#ffd86b', '#ffc531', '#ffd86b', '#ffc531', '#ffd86b'], cell: '#3c2268', ink: '#ffd86b', daub: '#ffc531', icon: '👑', free: '💰' },
    { id: 'diamond', name: 'Diamond Deluxe', cat: 'Luxury', price: 25000, frame: ['#6dd5ed', '#141e30'], deco: ['💎', '✨'], hdr: ['#9ff3ff', '#e6faff', '#9ff3ff', '#e6faff', '#9ff3ff'], cell: '#18283f', ink: '#e6faff', daub: '#4dd0e1', icon: '💎', free: '💍' },
    { id: 'rainbow', name: 'Rainbow Rush', cat: 'Luxury', price: 30000, frame: ['#ff0080', '#7928ca'], deco: ['🌈', '🦄', '✨'], hdr: H.rainbow, cell: '#ffffff', ink: '#5a1a8a', daub: 'rainbow', icon: '🦄', free: '🌈' },
    { id: 'final', name: 'Grand Final', cat: 'Sports', price: 40000, frame: ['#ffd700', '#b8860b'], deco: ['🏆', '🎊', '🥇'], hdr: ['#111', '#ffd700', '#111', '#ffd700', '#111'], cell: '#fffbe6', ink: '#5a4000', daub: '#ffb300', icon: '🏆', free: '🥇' },
  ];
  // Level reward skins: can't be bought, you get each one when you reach its level (see MILESTONES).
  SKINS.push(
    { id: 'm10', name: 'Bronze Star', cat: 'Level rewards', level: 10, frame: ['#e0a46b', '#8c5a2b'], deco: ['🥉', '⭐'], hdr: ['#7a4a1d', '#c98a4b', '#7a4a1d', '#c98a4b', '#7a4a1d'], cell: '#fff6ec', ink: '#6b3d12', daub: '#cd7f32', icon: '⭐', free: '🥉' },
    { id: 'm20', name: 'Silver Lining', cat: 'Level rewards', level: 20, frame: ['#e9edf3', '#9aa5b5'], deco: ['🥈', '☁️'], hdr: ['#5b6577', '#8f9bb0', '#5b6577', '#8f9bb0', '#5b6577'], cell: '#ffffff', ink: '#3b4455', daub: '#8f9bb0', icon: '✦', free: '🥈' },
    { id: 'm30', name: 'Golden Hour', cat: 'Level rewards', level: 30, frame: ['#ffd86b', '#ff8a00'], deco: ['🥇', '🌅'], hdr: ['#b35c00', '#ffb300', '#b35c00', '#ffb300', '#b35c00'], cell: '#fffbe9', ink: '#7a3d00', daub: '#ffb300', icon: '🌅', free: '🥇' },
    { id: 'm40', name: 'Emerald City', cat: 'Level rewards', level: 40, frame: ['#2ecc71', '#0b5d32'], deco: ['💚', '✨'], hdr: ['#0b5d32', '#2ecc71', '#0b5d32', '#2ecc71', '#0b5d32'], cell: '#f0fff6', ink: '#0b5d32', daub: '#16a35a', icon: '💚', free: '🏰' },
    { id: 'm50', name: 'Ruby Jubilee', cat: 'Level rewards', level: 50, frame: ['#ff4d6d', '#7a0019'], deco: ['❤️', '🎖️'], hdr: ['#7a0019', '#ff4d6d', '#7a0019', '#ff4d6d', '#7a0019'], cell: '#fff1f3', ink: '#7a0019', daub: '#e0103a', icon: '❤️', free: '🎖️' },
    { id: 'm60', name: 'Sapphire Sky', cat: 'Level rewards', level: 60, frame: ['#4facfe', '#0a2a8a'], deco: ['💙', '🌠'], hdr: ['#0a2a8a', '#4facfe', '#0a2a8a', '#4facfe', '#0a2a8a'], cell: '#eef6ff', ink: '#0a2a8a', daub: '#2f6dff', icon: '💙', free: '🌠' },
    { id: 'm70', name: 'Lucky Sevens', cat: 'Level rewards', level: 70, frame: ['#d4145a', '#fbb03b'], deco: ['7️⃣', '🎰', '🍀'], hdr: ['#fff', '#ffe066', '#fff', '#ffe066', '#fff'], cell: '#fffaf0', ink: '#8a0b3c', daub: '#d4145a', icon: '7', free: '🎰' },
    { id: 'm80', name: 'Platinum', cat: 'Level rewards', level: 80, frame: ['#f5f7fa', '#b8c6db'], deco: ['💿', '✨'], hdr: ['#4b5d78', '#9fb3cf', '#4b5d78', '#9fb3cf', '#4b5d78'], cell: '#ffffff', ink: '#2c3a52', daub: '#7d93b5', icon: '◆', free: '💿' },
    { id: 'm90', name: 'Cosmic Crown', cat: 'Level rewards', level: 90, frame: ['#3a0ca3', '#7209b7'], deco: ['👑', '🌌', '⭐'], hdr: ['#ffd60a', '#f72585', '#ffd60a', '#f72585', '#ffd60a'], cell: '#24104d', ink: '#ffe9a8', daub: '#f72585', icon: '👑', free: '🌌' },
    { id: 'm100', name: 'Bingo Legend', cat: 'Level rewards', level: 100, legend: true, frame: ['#ffd700', '#ff2d87'], deco: ['👑', '💎', '🏆', '✨'], hdr: H.rainbow, cell: '#fffdf2', ink: '#5a1a8a', daub: 'rainbow', icon: '👑', free: '🏆' },
  );
  const SKIN = {}; SKINS.forEach(s => SKIN[s.id] = s);

  // ---------- Level rewards: a new perk, a coin bundle and a skin every 10 levels ----------
  const MILESTONES = [
    { level: 10, id: 'lucky', name: 'Lucky Start', icon: '🍀', desc: 'Every card starts with 1 random square already daubed (5 on the Big Board)' },
    { level: 20, id: 'gilded', name: 'Gilded Ball', icon: '✨', desc: 'Once a game a ball turns gold: it daubs its number and the squares either side of it' },
    { level: 30, id: 'second', name: 'Second Chance', icon: '🎱', desc: '+1 bonus ball every game (+5 on the Big Board)' },
    { level: 40, id: 'jackrow', name: 'Jackpot Row', icon: '💰', desc: 'One row on every card is a jackpot row: a bingo on it pays double coins' },
    { level: 50, id: 'head', name: 'Head Start', icon: '🚀', desc: 'Every game starts with your energy meter half full' },
    { level: 60, id: 'wildball', name: 'Wild Ball', icon: '🔮', desc: 'Once a game, tap Wild Ball and daub any number you like' },
    { level: 70, id: 'fortune', name: 'Fortune', icon: '🍀', desc: 'Bingos pay 25% more coins, and the Coin Pusher bonus comes up more often' },
    { level: 80, id: 'double', name: 'Double Daub', icon: '✌️', desc: 'Each of the first 3 balls also daubs a random open square' },
    { level: 90, id: 'streak', name: 'Lucky Streak', icon: '🔥', desc: 'Your 3rd and 6th bingos in a game each set off a free ability (Wild Daub, Lightning, Midas or Magnet)' },
    { level: 100, id: 'legend', name: 'Bingo Legend', icon: '👑', desc: 'Lucky Start, Gilded Ball and Second Chance all double, plus a crown on the leaderboard' },
  ];
  MILESTONES.forEach(m => { m.coins = m.level * 100; m.skin = 'm' + m.level; });
  /** The perks a player of this level gets in every game. */
  function perksFor(level) {
    const has = l => (level || 0) >= l, L = has(100) ? 2 : 1;
    return {
      lucky: has(10) ? L : 0, gilded: has(20) ? L : 0, second: has(30) ? L : 0, jackrow: has(40), head: has(50) ? 50 : 0,
      wildball: has(60) ? 1 : 0, fortune: has(70) ? 0.25 : 0, double: has(80) ? 3 : 0, streak: has(90) ? 3 : 0,
    };
  }

  // ---------- Achievements (100) ----------
  // stat: the counter in profile.stats that is compared with `goal`.
  const ACH = [];
  function a(id, name, desc, stat, goal, reward) { ACH.push({ id, name, desc, stat, goal, reward }); }
  const fmt = n => n.toLocaleString('en-AU');
  [[1, 'First Steps', 25], [5, 'Getting Started', 50], [10, 'Regular', 75], [25, 'Bingo Buff', 150], [50, 'Hall Hero', 250],
   [100, 'Centurion', 500], [250, 'Bingo Addict', 1000], [500, 'Unstoppable', 2000], [1000, 'Legend of the Hall', 4000], [2500, 'Eternal Dauber', 10000]]
    .forEach(([g, n, r], i) => a('games' + g, n, `Play ${fmt(g)} game${g > 1 ? 's' : ''}`, 'games', g, r));
  [[1, 'BINGO!', 50], [10, 'On a Roll', 100], [25, 'Line Collector', 200], [50, 'Bingo Machine', 300], [100, 'Hundred Club', 500],
   [250, 'Line Master', 1000], [500, 'Bingo Royalty', 2000], [1000, 'Thousand Lines', 4000], [2500, 'Bingo Overlord', 8000], [5000, 'Bingo Deity', 15000]]
    .forEach(([g, n, r]) => a('bingos' + g, n, `Get ${fmt(g)} bingo${g > 1 ? 's' : ''}`, 'bingos', g, r));
  [[500, 'Pocket Money', 50], [1000, 'Piggy Bank', 100], [2500, 'Coin Purse', 150], [5000, 'Treasure Chest', 250], [10000, 'Money Bags', 500],
   [25000, 'High Roller', 1000], [50000, 'Tycoon', 2000], [100000, 'Millionaire in Training', 4000], [250000, 'Coin Dragon', 8000], [1000000, 'Midas Himself', 20000]]
    .forEach(([g, n, r]) => a('coins' + g, n, `Earn ${fmt(g)} coins in total`, 'coinsEarned', g, r));
  [[2, 'Level Up!', 50], [5, 'Rising Star', 100], [10, 'Double Digits', 250], [15, 'Seasoned', 400], [20, 'Veteran', 600],
   [30, 'Expert', 1000], [40, 'Elite', 1500], [50, 'Half Century', 2500], [75, 'Grand Master', 5000], [100, 'Level 100 Legend', 10000]]
    .forEach(([g, n, r]) => a('level' + g, n, `Reach level ${g}`, 'level', g, r));
  [[10, 'Shiny!', 50], [50, 'Coin Spotter', 150], [100, 'Coin Hunter', 300], [250, 'Coin Collector', 600], [500, 'Coin Hoarder', 1200], [1000, 'Coin Vacuum', 2500]]
    .forEach(([g, n, r]) => a('coinsq' + g, n, `Collect ${fmt(g)} coin squares`, 'coinSquares', g, r));
  [[1, 'Golden Moment', 100], [10, 'Gold Rush', 300], [50, 'Gold Digger', 1000], [100, 'Golden Legend', 2500]]
    .forEach(([g, n, r]) => a('golden' + g, n, `Hit ${g} golden square${g > 1 ? 's' : ''}`, 'goldenHits', g, r));
  [[1, 'Blackout!', 500], [5, 'Lights Out', 1500], [25, 'Total Eclipse', 5000]]
    .forEach(([g, n, r]) => a('blackout' + g, n, `Fill an entire 5x5 card ${g} time${g > 1 ? 's' : ''}`, 'blackouts', g, r));
  [[1, 'Big Thinker', 100], [10, 'Big Board Regular', 400], [50, 'Big Board Boss', 2000]]
    .forEach(([g, n, r]) => a('bigg' + g, n, `Play ${g} Big Board game${g > 1 ? 's' : ''}`, 'bigGames', g, r));
  [[1, 'Giant Slayer', 1000], [5, 'Titan Tamer', 3000], [25, 'Colossus', 10000]]
    .forEach(([g, n, r]) => a('bigb' + g, n, `Get ${g} Big Board bingo${g > 1 ? 's' : ''}`, 'bigBingos', g, r));
  [[2, 'Double Up', 100], [3, 'Hat Trick', 200], [4, 'Four Play', 300], [6, 'Six Pack', 600], [8, 'Crazy Eights', 1200], [10, 'Perfect Ten', 2500]]
    .forEach(([g, n, r]) => a('multi' + g, n, `Get ${g} bingos in one game`, 'bestGameBingos', g, r));
  [[1, 'Power Up', 50], [10, 'Talented', 150], [50, 'Gifted', 400], [100, 'Ability Ace', 800], [500, 'Power Overwhelming', 3000]]
    .forEach(([g, n, r]) => a('ability' + g, n, `Use ${g} abilit${g > 1 ? 'ies' : 'y'}`, 'abilities', g, r));
  [[1, 'Kaboom', 100], [25, 'Demolition Crew', 600], [100, 'Bomb Squad', 2000]]
    .forEach(([g, n, r]) => a('bomb' + g, n, `Detonate ${g} bomb${g > 1 ? 's' : ''}`, 'bombs', g, r));
  [[10, 'Static Shock', 100], [100, 'Thunderstruck', 600], [500, 'Storm Bringer', 2500]]
    .forEach(([g, n, r]) => a('bolt' + g, n, `Strike ${g} squares with lightning`, 'strikes', g, r));
  [[1, 'Shooting Star', 300], [10, 'Extinction Event', 2000]]
    .forEach(([g, n, r]) => a('meteor' + g, n, `Summon ${g} meteor${g > 1 ? 's' : ''}`, 'meteors', g, r));
  [[2, 'New Look', 50], [5, 'Fashionista', 500], [15, 'Trendsetter', 3000], [36, 'Complete Wardrobe', 25000]]
    .forEach(([g, n, r]) => a('skins' + g, n, `Own ${g} skins`, 'skinsOwned', g, r));
  [[1, 'Student', 50], [10, 'Apprentice', 250], [25, 'Adept', 750], [50, 'Master', 2500], [75, 'Grandmaster of Talents', 10000]]
    .forEach(([g, n, r]) => a('talent' + g, n, `Own ${g} talent level${g > 1 ? 's' : ''}`, 'talentLevels', g, r));
  [[7, 'Weekly Visitor', 200], [30, 'Monthly Member', 1000], [100, 'Devoted', 5000]]
    .forEach(([g, n, r]) => a('days' + g, n, `Log in on ${g} different days`, 'loginDays', g, r));
  a('streak7', 'Seven Day Streak', 'Log in 7 days in a row', 'bestStreak', 7, 500);
  // chance-driven and hard specials
  a('quick15', 'Quick Draw', 'Get a bingo within the first 15 balls', 'quick15', 1, 300);
  a('quick10', 'Lightning Reflexes', 'Get a bingo within the first 10 balls', 'quick10', 1, 1000);
  a('purseproc', 'Lucky Purse!', 'Start a game with Lucky Purse coin squares', 'purseProcs', 1, 100);
  a('jackpot', 'Jackpot', 'Collect every coin square on one card', 'jackpots', 1, 400);
  a('fullhouse', 'Full House', 'Get a bingo on all 4 cards in one game', 'fullHouses', 1, 1000);
  a('double', 'Double Trouble', 'Get two bingos from a single ball', 'doubleBingos', 1, 300);
  a('goldtouch', 'Golden Touch', 'Hit a golden square and a coin square with the same ball', 'goldTouch', 1, 500);
  a('lastball', 'Close Call', 'Get a bingo on the very last ball', 'lastBall', 1, 500);
  a('bullseye', 'Bullseye', 'A meteor lands on the centre square of a 5x5 card', 'bullseye', 1, 2500);
  if (ACH.length !== 100) console.warn('Achievements: expected 100, have ' + ACH.length);

  const api = { RULES, energyPerHitFor, ballsFor, PRIMES, winsForLevel, TALENTS, TALENT, ROWS, talentCost, SKINS, SKIN, ACH, MILESTONES, perksFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UBData = api;
})(typeof window !== 'undefined' ? window : globalThis);
