const BASE = 'https://v3.football.api-sports.io';
const TTL = 60 * 60 * 1000;
let cache = { at: 0, data: [] };
const probs = new Map();

async function api(path) {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('API_FOOTBALL_KEY manquante');
  const r = await fetch(BASE + path, { headers: { 'x-apisports-key': key } });
  if (!r.ok) throw new Error('API-Football HTTP ' + r.status);
  const j = await r.json();
  if (j.errors && Object.keys(j.errors).length) throw new Error('API-Football : ' + JSON.stringify(j.errors));
  return j.response || [];
}

const pct = s => (s ? parseFloat(String(s).replace('%', '')) / 100 : null);
const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function getProbs(id) {
  if (probs.has(id)) return probs.get(id);
  let p = { home: null, draw: null, away: null };
  try {
    const r = await api('/predictions?fixture=' + id);
    const c = r[0] && r[0].predictions && r[0].predictions.percent;
    if (c) p = { home: pct(c.home), draw: pct(c.draw), away: pct(c.away) };
  } catch (e) { return p; }
  probs.set(id, p);
  return p;
}

module.exports = async function () {
  if (Date.now() - cache.at < TTL) return cache.data;
  const league = process.env.FOOT_LEAGUE || '61';
  const season = process.env.FOOT_SEASON || '2026';
  const list = await api(`/fixtures?league=${league}&season=${season}&from=${day(-3)}&to=${day(7)}`);
  const out = [];
  for (const f of list) {
    const s = f.fixture.status.short;
    const final = ['FT', 'AET', 'PEN'].includes(s);
    if (!final && !['NS', 'TBD'].includes(s)) continue;
    const p = final ? { home: null, draw: null, away: null } : await getProbs(f.fixture.id);
    out.push({
      id: 'football-' + f.fixture.id, sport: 'football', league: f.league.name,
      home: f.teams.home.name, away: f.teams.away.name, kickoff: f.fixture.date,
      status: final ? 'final' : 'scheduled',
      home_score: final ? f.goals.home : null, away_score: final ? f.goals.away : null,
      p_home: p.home, p_draw: p.draw, p_away: p.away
    });
  }
  cache = { at: Date.now(), data: out };
  return out;
};
