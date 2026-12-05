const BASE = 'https://v1.basketball.api-sports.io';
const TTL = 6 * 60 * 60 * 1000;
let cache = { at: 0, data: [] };

async function api(path) {
  const key = process.env.API_BASKETBALL_KEY;
  if (!key) throw new Error('API_BASKETBALL_KEY manquante');
  const r = await fetch(BASE + path, { headers: { 'x-apisports-key': key } });
  if (!r.ok) throw new Error('API-Basketball HTTP ' + r.status);
  const j = await r.json();
  if (j.errors && Object.keys(j.errors).length) throw new Error('API-Basketball : ' + JSON.stringify(j.errors));
  return j.response || [];
}

const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

module.exports = async function () {
  if (Date.now() - cache.at < TTL) return cache.data;
  const league = process.env.BASKET_LEAGUE || '12';
  const season = process.env.BASKET_SEASON || '2026-2027';
  const out = [];
  for (let i = -2; i <= 3; i++) {
    const list = await api(`/games?league=${league}&season=${season}&date=${day(i)}`);
    for (const g of list) {
      const s = g.status.short;
      const final = ['FT', 'AOT'].includes(s);
      if (!final && s !== 'NS') continue;
      out.push({
        id: 'basketball-' + g.id, sport: 'basketball', league: 'NBA',
        home: g.teams.home.name, away: g.teams.away.name, kickoff: g.date,
        status: final ? 'final' : 'scheduled',
        home_score: final ? g.scores.home.total : null, away_score: final ? g.scores.away.total : null,
        p_home: null, p_draw: null, p_away: null
      });
    }
  }
  cache = { at: Date.now(), data: out };
  return out;
};
