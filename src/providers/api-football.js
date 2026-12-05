const BASE = "https://v3.football.api-sports.io";
const TTL = 3 * 60 * 60 * 1000;
let cache = { at: 0, data: null };

async function api(path) {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error("API_FOOTBALL_KEY manquante");
  const r = await fetch(BASE + path, { headers: { "x-apisports-key": key } });
  if (!r.ok) throw new Error("API-Football HTTP " + r.status);
  const j = await r.json();
  if (j.errors && Object.keys(j.errors).length) {
    throw new Error("API-Football : " + JSON.stringify(j.errors));
  }
  return j.response || [];
}

const pct = (s) => (s ? parseFloat(String(s).replace("%", "")) : null);

async function getFootData() {
  if (cache.data && Date.now() - cache.at < TTL) return cache.data;
  const league = process.env.FOOT_LEAGUE || "61";
  const season = process.env.FOOT_SEASON || "2026";
  const names = {};
  const remember = (t) => { names[String(t.id)] = t.name; return String(t.id); };

  const past = await api(`/fixtures?league=${league}&season=${season}&last=10`);
  const res = past
    .filter((f) => f.goals.home !== null && f.goals.away !== null)
    .map((f) => [remember(f.teams.home), remember(f.teams.away), f.goals.home, f.goals.away]);

  const next = await api(`/fixtures?league=${league}&season=${season}&next=10`);
  const g = [];
  for (const f of next) {
    const h = remember(f.teams.home);
    const a = remember(f.teams.away);
    let pH = null, pD = null, pA = null;
    try {
      const p = await api(`/predictions?fixture=${f.fixture.id}`);
      const percent = p[0] && p[0].predictions && p[0].predictions.percent;
      if (percent) { pH = pct(percent.home); pD = pct(percent.draw); pA = pct(percent.away); }
    } catch (e) {}
    g.push([h, a, f.fixture.date, pH, pD === null ? 0 : pD, pA]);
  }

  cache = { at: Date.now(), data: { res, names, g } };
  return cache.data;
}

module.exports = { name: "api-football", sport: "foot", get: getFootData };
