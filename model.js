// Modèle : probabilité de base du fournisseur, ajustée par la forme récente (différence de buts/points).
const db = require('./db');
const K = { football: 0.12, basketball: 0.035 };

function form(sport) {
  const rows = db.prepare(`SELECT home,away,home_score h,away_score a FROM matches
    WHERE sport=? AND status='final' ORDER BY kickoff DESC LIMIT 400`).all(sport);
  const f = {}, n = {};
  for (const r of rows) {
    const d = r.h - r.a;
    f[r.home] = (f[r.home] || 0) + d; f[r.away] = (f[r.away] || 0) - d;
    n[r.home] = (n[r.home] || 0) + 1; n[r.away] = (n[r.away] || 0) + 1;
  }
  for (const t in f) f[t] /= n[t];
  return f;
}

function predict(m, f) {
  const foot = m.sport === 'football';
  const hasP = m.p_home != null && m.p_away != null;
  const two = hasP ? m.p_home / (m.p_home + m.p_away) : 0.58;
  let l = Math.log(two / (1 - two));
  l += K[m.sport] * ((f[m.home] || 0) - (f[m.away] || 0));
  const p = 1 / (1 + Math.exp(-l));
  const d = foot ? (m.p_draw != null ? m.p_draw : 0.25) : 0;
  const out = { home: p * (1 - d), draw: d, away: (1 - p) * (1 - d) };
  const best = Object.keys(out).reduce((a, b) => (out[a] >= out[b] ? a : b));
  return { ...out, pick: best, conf: out[best] };
}
module.exports = { form, predict };
