// Online leaderboard: Firebase anonymous sign-in + Firestore, spoken to over plain HTTPS.
(function () {
  'use strict';
  const CFG = (window.UB_CONFIG || {}).firebase;
  const KEY = 'ub.auth';
  let auth = null;
  try { auth = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}

  function ready() { return !!(CFG && CFG.apiKey && CFG.projectId); }
  function save() { localStorage.setItem(KEY, JSON.stringify(auth)); }

  async function post(url, body, form) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: form ? body : JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && (j.error.message || j.error)) || ('HTTP ' + r.status));
    return j;
  }

  async function token() {
    if (!ready()) throw new Error('not set up');
    const now = Date.now();
    if (auth && auth.idToken && auth.exp > now + 60000) return auth.idToken;
    if (auth && auth.refresh) {
      try {
        const j = await post('https://securetoken.googleapis.com/v1/token?key=' + CFG.apiKey,
          'grant_type=refresh_token&refresh_token=' + encodeURIComponent(auth.refresh), true);
        auth = { uid: j.user_id, idToken: j.id_token, refresh: j.refresh_token, exp: now + (+j.expires_in) * 1000 };
        save(); return auth.idToken;
      } catch (e) { /* fall through and sign up again */ }
    }
    const j = await post('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CFG.apiKey, { returnSecureToken: true });
    auth = { uid: j.localId, idToken: j.idToken, refresh: j.refreshToken, exp: now + (+j.expiresIn) * 1000 };
    save(); return auth.idToken;
  }

  const base = () => 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents';

  /** Writes this phone's leaderboard entry. */
  async function submit(p) {
    const t = await token();
    const fields = {
      name: { stringValue: (p.name || 'Player').slice(0, 20) },
      level: { integerValue: String(p.level | 0) },
      bingos: { integerValue: String(p.stats.bingos | 0) },
      coinsEarned: { integerValue: String(p.stats.coinsEarned | 0) },
      games: { integerValue: String(p.stats.games | 0) },
      skin: { stringValue: p.skin || 'candy' },
      updated: { timestampValue: new Date().toISOString() },
    };
    if (p.avatarSmall) fields.avatar = { stringValue: p.avatarSmall };
    const r = await fetch(base() + '/players/' + auth.uid, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
      body: JSON.stringify({ fields }),
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error((j.error && j.error.message) || ('HTTP ' + r.status)); }
    return true;
  }

  /** Top players ordered by field ('level' | 'bingos' | 'coinsEarned'). */
  async function top(field, limit) {
    if (!ready()) throw new Error('not set up');
    const headers = { 'Content-Type': 'application/json' };
    try { headers.Authorization = 'Bearer ' + await token(); } catch (e) {}
    const r = await fetch(base() + ':runQuery', {
      method: 'POST', headers,
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'players' }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit: limit || 50 } }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j[0] && j[0].error && j[0].error.message) || (j.error && j.error.message) || ('HTTP ' + r.status));
    return j.filter(x => x.document).map(x => {
      const f = x.document.fields || {}, v = k => f[k] ? (f[k].stringValue !== undefined ? f[k].stringValue : +f[k].integerValue) : undefined;
      return { uid: x.document.name.split('/').pop(), name: v('name'), level: v('level') || 1, bingos: v('bingos') || 0,
        coinsEarned: v('coinsEarned') || 0, games: v('games') || 0, avatar: v('avatar'), skin: v('skin') };
    });
  }

  window.UBOnline = { ready, submit, top, uid: () => auth && auth.uid };
})();
