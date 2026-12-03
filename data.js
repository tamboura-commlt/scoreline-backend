// Récupération des matchs et résultats. À adapter au fournisseur choisi (voir README).
const db = require('./db');
const { form, predict } = require('./model');

// Un adaptateur renvoie une liste de matchs normalisés :
// { id, sport:'football'|'basketball', league, home, away, kickoff(ISO), status:'scheduled'|'final',
//   home_score, away_score, p_home, p_draw, p_away }   (probabilités entre 0 et 1, ou null)
const adapters = [
  // Exemple à compléter : require('./providers/monFournisseur')
];

const upsert = db.prepare(`INSERT INTO matches(id,sport,league,home,away,kickoff,p_home,p_draw,p_away,status,home_score,away_score)
 VALUES(@id,@sport,@league,@home,@away,@kickoff,@p_home,@p_draw,@p_away,@status,@home_score,@away_score)
 ON CONFLICT(id) DO UPDATE SET p_home=excluded.p_home,p_draw=excluded.p_draw,p_away=excluded.p_away,
 status=excluded.status,home_score=excluded.home_score,away_score=excluded.away_score,kickoff=excluded.kickoff`);

function outcome(m) { return m.home_score > m.away_score ? 'home' : m.home_score < m.away_score ? 'away' : 'draw'; }

function resolve() {
  const done = db.prepare("SELECT * FROM matches WHERE status='final' AND home_score IS NOT NULL").all();
  const up = db.prepare("UPDATE picks SET result=CASE WHEN pick=? THEN 'ok' ELSE 'ko' END WHERE match_id=? AND result IS NULL");
  const upm = db.prepare("UPDATE model_log SET result=CASE WHEN pick=? THEN 'ok' ELSE 'ko' END WHERE match_id=? AND result IS NULL");
  for (const m of done) { up.run(outcome(m), m.id); upm.run(outcome(m), m.id); }
}

// Enregistre le pronostic du modèle AVANT le match : c'est ce qui rend le taux de réussite vérifiable.
function logModelPicks() {
  const sc = db.prepare("SELECT * FROM matches WHERE status='scheduled' AND datetime(kickoff)>datetime('now')").all();
  const ins = db.prepare('INSERT OR IGNORE INTO model_log(match_id,pick,conf) VALUES(?,?,?)');
  const cache = {};
  for (const m of sc) {
    cache[m.sport] = cache[m.sport] || form(m.sport);
    const p = predict(m, cache[m.sport]);
    ins.run(m.id, p.pick, p.conf);
  }
}

async function sync() {
  for (const a of adapters) {
    try { for (const m of await a()) upsert.run({ league: null, p_home: null, p_draw: null, p_away: null, home_score: null, away_score: null, ...m }); }
    catch (e) { console.error('Erreur fournisseur :', e.message); }
  }
  resolve(); logModelPicks();
}
module.exports = { sync };
