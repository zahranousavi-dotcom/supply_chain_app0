// ---------- LP: min c.x, rows {a:{idx:coef}, t:'<='|'>='|'==', b}, x>=0 (two-phase tableau, Bland) ----------
function lp(n, c, rows) {
  const m = rows.length; let nx = n; const slackOf = [], artOf = [];
  rows = rows.map(r => r.b < 0 ? { a: Object.fromEntries(Object.entries(r.a).map(([k, v]) => [k, -v])), b: -r.b, t: r.t === '<=' ? '>=' : r.t === '>=' ? '<=' : '==' } : r);
  rows.forEach((r, i) => { if (r.t !== '==') slackOf[i] = nx++; });
  rows.forEach((r, i) => { if (r.t !== '<=') artOf[i] = nx++; });
  const W = nx + 1, T = rows.map(() => new Float64Array(W)), basis = [];
  rows.forEach((r, i) => {
    for (const k in r.a) T[i][k] = r.a[k];
    if (r.t === '<=') { T[i][slackOf[i]] = 1; basis[i] = slackOf[i]; }
    if (r.t === '>=') { T[i][slackOf[i]] = -1; T[i][artOf[i]] = 1; basis[i] = artOf[i]; }
    if (r.t === '==') { T[i][artOf[i]] = 1; basis[i] = artOf[i]; }
    T[i][nx] = r.b;
  });
  const isArt = j => artOf.includes(j);
  function run(cost, allowArt) {
    for (let it = 0; it < 20000; it++) {
      const z = new Float64Array(W);
      for (let j = 0; j < nx; j++) z[j] = (cost[j] || 0);
      for (let i = 0; i < m; i++) { const cb = cost[basis[i]] || 0; if (cb) for (let j = 0; j <= nx; j++) z[j] -= cb * T[i][j]; }
      let e = -1;
      for (let j = 0; j < nx; j++) { if (!allowArt && isArt(j)) continue; if (z[j] < -1e-9) { e = j; break; } }
      if (e < 0) return -z[nx];
      let l = -1, best = Infinity;
      for (let i = 0; i < m; i++) if (T[i][e] > 1e-9) { const q = T[i][nx] / T[i][e]; if (q < best - 1e-12 || (Math.abs(q - best) < 1e-12 && basis[i] < basis[l])) { best = q; l = i; } }
      if (l < 0) return -Infinity;
      const p = T[l][e]; for (let j = 0; j <= nx; j++) T[l][j] /= p;
      for (let i = 0; i < m; i++) if (i !== l && Math.abs(T[i][e]) > 1e-12) { const f = T[i][e]; for (let j = 0; j <= nx; j++) T[i][j] -= f * T[l][j]; }
      basis[l] = e;
    }
    return NaN;
  }
  const c1 = {}; artOf.forEach(j => { if (j !== undefined) c1[j] = 1; });
  const ph1 = run(c1, true);
  if (!(ph1 < 1e-7)) return null;
  for (let i = 0; i < m; i++) if (isArt(basis[i])) { for (let j = 0; j < nx; j++) if (!isArt(j) && Math.abs(T[i][j]) > 1e-9) { const p = T[i][j]; for (let k = 0; k <= nx; k++) T[i][k] /= p; for (let r = 0; r < m; r++) if (r !== i) { const f = T[r][j]; if (Math.abs(f) > 1e-12) for (let k = 0; k <= nx; k++) T[r][k] -= f * T[i][k]; } basis[i] = j; break; } }
  const cost = {}; for (let j = 0; j < n; j++) cost[j] = c[j] || 0;
  const val = run(cost, false);
  const x = new Float64Array(n); basis.forEach((b, i) => { if (b < n) x[b] = T[i][nx]; });
  return { val, x };
}

// ---------- model ----------
function prep(d) {
  const I = d.fac.map(f => f.name), J = d.mkt.map(m => m.name), K = [...new Set(d.fac.map(f => f.co))];
  const cap = {}, own = {}; d.fac.forEach(f => { cap[f.name] = f.cap; own[f.name] = f.co; });
  const dem = {}; d.mkt.forEach(m => dem[m.name] = m.dem);
  const hav = (a, b) => { const r = x => x * Math.PI / 180, R = 3958.8, s = Math.sin((r(b[0]) - r(a[0])) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin((r(b[1]) - r(a[1])) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
  const dist = {}; let mx = 0;
  d.fac.forEach(f => { if (!f.imp) d.mkt.forEach(m => { dist[f.name + '|' + m.name] = hav([f.lat, f.lon], [m.lat, m.lon]); mx = Math.max(mx, dist[f.name + '|' + m.name]); }); });
  d.fac.forEach(f => { if (f.imp) J.forEach(j => dist[f.name + '|' + j] = mx); });
  const p = d.p, c = p.c, e = p.kappa * p.c;
  const ship = (i, j) => p.truckMile * dist[i + '|' + j] / p.truckLb;
  const D = J.reduce((s, j) => s + dem[j], 0);
  return { I, J, K, cap, own, dem, c, e, ship, D, share: d.share, p };
}
const fi = (M, i, j) => M.I.indexOf(i) * M.J.length + M.J.indexOf(j);

function prdm(M) {
  const nI = M.I.length, nJ = M.J.length, n = nI * nJ, c = [], rows = [];
  M.I.forEach(i => M.J.forEach(j => c[fi(M, i, j)] = M.c + M.ship(i, j)));
  M.J.forEach(j => { const a = {}; M.I.forEach(i => a[fi(M, i, j)] = 1); rows.push({ a, t: '>=', b: M.dem[j] }); });
  M.I.forEach(i => { const a = {}; M.J.forEach(j => a[fi(M, i, j)] = 1); rows.push({ a, t: '<=', b: M.cap[i] }); });
  M.K.forEach(k => M.J.forEach(j => { const a = {}; M.I.forEach(i => a[fi(M, i, j)] = (M.own[i] === k ? 1 : 0) - M.share[k]); rows.push({ a, t: '==', b: 0 }); }));
  const r = lp(n, c, rows); if (!r) return null;
  const F = {}; M.I.forEach(i => M.J.forEach(j => F[i + '|' + j] = r.x[fi(M, i, j)]));
  return { total: r.val, F };
}

function follower(M, S, alpha, theta, allowLost, prio = false) {
  const nI = M.I.length, nJ = M.J.length, nF = nI * nJ, n = nF + nI + nJ, c = [], rows = [];
  const Y = {}; M.I.forEach(i => Y[i] = (S[i] || 0) > 1e-9 ? 1 : 0);
  const Yb = {}; M.K.forEach(k => Yb[k] = M.I.some(i => M.own[i] === k && Y[i]) ? 1 : 0);
  M.I.forEach(i => M.J.forEach(j => c[fi(M, i, j)] = M.c + M.ship(i, j)));
  M.I.forEach((i, a) => c[nF + a] = M.e - M.c);
  M.J.forEach((j, b) => c[nF + nI + b] = M.p.lost);
  M.J.forEach((j, b) => { const a = {}; M.I.forEach(i => a[fi(M, i, j)] = 1); a[nF + nI + b] = 1; rows.push({ a, t: '==', b: M.dem[j] }); if (!allowLost) rows.push({ a: { [nF + nI + b]: 1 }, t: '==', b: 0 }); });
  M.I.forEach((i, a0) => {
    rows.push({ a: { [nF + a0]: 1 }, t: '<=', b: theta * M.cap[i] * (1 - Y[i]) });
    const a = {}; M.J.forEach(j => a[fi(M, i, j)] = 1); a[nF + a0] = -1; rows.push({ a, t: '<=', b: M.cap[i] * (1 - (S[i] || 0)) });
  });
  const a15 = {}; M.I.forEach((i, a0) => a15[nF + a0] = 1); M.J.forEach((j, b) => a15[nF + nI + b] = 1); rows.push({ a: a15, t: '<=', b: alpha * M.D });
  M.K.forEach(k => { if (Yb[k]) return; M.J.forEach(j => { const a = {}; M.I.forEach(i => a[fi(M, i, j)] = (M.own[i] === k ? 1 : 0) - M.share[k]); rows.push({ a, t: '>=', b: 0 }); }); });
  if (prio) { // Table 6: undisrupted plants of a disrupted company use at least the same overtime fraction as plants of undisrupted companies
    M.K.forEach(a => M.K.forEach(b => { if (a === b || !Yb[a] || Yb[b]) return;
      M.I.forEach((i, ia) => { if (M.own[i] !== a || Y[i]) return;
        M.I.forEach((k, kb) => { if (M.own[k] !== b) return;
          rows.push({ a: { [nF + ia]: 1 / M.cap[i], [nF + kb]: -1 / M.cap[k] }, t: '>=', b: 0 }); }); }); })); }
  const r = lp(n, c, rows); if (!r) return null;
  const F = {}, E = {}, L = {}; M.I.forEach((i, a) => { E[i] = r.x[nF + a]; M.J.forEach(j => F[i + '|' + j] = r.x[fi(M, i, j)]); }); M.J.forEach((j, b) => L[j] = r.x[nF + nI + b]);
  return { total: r.val, S, F, E, L };
}

// attacker: value function is convex in S for fixed Y -> maximum at a vertex of {sum q S = alpha D, lo<=S<=1}
function attack(M, alpha, theta, w, allowLost, forbid = [], prio = false) {
  const lo = 1 / M.p.bigM, tgt = alpha * M.D, I = M.I.filter(i => !forbid.includes(i)); let best = null;
  function subsets(k, start, cur, out) { if (cur.length === k) { out.push(cur.slice()); return; } for (let a = start; a < I.length; a++) { cur.push(I[a]); subsets(k, a + 1, cur, out); cur.pop(); } }
  for (let k = 1; k <= w; k++) {
    const subs = []; subsets(k, 0, [], subs);
    for (const Y of subs) for (const f of Y) {
      const others = Y.filter(x => x !== f);
      for (let mask = 0; mask < (1 << others.length); mask++) {
        const S = {}; let used = 0;
        others.forEach((o, b) => { S[o] = (mask >> b) & 1 ? 1 : lo; used += M.cap[o] * S[o]; });
        const sf = (tgt - used) / M.cap[f]; if (sf < lo - 1e-9 || sf > 1 + 1e-9) continue; S[f] = Math.min(1, Math.max(lo, sf));
        const r = follower(M, S, alpha, theta, allowLost, prio);
        if (r && (!best || r.total > best.total)) best = r;
      }
    }
  }
  return best;
}
const resil = (post, pre, a) => post - pre < 1e-9 ? 1 : (r => r / (r + 1))(a * pre / (post - pre));

