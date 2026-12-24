// Ultimate Bingo: screens, progression and effects.
(function () {
  'use strict';
  const D = window.UBData, A = window.UBAudio, O = window.UBOnline, Game = window.UBEngine.Game;
  const Native = window.Native || { version: () => (window.UB_CONFIG || {}).version || 'dev', vibrate() {}, keepAwake() {}, checkUpdate() { setTimeout(() => window.onUpdateInfo({ ok: false, error: 'Updates only work in the Android app.' }), 300); }, installUpdate() {}, openUrl(u) { window.open(u); } };

  // ---------- little helpers ----------
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const fmt = n => Math.round(n).toLocaleString('en-AU');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const day = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const coin = n => `<span class="coinicon"></span> ${fmt(n)}`;

  function toast(html, icon) {
    const t = document.createElement('div'); t.className = 'toast';
    t.innerHTML = (icon ? `<span style="font-size:22px">${icon}</span>` : '') + `<span>${html}</span>`;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3300);
  }

  // A promise-based dialog. buttons: [{label, cls, value}]
  let modalResolve = null, modalQueue = Promise.resolve();
  function dialog(html, buttons, opts) {
    const run = () => new Promise(res => {
      opts = opts || {};
      modalResolve = res;
      const d = $('#dialog');
      d.innerHTML = html + (buttons && buttons.length ? '<div class="btns">' + buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${b.label}</button>`).join('') + '</div>' : '');
      d.querySelectorAll('.btns button').forEach(b => b.onclick = () => { A.play('click'); close(buttons[+b.dataset.i].value); });
      $('#modal').classList.add('on');
      $('#modal').dataset.cancel = opts.cancel === undefined ? 'null' : JSON.stringify(opts.cancel);
      if (opts.onOpen) opts.onOpen(d);
    });
    const p = modalQueue.then(run);
    modalQueue = p.catch(() => {});
    return p;
  }
  function close(v) { $('#modal').classList.remove('on'); const r = modalResolve; modalResolve = null; if (r) r(v); }
  const modalOpen = () => $('#modal').classList.contains('on');

  function vibrate(kind) {
    if (!P.settings.vibrate) return;
    const pat = { bingo: '70,50,140', ability: '35', big: '140,60,90', level: '60,40,60,40,180', full: '25,40,25' }[kind] || '30';
    try { Native.vibrate(pat); } catch (e) {}
  }

  // ---------- profile ----------
  const PKEY = 'ub.profile', GKEY = 'ub.game';
  // Bump when talents are rebalanced: every player's talents are reset once and all coins spent on them refunded.
  const TALENT_RESET = 1; // 1.0.6: talent rebalance
  function freshProfile() {
    return {
      name: '', avatar: '', avatarSmall: '', coins: 0, level: 1, xp: 0, l1games: 0,
      talents: {}, purchases: 0, skins: ['candy'], skin: 'candy', skinOff: [], loadout: [], ach: {},
      stats: { games: 0, bingos: 0, coinsEarned: 0, coinSquares: 0, goldenHits: 0, blackouts: 0, bigGames: 0, bigBingos: 0, bestGameBingos: 0,
        abilities: 0, bombs: 0, strikes: 0, meteors: 0, loginDays: 0, bestStreak: 0, purseProcs: 0, jackpots: 0, fullHouses: 0, doubleBingos: 0,
        goldTouch: 0, quick15: 0, quick10: 0, lastBall: 0, bullseye: 0, cardsPlayed: 0, gamesWithBingo: 0, redraws: 0, bestGameCoins: 0, classicGames: 0, pusherRounds: 0, pusherWon: 0 },
      lastLogin: '', streak: 0, cardPref: 4,
      settings: { music: true, sound: true, vibrate: true, autoDaub: false, pusher: true },
      guide: { home: false, game: false }, created: Date.now(), talentReset: TALENT_RESET, milestones: [],
    };
  }
  let P;
  function load() {
    const f = freshProfile();
    try { P = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { P = null; }
    if (!P) P = f;
    if ((P.talentReset || 0) < TALENT_RESET) {
      // One-time talent reset: refund every coin spent and let the player choose again.
      let refund = 0;
      for (let k = 0; k < (P.purchases || 0); k++) refund += D.talentCost(k);
      if (refund > 0) P.resetNotice = refund;
      P.coins = (P.coins || 0) + refund;
      P.talents = {}; P.purchases = 0; P.loadout = [];
      P.talentReset = TALENT_RESET;
      try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) {}
    }
    for (const k in f) if (P[k] === undefined) P[k] = f[k];
    for (const k in f.stats) if (P.stats[k] === undefined) P.stats[k] = f.stats[k];
    for (const k in f.settings) if (P.settings[k] === undefined) P.settings[k] = f.settings[k];
    P.skins = P.skins.filter(id => D.SKIN[id]); if (!P.skins.length) P.skins = ['candy'];
  }
  function save() { localStorage.setItem(PKEY, JSON.stringify(P)); }
  const talentLevels = () => Object.values(P.talents).reduce((a, b) => a + b, 0);

  // ---------- skins ----------
  function applySkin() { /* the app background stays Candy Pop; skins now dress each card */ }
  const skinOf = id => D.SKIN[id] || D.SKINS[0];
  const ownedPool = () => { const pool = P.skins.filter(id => D.SKIN[id] && P.skinOff.indexOf(id) < 0); return pool.length ? pool : ['candy']; };
  function rollSkins(n) { const pool = ownedPool(); return Array.from({ length: n }, () => pool[Math.floor(Math.random() * pool.length)]); }
  const patCache = {};
  function pattern(s) {
    if (!s.deco || !s.deco.length) return 'none';
    if (patCache[s.id]) return patCache[s.id];
    const pos = [[10, 14, -15], [44, 8, 12], [78, 20, -6], [24, 46, 18], [62, 42, -20], [92, 52, 8], [8, 78, 10], [40, 84, -12], [74, 80, 20]];
    const txt = pos.map(([x, y, r], i) => `<text x='${x}' y='${y}' font-size='15' transform='rotate(${r} ${x} ${y})' text-anchor='middle'>${s.deco[i % s.deco.length]}</text>`).join('');
    return (patCache[s.id] = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='100' height='96'>${txt}</svg>`)}")`);
  }
  function skinStyle(s) {
    const h = s.hdr.length === 1 ? [0, 0, 0, 0, 0].map(() => s.hdr[0]) : s.hdr;
    return `--cbg:linear-gradient(160deg,${s.frame[0]},${s.frame[1]});--pat:${pattern(s)};--cell:${s.cell};--ink:${s.ink};--daub:${s.daub === 'rainbow' ? '#ff2d87' : s.daub};` +
      h.map((c, i) => `--h${i + 1}:${c}`).join(';') + ';';
  }
  function skinClass(s) { return (s.style === 'vintage' ? ' vintage' : '') + (s.checker ? ' checker' : '') + (s.pixel ? ' pixel' : '') + (s.daub === 'rainbow' ? ' rainbowdaub' : '') + (s.legend ? ' legend' : ''); }
  const cardSkin = k => skinOf(game && game.cardSkins ? game.cardSkins[k] : 'candy');

  // ---------- navigation ----------
  let screen = 'home';
  function show(id) {
    $$('.screen').forEach(s => s.classList.toggle('on', s.id === id));
    screen = id;
    if (id === 'home') { renderHome(); A.music('menu'); setTimeout(() => maybeGuide('home'), 400); }
    if (id === 'talents') renderTalents();
    if (id === 'skins') renderSkins();
    if (id === 'achievements') renderAch();
    if (id === 'leaderboard') renderLeaderboard();
    if (id === 'profile') renderProfile();
    if (id === 'settings') renderSettings();
    $$('.coinsTxt').forEach(e => e.textContent = fmt(P.coins));
  }
  $$('[data-go]').forEach(b => b.onclick = () => { A.play('click'); show(b.dataset.go); });
  $$('.back').forEach(b => b.onclick = () => { A.play('click'); show('home'); });

  // ---------- home ----------
  function avatarHTML(el, src, name) {
    el.style.backgroundImage = src ? `url(${src})` : '';
    if (!src) el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.nodeValue = (name || '?')[0].toUpperCase() : el.insertBefore(document.createTextNode((name || '?')[0].toUpperCase()), el.firstChild);
    else if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.nodeValue = '';
  }
  function levelInfo() {
    if (P.level === 1) return { have: P.l1games, need: 3, txt: `Level 1 · ${P.l1games}/3 games to level 2` };
    const need = D.winsForLevel(P.level);
    return { have: P.xp, need, txt: `Level ${P.level} · ${P.xp}/${need} bingos to level ${P.level + 1}` };
  }
  function renderHome() {
    avatarHTML($('#hAvatar'), P.avatar, P.name || 'Player');
    $('#hName').textContent = P.name || 'Player';
    const li = levelInfo();
    $('#hLvlBar').style.width = Math.min(100, 100 * li.have / li.need) + '%';
    $('#hLvlTxt').textContent = li.txt;
    $('#hCoins').textContent = fmt(P.coins);
    $$('#cardCount button').forEach(b => b.classList.toggle('on', +b.dataset.n === P.cardPref));
    $('#classicInfo').textContent = `Numbers 1–99 · ${D.ballsFor('classic', P.level) + (P.talents.extra || 0)} balls · rows, columns and diagonals all count`;
    $('#bigInfo').textContent = `Numbers 1–350, scattered · ${D.ballsFor('big', P.level) + (P.talents.extra || 0)} balls · 2,000 coins a bingo`;
    const saved = localStorage.getItem(GKEY);
    $('#resumeCard').style.display = saved ? '' : 'none';
    if (saved) {
      try {
        const g = JSON.parse(saved);
        $('#resumeTxt').textContent = (g.mode === 'big' ? 'Big Board' : `Classic, ${g.cardCount} card${g.cardCount > 1 ? 's' : ''}`) + ` · ${g.ballsTotal - g.ballsUsed} balls left · ${g.bingos} bingo${g.bingos === 1 ? '' : 's'}`;
      } catch (e) { localStorage.removeItem(GKEY); $('#resumeCard').style.display = 'none'; }
    }
    $('#btnClassic').disabled = $('#btnBig').disabled = !!saved;
  }
  $$('#cardCount button').forEach(b => b.onclick = () => { A.play('click'); P.cardPref = +b.dataset.n; save(); renderHome(); });
  $('#btnClassic').onclick = () => { A.play('click'); preGame('classic', P.cardPref); };
  $('#btnBig').onclick = () => { A.play('click'); preGame('big', 1); };
  $('#hAvatar').onclick = () => { A.play('click'); show('profile'); };
  $('#btnResume').onclick = () => { A.play('click'); resumeGame(); };
  $('#btnAbandon').onclick = async () => {
    const v = await dialog('<h2>Finish now?</h2><p>The game ends here and you keep the coins and bingos you have already won.</p>', [{ label: 'Keep playing', cls: 'ghost', value: false }, { label: 'Finish', cls: 'pink', value: true }]);
    if (v) { resumeGame(true); finishGame(); }
  };

  // ---------- daily login ----------
  async function daily() {
    const t = day();
    if (P.lastLogin === t) return;
    const y = new Date(); y.setDate(y.getDate() - 1);
    P.streak = P.lastLogin === day(y) ? P.streak + 1 : 1;
    P.lastLogin = t;
    P.stats.loginDays++;
    P.stats.bestStreak = Math.max(P.stats.bestStreak, P.streak);
    P.coins += D.RULES.dailyCoins;
    save();
    A.play('coin');
    await dialog(`<div class="big">🎁</div><h2>Daily Bonus!</h2><p>Welcome back! Here are your daily coins.</p><p style="font-size:28px;font-weight:700">+${coin(D.RULES.dailyCoins)}</p><p>Login streak: <b>${P.streak} day${P.streak > 1 ? 's' : ''}</b></p>`, [{ label: 'Collect', cls: 'pink', value: 1 }]);
    checkAch();
    renderHome();
  }

  // ---------- achievements ----------
  function syncDerived() {
    P.stats.level = P.level;
    P.stats.skinsOwned = P.skins.length;
    P.stats.talentLevels = talentLevels();
  }
  function checkAch(quiet) {
    syncDerived();
    let n = 0;
    D.ACH.forEach(a => {
      if (P.ach[a.id] || (P.stats[a.stat] || 0) < a.goal) return;
      P.ach[a.id] = Date.now(); P.coins += a.reward; n++;
      if (!quiet) setTimeout(() => { toast(`<b>${esc(a.name)}</b> unlocked! +${coin(a.reward)}`, '🏆'); A.play('golden'); }, 300 + n * 500);
    });
    if (n) save();
    return n;
  }
  let achFilter = 'all';
  function renderAch() {
    syncDerived();
    const done = D.ACH.filter(a => P.ach[a.id]).length;
    $('#achCount').textContent = `${done}/100`;
    $$('#achTabs button').forEach(b => b.classList.toggle('on', b.dataset.f === achFilter));
    const list = D.ACH.filter(a => achFilter === 'all' || (achFilter === 'done') === !!P.ach[a.id]);
    $('#achList').innerHTML = list.map(a => {
      const have = Math.min(a.goal, P.stats[a.stat] || 0), d = !!P.ach[a.id];
      return `<div class="row ach ${d ? 'done' : ''}"><div class="medal">${d ? '🏆' : '🔒'}</div><div class="grow"><div class="t">${esc(a.name)}</div><div class="s">${esc(a.desc)}</div>
        ${d ? '' : `<div class="prog"><i style="width:${100 * have / a.goal}%"></i></div><div class="s">${fmt(have)} / ${fmt(a.goal)}</div>`}</div><div class="s">${coin(a.reward)}</div></div>`;
    }).join('') || '<p style="text-align:center;opacity:.7">Nothing here yet.</p>';
  }
  $$('#achTabs button').forEach(b => b.onclick = () => { achFilter = b.dataset.f; renderAch(); });

  // ---------- talents ----------
  function renderTalents() {
    $$('.coinsTxt').forEach(e => e.textContent = fmt(P.coins));
    const cost = D.talentCost(P.purchases);
    $('#talentList').innerHTML = `<p style="font-size:13px;opacity:.85;margin:4px 2px 12px">Buy a talent level for <b>${coin(cost)}</b>. Every level you buy makes the next one a little dearer. Unlock talents left to right in each row.<br>Energy: <b>50%</b> light · <b>75%</b> strong · <b>100%</b> ultimate · passives are always on.</p>` +
      D.ROWS.map(row => {
        const ts = D.TALENTS.filter(t => t.row === row.id);
        return `<div class="trow" style="--rc:${row.color}"><h3><i></i>${row.name}</h3><div class="tnodes">` + ts.map((t, k) => {
          const lvl = P.talents[t.id] || 0, locked = k > 0 && !(P.talents[ts[k - 1].id] > 0);
          return `<button class="tnode ${lvl ? 'owned' : ''} ${locked ? 'locked' : ''}" data-t="${t.id}"><div class="orb">${t.icon}</div><span class="tierbadge">${t.tier ? t.tier + '%' : 'passive'}</span>
            <div class="nm">${t.name}</div><div class="pips">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('')}</div></button>`;
        }).join('') + '</div></div>';
      }).join('');
    $$('.tnode').forEach(b => b.onclick = () => { A.play('click'); talentDialog(b.dataset.t); });
  }
  async function talentDialog(id) {
    const t = D.TALENT[id], lvl = P.talents[id] || 0;
    const ts = D.TALENTS.filter(x => x.row === t.row), k = ts.indexOf(t);
    const locked = k > 0 && !(P.talents[ts[k - 1].id] > 0);
    const cost = D.talentCost(P.purchases);
    const rows = t.levels.map((d, i) => `<div class="lvlbox ${i + 1 === lvl ? 'cur' : ''} ${i === lvl ? 'next' : ''}"><b>Level ${i + 1}${i + 1 <= lvl ? ' ✓' : ''}</b> · ${esc(d)}</div>`).join('');
    let btns = [{ label: 'Close', cls: 'ghost', value: 0 }];
    let note = '';
    if (lvl >= 5) note = '<p><b>Maxed out!</b></p>';
    else if (locked) note = `<p>🔒 Unlock <b>${ts[k - 1].name}</b> first.</p>`;
    else btns.push({ label: `${lvl ? 'Upgrade' : 'Unlock'} · ${fmt(cost)}`, cls: 'pink', value: 1 });
    const v = await dialog(`<div class="big">${t.icon}</div><h2>${t.name}</h2><p>${t.tier ? `Active · uses <b>${t.tier}%</b> energy` : t.needs ? `Passive · works with <b>${D.TALENT[t.needs].name}</b>` : 'Passive · always on'}</p>${rows}${note}`, btns);
    if (v === 1) {
      if (P.coins < cost) { toast(`You need ${fmt(cost - P.coins)} more coins.`, '🪙'); A.play('miss'); return; }
      P.coins -= cost; P.purchases++; P.talents[id] = lvl + 1; save(); A.play('buy'); vibrate('ability');
      toast(`${t.name} is now level ${lvl + 1}!`, t.icon);
      checkAch(); renderTalents();
    }
  }

  // ---------- skins ----------
  function miniCard(sk) {
    const nums = [7, 22, 41, 3, 0, 64, 18, 37, 90], marked = [1, 4, 6];
    const cells = nums.map((n, i) => {
      const m = marked.includes(i) || i === 4;
      return `<div class="cell ${i === 4 ? 'free marked' : ''} ${m && i !== 4 ? 'marked nomark' : ''}" data-mark="${sk.icon || ''}"><span class="num">${i === 4 ? sk.free : n}</span></div>`;
    }).join('');
    return `<div class="card mini${skinClass(sk)}" style="${skinStyle(sk)}"><div class="hdr"><b>B</b><b>I</b><b>N</b></div><div class="grid" style="grid-template-columns:repeat(3,1fr)">${cells}</div></div>`;
  }
  function renderSkins() {
    $$('.coinsTxt').forEach(e => e.textContent = fmt(P.coins));
    const pool = ownedPool();
    const cats = [];
    D.SKINS.forEach(s => { if (cats.indexOf(s.cat) < 0) cats.push(s.cat); });
    $('#skinList').innerHTML = `<p class="skinnote">Every skin you own goes into your <b>lucky pool</b>. Each card gets a random skin from the pool at the start of every game. Tap <b>In pool</b> to leave one out. (${pool.length} in pool)</p>` +
      cats.map(cat => `<div class="section" style="grid-column:1/-1">${{ Classic: '🎱', Events: '🎉', Sports: '🏆', Food: '🍩', Nature: '🌿', Cars: '🏎️', Luxury: '💎', 'Level rewards': '🏅' }[cat] || ''} ${cat}</div>` +
        D.SKINS.filter(s => s.cat === cat).map(s => {
          const own = P.skins.includes(s.id), inPool = own && P.skinOff.indexOf(s.id) < 0;
          return `<div class="skin ${inPool ? 'equipped' : ''}"><div class="prev" style="background:linear-gradient(150deg,${s.frame[0]},${s.frame[1]})">${miniCard(s)}</div>
            <div class="nm">${esc(s.name)}</div>${own ? `<button class="btn ${inPool ? 'gold' : 'ghost'}" data-pool="${s.id}">${inPool ? '✓ In pool' : 'Not in pool'}</button>` : s.level ? `<button class="btn ghost" disabled>🔒 Level ${s.level}</button>` : `<button class="btn pink" data-buy="${s.id}">${coin(s.price)}</button>`}</div>`;
        }).join('')).join('');
    $$('[data-pool]').forEach(b => b.onclick = () => {
      A.play('click');
      const id = b.dataset.pool, k = P.skinOff.indexOf(id);
      if (k >= 0) P.skinOff.splice(k, 1);
      else { if (ownedPool().length <= 1) { toast('Keep at least one skin in the pool.', '🎨'); return; } P.skinOff.push(id); }
      save(); renderSkins();
    });
    $$('[data-buy]').forEach(b => b.onclick = async () => {
      const s = D.SKIN[b.dataset.buy];
      if (P.coins < s.price) { toast(`You need ${fmt(s.price - P.coins)} more coins.`, '🪙'); A.play('miss'); return; }
      const v = await dialog(`<div class="prevbig" style="background:linear-gradient(150deg,${s.frame[0]},${s.frame[1]})">${miniCard(s)}</div><h2>${esc(s.name)}</h2><p>Buy this skin for ${coin(s.price)}? It joins your random card pool.</p>`, [{ label: 'Not now', cls: 'ghost', value: 0 }, { label: 'Buy', cls: 'pink', value: 1 }]);
      if (!v) return;
      P.coins -= s.price; P.skins.push(s.id); P.skin = s.id; save(); A.play('buy'); vibrate('ability');
      toast(`${esc(s.name)} added to your pool!`, '🎨');
      checkAch(); renderSkins(); pushScore();
    });
  }

  // ---------- choose abilities before a game ----------
  async function preGame(mode, cards) {
    const owned = D.TALENTS.filter(t => t.tier && P.talents[t.id]).map(t => t.id);
    const max = D.RULES.maxActive;
    let pick = (P.loadout || []).filter(id => owned.indexOf(id) >= 0).slice(0, max);
    // abilities bought since the last pick join in if there's room
    const known = P.loadoutKnown || [];
    owned.forEach(id => { if (known.indexOf(id) < 0 && pick.indexOf(id) < 0 && pick.length < max) pick.push(id); });
    if (owned.length) {
      const passives = D.TALENTS.filter(t => !t.tier && P.talents[t.id]);
      const boostTxt = () => { const b = Game.ENERGY_BOOST[pick.length] || 0; return pick.length && b ? `⚡ Energy charges <b>${Math.round(b * 100)}% faster</b> with ${pick.length}` : pick.length ? '⚡ Normal energy speed with 4' : 'No abilities: energy still fills for Patience Pays'; };
      const html = () => `<h2>Pick your abilities</h2><p>Take up to <b>${max}</b> active talents into this game. Take fewer and your energy charges faster: 3 = +15%, 2 = +30%, 1 = +45%. Passives are always on.</p>
        <div class="choicegrid abpick">${owned.map(id => { const t = D.TALENT[id]; return `<button class="${pick.indexOf(id) >= 0 ? 'on' : ''}" data-pk="${id}"><b>${t.icon}</b> ${t.name}<small>${t.tier}% · L${P.talents[id]}</small></button>`; }).join('')}</div>
        ${passives.length ? `<p style="font-size:13px;margin-top:10px">Always on: ${passives.map(t => t.icon + ' ' + t.name).join(' · ')}</p>` : ''}<p class="pkcount" style="font-weight:700">${pick.length}/${max} chosen</p><p class="pkboost" style="font-size:13px">${boostTxt()}</p>`;
      const v = await dialog(html(), [{ label: 'Back', cls: 'ghost', value: 0 }, { label: 'Start game', cls: 'pink', value: 1 }], {
        onOpen: d => {
          const wire = () => d.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => {
            const id = b.dataset.pk, k = pick.indexOf(id);
            if (k >= 0) pick.splice(k, 1);
            else if (pick.length < max) pick.push(id);
            else { toast(`Only ${max} abilities per game. Tap one to swap it out.`, '✋'); A.play('miss'); return; }
            A.play('click');
            d.querySelectorAll('[data-pk]').forEach(x => x.classList.toggle('on', pick.indexOf(x.dataset.pk) >= 0));
            d.querySelector('.pkcount').textContent = `${pick.length}/${max} chosen`;
            d.querySelector('.pkboost').innerHTML = boostTxt();
          });
          wire();
        },
      });
      if (!v) return;
      P.loadout = pick.slice(); P.loadoutKnown = owned.slice(); save();
    }
    startGame(mode, cards, pick);
  }

  // ---------- leaderboard ----------
  let lbField = 'level', pushTimer = null;
  function pushScore() {
    if (!O.ready() || !P.stats.games) return; // nothing to show until the first game is finished
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => O.submit(P).catch(e => console.warn('leaderboard', e.message)), 800);
  }
  async function renderLeaderboard() {
    $$('#lbTabs button').forEach(b => b.classList.toggle('on', b.dataset.f === lbField));
    const L = $('#lbList');
    if (!O.ready()) { L.innerHTML = '<p style="text-align:center">The online leaderboard isn\'t set up in this version.</p>'; return; }
    L.innerHTML = '<p style="text-align:center;opacity:.8">Loading…</p>';
    try {
      if (P.stats.games) await O.submit(P).catch(() => {});
      const rows = (await O.top(lbField, 100)).filter(r => (r.games || 0) > 0).slice(0, 50); // hide profiles that never finished a game (tests, fresh installs)
      const me = O.uid();
      const unit = { level: 'Lv', bingos: '🎉', coinsEarned: '🪙' }[lbField];
      L.innerHTML = rows.map((r, i) => `<div class="row lb ${r.uid === me ? 'me' : ''}"><div class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</div>
        <div class="avatar" style="${r.avatar && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(r.avatar) ? `background-image:url(${r.avatar})` : ''}">${r.avatar ? '' : esc((r.name || '?')[0].toUpperCase())}</div>
        <div class="grow"><div class="t">${r.level >= 100 ? '👑 ' : ''}${esc(r.name)}${r.uid === me ? ' (you)' : ''}</div><div class="s">Level ${fmt(r.level)} · ${fmt(r.bingos)} bingos · ${fmt(r.games)} games</div></div>
        <div class="t">${unit === 'Lv' ? 'Lv ' + fmt(r.level) : fmt(lbField === 'bingos' ? r.bingos : r.coinsEarned)}</div></div>`).join('') || '<p style="text-align:center">No players yet. Be the first!</p>';
    } catch (e) {
      L.innerHTML = `<p style="text-align:center">Couldn't reach the leaderboard.<br><small>${esc(e.message)}</small></p>`;
    }
  }
  $$('#lbTabs button').forEach(b => b.onclick = () => { lbField = b.dataset.f; renderLeaderboard(); });
  $('#lbRefresh').onclick = () => renderLeaderboard();

  // ---------- profile & stats ----------
  function renderProfile() {
    avatarHTML($('#pAvatar'), P.avatar, P.name || 'Player');
    $('#pName').textContent = P.name || 'Player';
    $('#pLevel').textContent = levelInfo().txt;
    const s = P.stats;
    const items = [
      ['Level', P.level], ['Games played', s.games], ['Bingos', s.bingos], ['Best game', s.bestGameBingos + ' bingos'],
      ['Games with a bingo', s.games ? Math.round(100 * s.gamesWithBingo / s.games) + '%' : '–'], ['Bingos per game', s.games ? (s.bingos / s.games).toFixed(2) : '–'],
      ['Coins earned', fmt(s.coinsEarned)], ['Best game coins', fmt(s.bestGameCoins)], ['Cards played', fmt(s.cardsPlayed)],
      ['Coin squares', fmt(s.coinSquares)], ['Golden squares', fmt(s.goldenHits)], ['Blackouts', s.blackouts],
      ['Big Board games', s.bigGames], ['Big Board bingos', s.bigBingos], ['Abilities used', fmt(s.abilities)],
      ['Bombs detonated', fmt(s.bombs)], ['Lightning strikes', fmt(s.strikes)], ['Meteors', s.meteors], ['Free redraws', fmt(s.redraws)],
      ['Days played', s.loginDays], ['Best login streak', s.bestStreak + ' days'], ['Achievements', Object.keys(P.ach).length + '/100'],
      ['Talent levels', talentLevels() + '/75'], ['Skins owned', P.skins.length + '/' + D.SKINS.length],
    ];
    $('#statGrid').innerHTML = items.map(([k, v]) => `<div class="stat"><b>${typeof v === 'number' ? fmt(v) : esc(v)}</b><span>${k}</span></div>`).join('');
    $('#rewardList').innerHTML = rewardsHTML();
  }
  // ---------- level rewards (every 10 levels) ----------
  function rewardsHTML() {
    return D.MILESTONES.map(m => {
      const got = P.level >= m.level;
      return `<div class="lvlbox reward ${got ? 'got' : ''}"><b>${m.icon} Level ${m.level}: ${esc(m.name)}${got ? ' ✓' : ' 🔒'}</b><br>${esc(m.desc)}<br><small>+${fmt(m.coins)} coins · ${esc(D.SKIN[m.skin].name)} skin</small></div>`;
    }).join('');
  }
  /** Gives every level reward the player has reached but not collected yet. Returns them. */
  function claimMilestones() {
    P.milestones = P.milestones || [];
    const out = D.MILESTONES.filter(m => P.level >= m.level && P.milestones.indexOf(m.level) < 0);
    out.forEach(m => {
      P.milestones.push(m.level);
      P.coins += m.coins; P.stats.coinsEarned += m.coins;
      if (P.skins.indexOf(m.skin) < 0) P.skins.push(m.skin);
    });
    if (out.length) save();
    return out;
  }
  async function showMilestones(list) {
    for (const m of list) {
      const sk = D.SKIN[m.skin];
      A.play('level'); vibrate('level'); confetti(true);
      await dialog(`<div class="big">${m.icon}</div><h2>Level ${m.level} reward!</h2><p><b>${esc(m.name)}</b><br>${esc(m.desc)}. It's on in every game from now on.</p>
        <div class="prevbig" style="background:linear-gradient(150deg,${sk.frame[0]},${sk.frame[1]})">${miniCard(sk)}</div><p>New skin: <b>${esc(sk.name)}</b></p><p style="font-size:24px">+${coin(m.coins)}</p>`,
        [{ label: 'Awesome!', cls: 'pink', value: 1 }]);
    }
  }
  async function askName(first) {
    const v = await dialog(`${first ? '<div class="big">👋</div><h2>Welcome to Ultimate Bingo!</h2><p>What should we call you? It shows on the leaderboard.</p>' : '<h2>Your name</h2>'}
      <input type="text" id="nameIn" maxlength="20" placeholder="Your name" value="${esc(P.name)}">`, [{ label: first ? "Let's play!" : 'Save', cls: 'pink', value: 1 }],
      { onOpen: d => setTimeout(() => d.querySelector('#nameIn').focus(), 100) });
    if (v) {
      const n = ($('#nameIn') ? $('#nameIn').value : '').replace(/[<>]/g, '').trim().slice(0, 20);
      P.name = n || P.name || 'Player'; save(); pushScore();
    }
  }
  $('#pEditName').onclick = async () => { await askName(false); renderProfile(); };
  $('#pEditPic').onclick = () => $('#pFile').click();
  $('#pFile').onchange = e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const crop = (size, q) => {
          const c = document.createElement('canvas'); c.width = c.height = size;
          const s = Math.min(img.width, img.height);
          c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
          return c.toDataURL('image/jpeg', q);
        };
        P.avatar = crop(256, 0.85); P.avatarSmall = crop(72, 0.7); save(); renderProfile(); pushScore();
        toast('Profile picture updated!', '📸');
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
    e.target.value = '';
  };

  // ---------- coin pusher bonus ----------
  // PUSHER_COIN: game coins per point of value on the table (gold 1, silver 2, chip 3, ruby 5, gift 10).
  // A bought coin costs PUSHER_BUY. Sims (tools/pusher-sim.js): a bought coin returns about 77%, a free round about 125 coins.
  const PUSHER_CHANCE = 1 / 8, PUSHER_CHANCE_FORTUNE = 1 / 6, PUSHER_FREE = 6, PUSHER_COIN = 5, PUSHER_BUY = 20, PUSHER_PACK = 5, PUSHER_MAX_BUY = 20;
  async function coinPusher() {
    const go = await dialog(`<div class="big">🎰</div><h2>Bonus: Coin Pusher!</h2><p>You've got <b>${PUSHER_FREE} free coins</b> to drop.
      Everything pushed off the front is yours: gold ★ coins pay ${PUSHER_COIN}, silver coins ${PUSHER_COIN * 2}, chips ${PUSHER_COIN * 3}, rubies ${PUSHER_COIN * 5} and gift boxes ${PUSHER_COIN * 10}.</p>
      <p style="font-size:13px;opacity:.8">You can add more of your own coins once you're out. Turn this bonus off any time in Settings.</p>`,
      [{ label: 'Skip', cls: 'ghost', value: false }, { label: 'Play!', cls: 'pink', value: true }]);
    if (!go) return;
    const U = window.UBPusher;
    show('pusher');
    $('#puHint').textContent = 'Filling the machine…';
    await new Promise(r => setTimeout(r, 60)); // let the screen paint before the pile is built
    const model = new U.PusherModel({ cfg: { unit: PUSHER_COIN } });
    $('#puHint').textContent = 'Tap the machine to drop a coin where you tap';
    const cv = $('#puCanvas'), view = new U.PusherView(cv, model);
    let left = PUSHER_FREE, bought = 0, spent = 0, aim = 50, lastDrop = -10, running = true, lastT = performance.now(), ending = false;
    const ui = () => {
      $('#puWon span:last-child').textContent = fmt(model.won * PUSHER_COIN);
      $('#puLeft').textContent = left ? `${left} coin${left > 1 ? 's' : ''} to drop` : 'Out of coins';
      const canBuy = !left && bought < PUSHER_MAX_BUY && P.coins >= PUSHER_PACK * PUSHER_BUY;
      $('#puBuy').style.display = left || bought >= PUSHER_MAX_BUY ? 'none' : '';
      $('#puBuy').disabled = !canBuy;
      $('#puDone').textContent = left ? 'Leave' : 'Collect';
    };
    const tableX = e => { const r = cv.getBoundingClientRect(); return Math.max(5, Math.min(95, view.tableX(e.clientX - r.left))); };
    cv.onpointermove = e => { aim = tableX(e); };
    cv.onpointerdown = e => {
      aim = tableX(e);
      if (!left || ending || model.t - lastDrop < 0.3) return;
      model.drop(aim); left--; lastDrop = model.t; A.play('click'); ui();
    };
    $('#puBuy').onclick = async () => {
      if (left || bought >= PUSHER_MAX_BUY) return;
      const cost = PUSHER_PACK * PUSHER_BUY;
      if (P.coins < cost) { toast('Not enough coins', '🪙'); return; }
      P.coins -= cost; spent += cost; bought += PUSHER_PACK; left += PUSHER_PACK; save(); A.play('buy'); ui();
    };
    const finished = new Promise(res => {
      $('#puDone').onclick = async () => {
        if (ending) return;
        if (left) {
          const v = await dialog(`<h2>Leave now?</h2><p>You still have ${left} coin${left > 1 ? 's' : ''} to drop.</p>`, [{ label: 'Keep playing', cls: 'ghost', value: false }, { label: 'Leave', cls: 'pink', value: true }]);
          if (!v) return;
        }
        ending = true; $('#puHint').textContent = 'Letting the last coins settle…';
        const wait = Math.max(0, 3 - (model.t - lastDrop));
        setTimeout(res, wait * 1000 + 300);
      };
    });
    const frame = now => {
      if (!running) return;
      const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
      model.step(dt);
      model.takeEvents().forEach(ev => {
        if (ev.t === 'win') { const big = model.value(ev.coin) > 1; A.play(big ? 'golden' : 'coin'); if (big) vibrate('ability'); ui(); }
      });
      view.draw(left && !ending ? aim : null);
      requestAnimationFrame(frame);
    };
    ui(); requestAnimationFrame(t => { lastT = t; view.resize(); frame(t); });
    const onResize = () => view.resize(); window.addEventListener('resize', onResize);
    await finished;
    running = false; window.removeEventListener('resize', onResize);
    const won = model.won * PUSHER_COIN;
    P.coins += won; P.stats.pusherRounds++; P.stats.pusherWon += won;
    P.stats.coinsEarned += Math.max(0, won - spent);
    save();
    A.play(won ? 'bingo' : 'coin');
    await dialog(`<div class="big">${won ? '💰' : '🪙'}</div><h2>${won ? 'You won ' + fmt(won) + ' coins!' : 'No luck this time'}</h2>
      <p>${model.wonCount} prize${model.wonCount === 1 ? '' : 's'} fell off the front${spent ? `, and you put in ${fmt(spent)} of your own` : ''}.</p>`, [{ label: 'Nice!', cls: 'pink', value: 1 }]);
    $('#puHint').textContent = 'Tap the machine to drop a coin where you tap';
  }

  // ---------- settings ----------
  function renderSettings() {
    const tog = (k, label, sub) => `<div class="row"><div class="grow"><div class="t">${label}</div><div class="s">${sub}</div></div><button class="toggle ${P.settings[k] ? 'on' : ''}" data-set="${k}"></button></div>`;
    $('#settingsList').innerHTML =
      tog('music', '🎵 Music', 'Background music') +
      tog('sound', '🔊 Sound effects', 'Draws, daubs, bingos and abilities') +
      tog('vibrate', '📳 Vibration', 'Buzz on bingos, abilities, explosions and level-ups') +
      tog('autoDaub', '🤖 Auto-daub', 'Mark drawn numbers for you. Off = find and tap them yourself') +
      tog('pusher', '🎰 Coin Pusher bonus', 'Sometimes pops up after a game with free coins to play. Off = never show it') +
      `<div class="row"><div class="grow"><div class="t">📖 How to play</div><div class="s">Rules, energy and every talent</div></div><button class="btn" id="sHow">Open</button></div>
       <div class="row"><div class="grow"><div class="t">🧭 Quick guide</div><div class="s">Show where everything is again</div></div><button class="btn" id="sGuide">Show</button></div>
       <div class="row"><div class="grow"><div class="t">⬆️ Updates</div><div class="s" id="sUpd">You have version ${esc(Native.version())}</div></div><button class="btn pink" id="sCheck">Check</button></div>
       <div class="row"><div class="grow"><div class="t">🗑️ Reset progress</div><div class="s">Start again from level 1 (can't be undone)</div></div><button class="btn ghost" id="sReset">Reset</button></div>
       <p style="text-align:center;font-size:12px;opacity:.6">Ultimate Bingo ${esc(Native.version())} · made for Luke & friends<br>Font: Fredoka (SIL Open Font License)</p>`;
    $$('[data-set]').forEach(b => b.onclick = () => {
      const k = b.dataset.set; P.settings[k] = !P.settings[k]; save(); A.play('click');
      A.setMusic(P.settings.music); A.setSound(P.settings.sound);
      if (k === 'vibrate' && P.settings.vibrate) vibrate('ability');
      if (game) game.autoDaub = P.settings.autoDaub;
      renderSettings();
    });
    $('#sHow').onclick = howToPlay;
    $('#sGuide').onclick = () => { P.guide = { home: false, game: false }; save(); show('home'); };
    $('#sCheck').onclick = () => { $('#sUpd').textContent = 'Checking…'; Native.checkUpdate(); };
    $('#sReset').onclick = async () => {
      const v = await dialog('<h2>Reset everything?</h2><p>Your level, coins, talents, skins, achievements and stats will be wiped.</p>', [{ label: 'Cancel', cls: 'ghost', value: 0 }, { label: 'Reset', cls: 'pink', value: 1 }]);
      if (!v) return;
      const keep = { name: P.name, avatar: P.avatar, avatarSmall: P.avatarSmall, settings: P.settings };
      P = Object.assign(freshProfile(), keep); P.guide = { home: true, game: true }; P.lastLogin = day();
      localStorage.removeItem(GKEY); save(); applySkin(); pushScore(); show('home');
    };
  }
  window.onUpdateInfo = async info => {
    const s = $('#sUpd');
    if (!info.ok) { if (s) s.textContent = "Couldn't check: " + info.error; return; }
    if (!info.newer) { if (s) s.textContent = `You're up to date (${info.current}).`; toast("You're on the latest version.", '✅'); return; }
    if (s) s.textContent = `Version ${info.latest} is available.`;
    const v = await dialog(`<div class="big">⬆️</div><h2>Update available</h2><p>Version <b>${esc(info.latest)}</b> is ready (you have ${esc(info.current)}).</p>${info.notes ? `<p style="text-align:left;white-space:pre-wrap;font-size:13px">${esc(info.notes)}</p>` : ''}`,
      [{ label: 'Later', cls: 'ghost', value: 0 }, { label: 'Update now', cls: 'pink', value: 1 }]);
    if (v) { Native.installUpdate(); toast('Downloading the update…', '⬇️'); }
  };
  window.onUpdateProgress = p => {
    const s = $('#sUpd');
    if (p.state === 'progress' && s) s.textContent = `Downloading… ${p.pct}%`;
    if (p.state === 'status' && s) s.textContent = p.text;
    if (p.state === 'permission') toast('Allow installs for Ultimate Bingo, then tap Check again.', '🔐');
    if (p.state === 'error') { toast('Update failed: ' + esc(p.text), '⚠️'); if (s) s.textContent = p.text; }
  };

  function howToPlay() {
    const tal = D.ROWS.map(r => `<h3 style="color:${r.color};text-shadow:0 1px 0 #0004;margin:14px 0 4px">${r.name}</h3>` + D.TALENTS.filter(t => t.row === r.id).map(t =>
      `<div class="lvlbox"><b>${t.icon} ${t.name}</b> · ${t.tier ? t.tier + '% energy' : 'passive'}<br>${t.levels.map((l, i) => `L${i + 1}: ${esc(l)}`).join('<br>')}</div>`).join('')).join('');
    dialog(`<h2>How to play</h2><div style="text-align:left;font-size:14px">
      <p><b>Draw</b> by tapping the spinning wheel. There's no timer, so take your time.</p>
      <p><b>Daub</b> a drawn number by tapping it on your cards (or turn on Auto-daub in Settings).</p>
      <p><b>Every full line is a bingo</b>: rows, columns and both diagonals. <b>The four corners</b> count as a bingo too. A card keeps playing after a bingo, so one card can win many times. Fill a whole card for a <b>Blackout</b> bonus.</p>
      <p><b>Classic</b>: numbers 1–99, ${D.ballsFor('classic', P.level)} balls, 1, 2 or 4 cards. <b>Big Board</b>: 13×13, numbers 1–350 in 13 coloured columns (1–26 in the first, and so on), the balls match their column's colour, ${D.ballsFor('big', P.level)} balls. Rarer bingos, but each one pays 2,000 coins, and every 5 in a row pays a little too. From level 100 and 200 there are fewer balls.</p>
      <p>🪙 <b>Coin squares</b>: 3 on every card pay coins when daubed.</p>
      <p>⚡ <b>Energy</b>: every number you daub from a real ball adds energy: 10% with 1 card, 7% with 2 cards, 5% with 4 cards or the Big Board. Light talents cost 50%, strong ones 75%, ultimates 100%. Save it up or spend it whenever you like. Before each game you pick up to 4 active talents to bring; passives are always on.</p>
      <p>🎨 <b>Skins</b>: every skin you own goes into a pool, and each card gets a random one every game.</p>
      <p>⭐ <b>Levels</b>: play 3 games to reach level 2. After that each level needs the next prime number of bingos: 2, 3, 5, 7, 11, 13…</p>
      <p>🏅 <b>Level rewards</b>: every 10 levels you unlock a perk that's on in every game, plus a coin bundle and a special skin. See them all on your Profile.</p>
      <p>🎁 100 coins every day you play. Coins buy talents and skins. No real money, ever.</p>
      ${tal}</div>`, [{ label: 'Got it', cls: 'pink', value: 1 }]);
  }

  // ---------- the game ----------
  let game = null, cellEls = [], busy = false, target = null;
  const COLCOL = ['#ff2d87', '#ff8a00', '#1fbf4a', '#13a3ff', '#8a3dff'];
  // same column bands as the engine uses to fill cards (classic: 1-19, 20-39, 40-59, 60-79, 80-99)
  // Big Board: 13 columns, each its own colour (hues round the colour wheel, alternating light/dark)
  const BIGCOL = Array.from({ length: 13 }, (_, c) => `hsl(${Math.round(c * 360 / 13)},${c % 2 ? 70 : 85}%,${c % 2 ? 42 : 52}%)`);
  const bigCol = n => { let c = 0; while (c < 12 && n > Math.floor((c + 1) * 350 / 13)) c++; return c; };
  function ballColor(n) {
    if (game && game.mode === 'big') return BIGCOL[bigCol(n)];
    const max = game ? D.RULES[game.mode].maxNum : 99;
    let c = 0; while (c < 4 && n > Math.floor((c + 1) * max / 5)) c++;
    return COLCOL[c];
  }

  function startGame(mode, cards, loadout) {
    game = new Game({ mode, cards, level: P.level, talents: P.talents, loadout: loadout || P.loadout, autoDaub: P.settings.autoDaub });
    game.cardSkins = rollSkins(game.cardCount);
    // one of the 4 game tracks at random, never the same one twice in a row
    const last = localStorage.getItem('ub.lastTrack');
    const pool = ['game1', 'game2', 'game3', 'game4'].filter(x => x !== last);
    game.track = pool[Math.floor(Math.random() * pool.length)];
    localStorage.setItem('ub.lastTrack', game.track);
    saveGame();
    openGame();
  }
  function resumeGame(silent) {
    try { game = Game.restore(JSON.parse(localStorage.getItem(GKEY))); } catch (e) { localStorage.removeItem(GKEY); renderHome(); return; }
    game.autoDaub = P.settings.autoDaub;
    if (!silent) openGame();
  }
  function saveGame() { if (game && !game.over) localStorage.setItem(GKEY, JSON.stringify(game)); }

  function openGame() {
    show('game');
    A.music(game.track || 'game1', true);
    try { Native.keepAwake(true); } catch (e) {}
    $('#cards').innerHTML = '';
    renderPeek();
    $('#recent').innerHTML = game.drawn.slice(-9, -1).reverse().map(n => `<div class="ball small" style="--bc:${ballColor(n)}">${n}</div>`).join('');
    const cb = $('#curBall');
    if (game.lastBall) { cb.textContent = game.lastBall; cb.style.setProperty('--bc', ballColor(game.lastBall)); } else { cb.textContent = '?'; cb.style.removeProperty('--bc'); }
    refresh();
    buildCards();
    refresh();
    setTimeout(() => maybeGuide('game'), 500);
    setTimeout(askBombs, 700);
  }

  function buildCards() {
    const wrap = $('#cards');
    wrap.className = 'cards ' + (game.mode === 'big' ? 'big n1' : 'n' + game.cardCount);
    const n = game.size;
    cellEls = [];
    wrap.innerHTML = '';
    // size cards so they fit the screen
    const availH = (wrap.getBoundingClientRect().height || (innerHeight - 300)) - 12;
    game.cards.forEach((card, k) => {
      const sk = cardSkin(k);
      const c = document.createElement('div'); c.className = 'card' + skinClass(sk); c.dataset.card = k; c.style.cssText = skinStyle(sk);
      if (game.mode === 'big') c.style.width = '100%';
      else if (game.cardCount === 1) c.style.maxWidth = Math.min(innerWidth - 16, availH - 40) + 'px';
      else if (game.cardCount === 2) { c.style.maxWidth = Math.min(innerWidth - 16, (availH - 8) / 2 - 38) + 'px'; c.style.margin = '0 auto'; c.style.width = '100%'; }
      else c.style.maxWidth = Math.min((innerWidth - 24) / 2, (availH - 8) / 2 - 38) + 'px';
      if (game.cardCount === 1 && game.mode !== 'big') { c.style.margin = '0 auto'; c.style.width = '100%'; }
      let html = game.mode === 'classic' ? '<div class="hdr"><b>B</b><b>I</b><b>N</b><b>G</b><b>O</b></div>' : `<div class="bighdr">${sk.deco && sk.deco[0] || '★'} BIG BOARD · ${esc(sk.name)} ${sk.deco && sk.deco[0] || '★'}</div>` +
        `<div class="bigcols" style="grid-template-columns:repeat(${n},1fr)">${BIGCOL.map((col, c) => `<b style="background:${col}">${Math.floor(c * 350 / 13) + 1}</b>`).join('')}</div>`;
      html += `<div class="grid" style="grid-template-columns:repeat(${n},1fr)">`;
      card.cells.forEach(x => { html += `<div class="cell" data-i="${x.i}"${game.mode === 'big' ? ` style="--colc:${BIGCOL[x.c]}"` : ''}></div>`; });
      html += '</div>';
      if (card.purse) html += '<div class="pursebadge">👛</div>';
      html += '<div class="cardbadge" style="display:none"></div>';
      c.innerHTML = html;
      wrap.appendChild(c);
      const els = Array.from(c.querySelectorAll('.cell'));
      cellEls.push(els);
      els.forEach(el => { el.onclick = () => onCellTap(k, +el.dataset.i); });
      c.addEventListener('click', () => { if (target && target.kind === 'card') pickCard(k); });
    });
    game.cards.forEach((card, k) => card.cells.forEach(x => drawCell(k, x.i, true)));
  }

  const LINKCOL = ['#31d1ff', '#7cff6b', '#ffc531', '#ff8a00', '#a66bff', '#ff4d6d', '#00e38c', '#ff2d87'];
  function drawCell(k, i, quiet) {
    const x = game.cards[k].cells[i], el = cellEls[k][i];
    if (!el) return;
    const skin = cardSkin(k);
    let wm = '';
    if (x.bomb && !x.marked) wm = '💣'; else if (x.coin && !x.marked) wm = '🪙'; else if (x.golden && !x.marked) wm = '⭐';
    el.className = 'cell' + (x.free ? ' free' : '') + (x.marked ? ' marked' : '') + (quiet ? ' nomark' : '') + (x.coin && !x.marked ? ' coin' : '') +
      (x.golden && !x.marked ? ' golden' : '') + (x.bomb && !x.marked ? ' bomb' : '') + (x.link >= 0 && !x.marked ? ' linked' : '') +
      (!x.marked && game.cards[k].jackRow === 'r' + x.r ? ' jackrow' : '');
    if (x.link >= 0) el.style.setProperty('--lc', LINKCOL[x.link % LINKCOL.length]);
    el.dataset.mark = skin.icon || '';
    el.innerHTML = (wm ? `<span class="wm">${wm}</span>` : '') + `<span class="num">${x.free ? (skin.free || 'FREE') : x.n}</span>` + (x.link >= 0 && !x.marked ? `<span style="position:absolute;top:0;right:2px;font-size:.5em">🔗</span>` : '');
  }

  function refresh() {
    if (!game) return;
    $('#ballsLeft').textContent = game.ballsLeft();
    { const c = cage(); if (c) c.setLeft(game.ballsLeft(), game.ballsTotal); }
    $('#gCoins').textContent = fmt(game.coins);
    $('#gBingos').textContent = '🎉 ' + game.bingos;
    const e = $('#energy');
    e.querySelector('i').style.width = game.energy + '%';
    e.querySelector('span').textContent = Math.floor(game.energy) + '%' + (game.energy >= 100 ? ' FULL!' : '');
    e.classList.toggle('full', game.energy >= 100);
    const w = $('#wheel');
    const done = !game.canDraw();
    w.classList.toggle('finish', done);
    w.classList.toggle('ready', !busy);
    w.querySelector('span').textContent = done ? 'FINISH' : 'DRAW';
    // abilities
    const owned = D.TALENTS.filter(t => t.tier && game.talents[t.id]);
    const passives = D.TALENTS.filter(t => !t.tier && game.talents[t.id]);
    $('#abilities').innerHTML = owned.map(t => `<button class="ab ${game.canUse(t.id) ? 'ready' : ''}" data-ab="${t.id}" ${game.canUse(t.id) ? '' : 'disabled'}><b>${t.icon}</b>${t.name.split(' ')[0]}<small>${t.tier}% · L${game.talents[t.id]}</small></button>`).join('') +
      passives.map(t => `<div class="ab passive" title="${t.name}"><b>${t.icon}</b>${t.name.split(' ')[0]}<small>passive</small></div>`).join('') +
      (game.redrawChoice ? `<button class="ab ready sleightbtn" id="sleightRandom"><b>🎲</b>Random<small>unused ball</small></button>` : '') +
      (game.wildBalls > 0 || game.wildArmed ? `<button class="ab ready wildball ${game.wildArmed ? 'armed' : ''}" id="wildBallBtn"><b>🔮</b>Wild Ball<small>${game.wildArmed ? 'tap a square' : 'free · ' + game.wildBalls + ' left'}</small></button>` : '') +
      (owned.length + passives.length || game.wildBalls ? '' : '<div class="hint" style="flex:1">Unlock talents with coins to use your energy!</div>');
    $$('[data-ab]').forEach(b => b.onclick = () => useAbility(b.dataset.ab));
    { const sb = $('#sleightRandom'); if (sb) sb.onclick = () => {
      if (busy || !game.redrawChoice) return;
      A.play('click'); const ev = game.randomRedraw(); saveGame(); play(ev);
    }; }
    $$('.card').forEach(c => c.classList.toggle('choosing', !!game.redrawChoice));
    { const wb = $('#wildBallBtn'); if (wb) wb.onclick = () => {
      if (busy || target) return;
      if (game.wildArmed) { game.wildArmed = false; game.wildBalls++; refresh(); return; } // tap again to cancel
      if (game.useWildBall()) { A.play('ability'); vibrate('ability'); toast('Wild Ball! Tap any open number to daub it.', '🔮'); saveGame(); refresh(); }
    }; }
    // hints
    let hint = '';
    if (game.redrawChoice) hint = '🃏 Tap an open number for your redraw, or 🎲 Random';
    else if (game.wildArmed) hint = '🔮 Wild Ball: tap any open number to daub it';
    else if (game.sleight > 0) hint = '🃏 Tap any open number to swap the ball into it';
    else if (game.lineBlasts.length) hint = `💥 Line Blast ready on your next ${game.lineBlasts.length > 1 ? game.lineBlasts.length + ' daubs' : 'daub'}`;
    else if (game.magnet > 0) hint = `🧲 Coin Magnet: ${game.magnet} draw${game.magnet > 1 ? 's' : ''} left`;
    else if (game.midas > 0) hint = `👑 Midas Touch: ${game.midas} daub${game.midas > 1 ? 's' : ''} left`;
    else if (!game.autoDaub && game.lastBall && game.hitsFor(game.lastBall).length) hint = `Find ${game.lastBall} on your card${game.cardCount > 1 ? 's' : ''}!`;
    else if (done) hint = game.missed() ? `${game.missed()} called number${game.missed() > 1 ? 's' : ''} still to daub, then tap FINISH` : 'No balls left. Tap FINISH to collect!';
    else if (game.redraws) hint = `🔁 ${game.redraws} free redraw${game.redraws > 1 ? 's' : ''} left`;
    $('#hint').textContent = hint;
    game.cards.forEach((c, k) => {
      const b = document.querySelectorAll('.card .cardbadge')[k];
      if (b) { b.style.display = c.bingos ? '' : 'none'; b.textContent = c.blackout ? '★ BLACKOUT' : c.bingos + ' BINGO' + (c.bingos > 1 ? 'S' : ''); }
    });
  }

  $('#wheel').onclick = () => {
    if (!game || busy) return;
    A.unlock();
    if (target) { toast('Finish choosing first (or Cancel).', '👆'); return; }
    if (game.redrawChoice) { toast('Sleight of Hand: tap an open number, or Random ball.', '🃏'); A.play('miss'); return; }
    if (game.pendingBombs && game.pendingBombs.length) { askBombs(); return; }
    if (!game.canDraw()) { askFinish(); return; }
    busy = true;
    const w = $('#wheel'); w.classList.remove('spin'); void w.offsetWidth; w.classList.add('spin');
    A.play('draw');
    const c = cage();
    (c ? c.spin(650) : new Promise(r => setTimeout(r, 420))).then(async () => {
      const ev = game.draw();
      saveGame();
      const first = ev.find(e => e.t === 'ball');
      if (c && first) { c.setLeft(game.ballsLeft(), game.ballsTotal); await c.release(ballColor(first.n), first.n, $('#curBall')); }
      busy = false;
      renderPeek();
      play(ev);
    });
  };
  // the lotto cage beside the DRAW button (made once the game screen has a size)
  let cageObj = null;
  function cage() {
    if (!cageObj && window.UBCage && $('#cage').clientWidth) cageObj = new window.UBCage($('#cage'));
    return cageObj;
  }

  function showBall(n, redraw) {
    const cb = $('#curBall');
    if (cb.textContent !== '?' && +cb.textContent) {
      const r = $('#recent');
      r.insertAdjacentHTML('afterbegin', `<div class="ball small" style="--bc:${ballColor(+cb.textContent)}">${cb.textContent}</div>`);
      while (r.children.length > 8) r.lastChild.remove();
    }
    cb.textContent = n; cb.style.setProperty('--bc', ballColor(n));
    cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop');
    $('#ballNote').textContent = redraw ? '🔁 Free redraw!' : (game.onField(n) ? '' : 'Not on your cards');
  }

  function rectOf(k, i) { const el = cellEls[k] && cellEls[k][i]; return el ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }; }
  function floater(k, i, text) {
    const r = rectOf(k, i), f = document.createElement('div'); f.className = 'floater';
    f.innerHTML = text; f.style.left = (r.left + r.width / 2 - 20) + 'px'; f.style.top = (r.top) + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  function fxAt(k, i, cls, glyph, ms) {
    const r = rectOf(k, i), f = document.createElement('div'); f.className = cls; f.textContent = glyph;
    f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top + r.height / 2) + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), ms || 800);
  }
  function banner(text, sub) {
    const b = document.createElement('div'); b.className = 'banner'; b.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
    document.body.appendChild(b); setTimeout(() => b.remove(), 1700);
  }
  function flash() { const f = document.createElement('div'); f.className = 'flashscreen'; document.body.appendChild(f); setTimeout(() => f.remove(), 500); }

  /** Animates a list of engine events one after another. */
  function play(ev) {
    let t = 0;
    const at = (ms, fn) => setTimeout(fn, ms);
    let bingoShown = 0;
    ev.forEach(e => {
      switch (e.t) {
        case 'ball': at(t, () => showBall(e.n, e.redraw)); t += e.redraw ? 450 : 120; break;
        case 'redraw': at(t, () => { $('#ballNote').textContent = `${e.missed} missed everything…`; A.play('miss'); }); t += 650; break;
        case 'daub': {
          const auto = e.src === 'draw';
          at(t, () => { drawCell(e.card, e.i); const el = cellEls[e.card][e.i]; el.classList.add('flash'); if (auto) A.play('daub'); });
          t += auto ? 90 : 70; break;
        }
        case 'coin': at(t, () => { floater(e.card, e.i, `+${e.coins} 🪙`); A.play('coin'); }); break;
        case 'golden': at(t, () => { floater(e.card, e.i, `+${e.coins} ⭐`); A.play('golden'); vibrate('ability'); }); break;
        case 'midas': at(t, () => floater(e.card, e.i, `+${e.coins} 👑`)); break;
        case 'magnet': at(t, () => { if (e.none) $('#ballNote').textContent = '🧲 No coin squares left'; else { drawCell(e.card, e.i); floater(e.card, e.i, `🧲 +${e.coins}`); A.play('coin'); } }); t += 150; break;
        case 'patience': at(t, () => { drawCell(e.card, e.i); cellEls[e.card][e.i].classList.add('flash'); }); t += 60; break;
        case 'bingo': at(t, () => {
          bingoShown++;
          e.cells.forEach(i => cellEls[e.card][i].classList.add('inline'));
          setTimeout(() => e.cells.forEach(i => cellEls[e.card][i] && cellEls[e.card][i].classList.remove('inline')), 1500);
          const c = document.querySelectorAll('.card')[e.card]; c.classList.remove('won'); void c.offsetWidth; c.classList.add('won');
          if (bingoShown === 1) { banner('BINGO!', `+${fmt(e.coins)} coins`); confetti(); A.play('bingo'); vibrate('bingo'); }
          floater(e.card, e.cells[Math.floor(e.cells.length / 2)], `+${fmt(e.coins)} ${e.jack ? '💰 x2' : '🎉'}`);
        }); t += 250; break;
        case 'segment': break;
        case 'blackout': at(t + 600, () => { banner('BLACKOUT!', `+${fmt(e.coins)} coins`); confetti(true); A.play('level'); vibrate('big'); }); t += 1200; break;
        case 'jackpot': at(t, () => toast('Jackpot! Every coin square on a card collected.', '💰')); break;
        case 'full': at(t, () => { A.play('full'); vibrate('full'); toast('Energy full! Pick a talent or hold it.', '⚡'); }); break;
        case 'bomb': at(t, () => { fxAt(e.card, e.i, 'boom', '💥', 650); A.play('bomb'); vibrate('big'); }); t += 250; break;
        case 'shrapnel': t += 150; break;
        case 'fuse': at(t, () => toast('A bomb\'s fuse ran out!', '💣')); break;
        case 'bombset': at(t, () => { drawCell(e.card, e.i); cellEls[e.card][e.i].classList.add('flash'); }); t += 120; break;
        case 'lightning': at(t, () => { flash(); A.play('lightning'); vibrate('big'); e.hits.forEach(h => fxAt(h.card, h.i, 'bolt', '⚡', 600)); }); t += 300; break;
        case 'meteor': at(t, () => { fxAt(e.card, e.i, 'meteorfx', '☄️', 750); A.play('meteor'); }); t += 700;
          at(t, () => { fxAt(e.card, e.i, 'boom', '💥', 700); flash(); vibrate('big'); toast('A meteor struck!', '☄️'); }); break;
        case 'lineblast': at(t, () => { fxAt(e.card, e.i, 'boom', { h: '↔️', v: '↕️', d1: '↘️', d2: '↙️' }[e.dir], 500); A.play('blast'); vibrate('ability'); }); t += 150; break;
        case 'chain': at(t, () => A.play('blast')); t += 120; break;
        case 'link': at(t, () => { drawCell(e.a.card, e.a.i); drawCell(e.b.card, e.b.i); }); break;
        case 'ability': at(t, () => { A.play('ability'); vibrate('ability'); }); break;
        case 'refund': at(t + 300, () => toast('Sleight of Hand: your energy came back!', '🃏')); break;
        case 'sleight': break;
        case 'redrawchoice': at(t, () => { $('#ballNote').textContent = '🃏 Your pick!'; banner('🃏 SLEIGHT OF HAND', 'Tap an open number or take a random ball'); A.play('ability'); vibrate('ability'); }); t += 300; break;
        case 'sleightpick': at(t + 140, () => { $('#ballNote').textContent = `🃏 You picked ${e.n}`; }); at(t, () => { if (e.stacked) toast(`${e.n} was still in the stack, so that ball will be wasted.`, '🃏'); }); break;
        case 'dud': at(t, () => { $('#ballNote').textContent = `${e.n} was already picked: wasted ball`; A.play('miss'); }); t += 300; break;
        case 'wildball': at(t, () => { fxAt(e.card, e.i, 'boom', '🔮', 600); A.play('blast'); }); break;
        case 'gilded': at(t, () => { banner('✨ GILDED BALL ✨', `${e.n} daubs the squares beside it too`); A.play('golden'); vibrate('ability'); e.hits.forEach(h => fxAt(h.card, h.i, 'boom', '✨', 700)); }); t += 500; break;
        case 'double': at(t, () => fxAt(e.card, e.i, 'boom', '✌️', 500)); t += 120; break;
        case 'streak': at(t, () => { const tt = D.TALENT[e.id]; toast(`Lucky Streak! Free ${tt.name}`, '🔥'); A.play('ability'); vibrate('ability'); }); t += 400; break;
        case 'lastball': at(t + 300, () => toast('That was the last ball!', '🎱')); break;
      }
    });
    at(t + 50, refresh);
    if (ev.some(e => e.t === 'bombarmed')) at(t + 150, askBombs);
    return t;
  }

  // Bomb level 2: a bomb has been daubed, so ask which way it blows
  let askingBomb = false;
  async function askBombs() {
    if (!game || askingBomb || !game.pendingBombs || !game.pendingBombs.length) return;
    askingBomb = true;
    const p = game.pendingBombs[0];
    const el = cellEls[p.card] && cellEls[p.card][p.i];
    if (el) el.classList.add('armed');
    vibrate('ability');
    const pattern = await dialog('<div class="big">💣</div><h2>Bomb triggered!</h2><p>Which way should it blow' + (game.cardCount > 1 ? ' on card ' + (p.card + 1) : '') + '?</p>',
      [{ label: '✚ Sides', cls: 'pink', value: 'plus' }, { label: '✖ Diagonals', cls: 'pink', value: 'x' }]);
    if (el) el.classList.remove('armed');
    askingBomb = false;
    const ev = game.detonate(pattern || 'plus');
    saveGame();
    play(ev);
    if (game.pendingBombs.length) setTimeout(askBombs, 900);
  }

  function onCellTap(k, i) {
    if (!game || busy) return;
    if (target && target.kind === 'card') { pickCard(k); return; }
    if (target && target.kind === 'chain') { chainTap(k, i); return; }
    if (target && target.kind === 'line') { lineTap(k, i); return; }
    const x = game.cards[k].cells[i];
    if (x.marked) return;
    const r = game.tap(k, i);
    if (r.ok) { play(r.ev); saveGame(); }
    else { const el = cellEls[k][i]; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); A.play('miss'); }
  }

  // ---------- abilities ----------
  function setTarget(t, text, btn) {
    target = t;
    $('#targetBar').classList.toggle('on', !!t);
    $('#targetTxt').textContent = text || '';
    $('#targetBtn').textContent = btn || 'Cancel';
    $$('.card').forEach(c => c.classList.toggle('target', !!t && t.kind === 'card'));
  }
  $('#targetBtn').onclick = () => {
    if (target && target.kind === 'chain' && target.pairs.length) { const pairs = target.pairs; setTarget(null); finishAbility('chain', { pairs }); return; }
    if (target && target.kind === 'line' && target.blasts.length) { const blasts = target.blasts; setTarget(null); finishAbility('line', { blasts }); return; }
    if (target && target.kind === 'chain' && target.first) { drawCell(target.first.card, target.first.i); }
    setTarget(null); refresh();
  };

  async function useAbility(id) {
    if (!game || !game.canUse(id) || target) return;
    A.play('click');
    const lvl = game.talents[id];
    if (id === 'bomb') {
      if (game.cardCount > 1) { setTarget({ kind: 'card', id }, '💣 Tap the card to plant a bomb on'); return; }
      return finishAbility('bomb', { card: 0 });
    }
    if (id === 'line') {
      const max = lvl >= 4 ? 2 : 1;
      setTarget({ kind: 'line', blasts: [], max, lvl }, `💥 Tap a square to blast${max > 1 ? ' (1/' + max + ')' : ''}`, 'Cancel');
      return;
    }
    if (id === 'chain') { setTarget({ kind: 'chain', pairs: [], max: lvl, first: null }, `🔗 Tap two open numbers to link them (0/${lvl} pairs)`, 'Cancel'); return; }
    finishAbility(id, {});
  }
  function pickCard(k) { setTarget(null); finishAbility('bomb', { card: k }); }
  async function lineTap(k, i) {
    const t = target;
    if (t.asking) return;
    let dir = null;
    if (Game.LINE_LEVELS[t.lvl].choose) {
      t.asking = true;
      dir = await dialog(`<div class="big">💥</div><h2>Line Blast</h2><p>Which way should it blast?</p>`,
        [{ label: '↔ Row', cls: 'pink', value: 'h' }, { label: '↕ Column', cls: 'pink', value: 'v' }, { label: '↘ Diagonal', cls: 'pink', value: 'd1' }, { label: '↙ Diagonal', cls: 'pink', value: 'd2' }, { label: 'Pick another square', cls: 'ghost', value: null }]);
      t.asking = false;
      if (target !== t || !dir) return;
    }
    t.blasts.push({ card: k, i, dir });
    A.play('click');
    if (t.blasts.length >= t.max) { const blasts = t.blasts; setTarget(null); finishAbility('line', { blasts }); }
    else setTarget(t, `💥 Tap a square to blast (${t.blasts.length + 1}/${t.max})`, 'Done');
  }
  function chainTap(k, i) {
    const x = game.cards[k].cells[i];
    if (x.marked || x.link >= 0) { A.play('miss'); return; }
    const t = target;
    if (t.first && t.first.card === k && t.first.i === i) return;
    if (!t.first) { t.first = { card: k, i }; cellEls[k][i].classList.add('inline'); A.play('click'); return; }
    t.pairs.push([t.first, { card: k, i }]);
    cellEls[t.first.card][t.first.i].classList.remove('inline');
    // show a temporary link while choosing
    [t.first, { card: k, i }].forEach(p => { const el = cellEls[p.card][p.i]; el.classList.add('linked'); el.style.setProperty('--lc', LINKCOL[(game._links || 0) + t.pairs.length]); });
    t.first = null; A.play('click');
    if (t.pairs.length >= t.max) { const pairs = t.pairs; setTarget(null); finishAbility('chain', { pairs }); }
    else setTarget(t, `🔗 Tap two open numbers to link them (${t.pairs.length}/${t.max} pairs)`, 'Done');
  }
  // Peek: shows the next balls; while a bury is left, tapping one sends it to the bottom of the pile.
  function renderPeek() {
    const row = $('#peekRow');
    const shown = (game && game.peekShown) || [];
    if (!shown.length) { row.innerHTML = ''; return; }
    const canBury = game.buryLeft > 0;
    row.innerHTML = '👀 Next: ' + shown.map(n => `<div class="ball small${canBury ? ' bury' : ''}" data-n="${n}" style="--bc:${ballColor(n)}">${n}</div>`).join('') +
      (canBury ? '<span class="peekhint">Tap one to send it to the bottom</span>' : '');
    if (canBury) row.querySelectorAll('.ball').forEach(b => b.onclick = () => {
      if (busy) return;
      const n = +b.dataset.n;
      if (game.bury(n)) { A.play('click'); toast(`${n} sent to the bottom of the pile`, '👀'); saveGame(); renderPeek(); }
    });
  }
  function finishAbility(id, params) {
    const r = game.use(id, params);
    if (!r.ok) { refresh(); return; }
    const t = D.TALENT[id];
    toast(`${t.name}!`, t.icon);
    if (r.peek) renderPeek();
    play(r.ev);
    saveGame();
  }

  // ---------- finishing ----------
  async function askFinish() {
    const m = game.missed();
    if (m && !game.autoDaub) {
      const v = await dialog(`<h2>Finish the game?</h2><p>You still have <b>${m}</b> called number${m > 1 ? 's' : ''} you haven't daubed.</p>`, [{ label: 'Let me look', cls: 'ghost', value: 0 }, { label: 'Finish', cls: 'pink', value: 1 }]);
      if (!v) return;
    }
    finishGame();
  }

  async function finishGame() {
    const s = game.finish();
    const g = game;
    localStorage.removeItem(GKEY);
    setTarget(null);
    try { Native.keepAwake(false); } catch (e) {}
    // apply to profile
    const st = P.stats;
    st.games++; st.cardsPlayed += g.cardCount;
    if (g.mode === 'big') { st.bigGames++; st.bigBingos += s.bingos; } else st.classicGames++;
    st.bingos += s.bingos; if (s.bingos) st.gamesWithBingo++;
    st.bestGameBingos = Math.max(st.bestGameBingos, s.bingos);
    st.bestGameCoins = Math.max(st.bestGameCoins, s.coins);
    st.coinsEarned += s.coins;
    ['coinSquares', 'goldenHits', 'bombs', 'strikes', 'meteors', 'abilities', 'purseProcs', 'jackpots', 'doubleBingos', 'goldTouch', 'quick15', 'quick10', 'lastBall', 'bullseye', 'fullHouses', 'blackouts', 'redraws']
      .forEach(k => { st[k] = (st[k] || 0) + (s.stats[k] || 0); });
    P.coins += s.coins;
    // levels
    const before = P.level; let lvlCoins = 0;
    if (P.level === 1) { P.l1games++; if (P.l1games >= 3) { P.level = 2; lvlCoins += D.RULES.levelUpCoins(2); } }
    else {
      P.xp += s.bingos;
      while (P.xp >= D.winsForLevel(P.level)) { P.xp -= D.winsForLevel(P.level); P.level++; lvlCoins += D.RULES.levelUpCoins(P.level); }
    }
    P.coins += lvlCoins; st.coinsEarned += lvlCoins;
    save();
    A.play(s.bingos ? 'bingo' : 'coin');
    const li = levelInfo();
    await dialog(`<div class="big">${s.bingos ? '🎉' : '🎱'}</div><h2>${s.bingos ? (s.bingos > 1 ? s.bingos + ' Bingos!' : 'Bingo!') : 'Game Over'}</h2>
      <div class="sumgrid"><span>Bingos</span><b>${s.bingos}</b>${s.blackouts ? `<span>Blackouts</span><b>${s.blackouts}</b>` : ''}
      <span>Coin squares</span><b>${s.stats.coinSquares}</b>${s.segments ? `<span>5-in-a-rows</span><b>${s.segments}</b>` : ''}
      <span>Abilities used</span><b>${s.stats.abilities}</b>${s.missed ? `<span>Missed daubs</span><b>${s.missed}</b>` : ''}
      <span style="font-size:20px">Coins won</span><b style="font-size:20px">${coin(s.coins)}</b></div>
      <div class="lvlbox">${esc(li.txt)}<div class="prog"><i style="width:${Math.min(100, 100 * li.have / li.need)}%"></i></div></div>`,
      [{ label: 'Home', cls: 'ghost', value: 'home' }, { label: 'Play again', cls: 'pink', value: 'again' }]).then(async v => {
      if (P.level > before) {
        A.play('level'); vibrate('level'); confetti(true);
        await dialog(`<div class="big">⭐</div><h2>Level ${P.level}!</h2><p>You levelled up${P.level - before > 1 ? ` ${P.level - before} times` : ''}!</p><p style="font-size:24px">+${coin(lvlCoins)}</p>
          ${P.level === 100 || P.level === 200 ? `<p><b>Heads up:</b> from now on games have fewer balls (${D.ballsFor('classic', P.level)} classic, ${D.ballsFor('big', P.level)} Big Board).</p>` : ''}`, [{ label: 'Awesome!', cls: 'pink', value: 1 }]);
      }
      const mile = claimMilestones();
      if (mile.length) await showMilestones(mile);
      if (P.settings.pusher && Math.random() < (D.perksFor(P.level).fortune ? PUSHER_CHANCE_FORTUNE : PUSHER_CHANCE)) await coinPusher();
      checkAch();
      pushScore();
      game = null;
      if (v === 'again') preGame(g.mode, g.cardCount); else show('home');
    });
  }

  $('#gBack').onclick = async () => {
    A.play('click');
    const v = await dialog('<h2>Paused</h2><p>Your game is saved. You can come back to it from the home screen.</p>', [{ label: 'Keep playing', cls: 'pink', value: 0 }, { label: 'Home', cls: 'ghost', value: 'home' }, { label: 'Settings', cls: 'ghost', value: 'set' }, { label: 'How to play', cls: 'ghost', value: 'how' }]);
    if (v === 'home') { saveGame(); setTarget(null); try { Native.keepAwake(false); } catch (e) {} game = null; show('home'); }
    if (v === 'set') { await settingsPopup(); }
    if (v === 'how') howToPlay();
  };
  async function settingsPopup() {
    const t = k => `<button class="${P.settings[k] ? 'on' : ''}" data-k="${k}">${{ music: '🎵 Music', sound: '🔊 Sound', vibrate: '📳 Vibration', autoDaub: '🤖 Auto-daub' }[k]}: ${P.settings[k] ? 'On' : 'Off'}</button>`;
    await dialog('<h2>Settings</h2><div class="choicegrid">' + ['music', 'sound', 'vibrate', 'autoDaub'].map(t).join('') + '</div>', [{ label: 'Done', cls: 'pink', value: 1 }], {
      onOpen: d => d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const k = b.dataset.k; P.settings[k] = !P.settings[k]; save();
        A.setMusic(P.settings.music); A.setSound(P.settings.sound); if (game) game.autoDaub = P.settings.autoDaub;
        b.classList.toggle('on', P.settings[k]); b.textContent = b.textContent.replace(/(On|Off)$/, P.settings[k] ? 'On' : 'Off');
      }),
    });
    refresh();
  }

  // ---------- confetti ----------
  function confetti(big) {
    const c = $('#confetti'), x = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const cols = ['#ff2d87', '#ffc531', '#31d1ff', '#7cff6b', '#a66bff', '#ff8a00', '#fff'];
    const parts = Array.from({ length: big ? 220 : 120 }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
      r: Math.random() * 6 + 4, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4,
    }));
    let f = 0;
    (function tick() {
      x.clearRect(0, 0, c.width, c.height);
      parts.forEach(p => { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
      if (++f < 110) requestAnimationFrame(tick); else x.clearRect(0, 0, c.width, c.height);
    })();
  }

  // ---------- quick guide ----------
  const GUIDES = {
    home: [
      ['coins', 'Your coins', 'Win coins from bingos, coin squares, level-ups, achievements and your daily bonus.'],
      ['profile', 'You!', 'Your picture. Tap it any time to see your stats, or change your name and picture.'],
      ['classic', 'Classic 5×5', 'The main game. Pick 1, 2 or 4 cards, then tap PLAY.'],
      ['big', 'Big Board 13×13', 'One giant card with numbers from 1 to 350 scattered anywhere. Bingos are rare, but each pays 2,000 coins.'],
      ['talents', 'Talents', 'Spend coins on 15 talents in three rows: Coin Master, Manipulator and Destroyer.'],
      ['skins', 'Skins', 'Collect themed card skins. Every skin you own goes in a lucky pool, and each card gets a random one every game.'],
      ['achievements', 'Achievements', '100 goals, each paying bonus coins. Some need a bit of luck!'],
      ['leaderboard', 'Leaderboard', 'See how you stack up against everyone else playing.'],
      ['settings', 'Settings', 'Music, sound, vibration, auto-daub, this guide, and Check for updates.'],
    ],
    game: [
      ['wheel', 'Draw a ball', 'Tap the wheel to draw. No timer, so go at your own pace.'],
      ['cards', 'Your cards', 'Tap the drawn number on your cards to daub it. Rows, columns and diagonals are all bingos, and cards keep going after a bingo. 🪙 squares pay coins!'],
      ['energy', 'Energy', 'Each number you daub from a ball adds energy: 10% with 1 card, 7% with 2 cards, 5% with 4 cards or the Big Board. At 50%, 75% and 100% you can use stronger talents, or hold it for later.'],
      ['abilities', 'Your talents', 'The 4 abilities you picked for this game appear here, plus your passives. Glowing ones are ready to use.'],
    ],
  };
  let guideStep = 0, guideName = null;
  function maybeGuide(name) { if (!P.guide[name] && !modalOpen() && (name !== 'home' || P.name)) runGuide(name); }
  function runGuide(name) { guideName = name; guideStep = 0; $('#guide').classList.add('on'); guideShow(); }
  function guideShow() {
    const steps = GUIDES[guideName], s = steps[guideStep];
    const el = document.querySelector(`#${guideName === 'home' ? 'home' : 'game'} [data-guide="${s[0]}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    setTimeout(() => {
      const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
      const h = $('#guide .hole');
      h.style.left = (r.left - 6) + 'px'; h.style.top = (r.top - 6) + 'px'; h.style.width = (r.width + 12) + 'px'; h.style.height = (r.height + 12) + 'px';
      const tip = $('#guide .tip');
      tip.querySelector('h4').textContent = s[1]; tip.querySelector('p').textContent = s[2];
      tip.querySelector('small').textContent = `${guideStep + 1} / ${steps.length}`;
      $('#gNext').textContent = guideStep === steps.length - 1 ? 'Got it!' : 'Next';
      const below = r.top + r.height / 2 < innerHeight / 2;
      tip.style.top = below ? Math.min(innerHeight - 190, r.top + r.height + 18) + 'px' : Math.max(10, r.top - 190) + 'px';
    }, 60);
  }
  function guideEnd() { $('#guide').classList.remove('on'); P.guide[guideName] = true; save(); }
  $('#gNext').onclick = () => { A.play('click'); if (++guideStep >= GUIDES[guideName].length) guideEnd(); else guideShow(); };
  $('#gSkip').onclick = () => { A.play('click'); guideEnd(); };

  // ---------- phone buttons & lifecycle ----------
  window.onBack = () => {
    if ($('#guide').classList.contains('on')) { guideEnd(); return true; }
    if (modalOpen()) { const c = JSON.parse($('#modal').dataset.cancel || 'null'); close(c); return true; }
    if (target) { $('#targetBtn').click(); return true; }
    if (screen === 'game') { $('#gBack').click(); return true; }
    if (screen === 'pusher') { $('#puDone').click(); return true; }
    if (screen !== 'home') { show('home'); return true; }
    return false;
  };
  window.onAppPause = () => { A.pauseAll(); saveGame(); };
  window.onAppResume = () => A.resume();
  document.addEventListener('visibilitychange', () => { if (document.hidden) A.pauseAll(); else A.resume(); });
  document.addEventListener('pointerdown', () => A.unlock(), { once: true });

  // ---------- boot ----------
  async function boot() {
    load();
    applySkin();
    A.setMusic(P.settings.music); A.setSound(P.settings.sound);
    show('home');
    if (!P.name) await askName(true);
    if (P.resetNotice) {
      const refund = P.resetNotice;
      delete P.resetNotice; save();
      await dialog(`<div class="big">🔄</div><h2>Talents reset!</h2><p>The talents have been rebalanced, so yours have been reset and every coin you spent on them has come back: <b>${fmt(refund)} coins</b>.</p><p>Open Talents to choose again.</p>`, [{ label: 'Great!', cls: 'pink', value: true }]);
    }
    { const mile = claimMilestones(); if (mile.length) await showMilestones(mile); }
    await daily();
    checkAch();
    renderHome();
    maybeGuide('home');
    pushScore();
  }
  window.UBApp = { get profile() { return P; }, get game() { return game; }, save, show, startGame, finishGame, refresh, runGuide, coinPusher };
  boot();
})();
