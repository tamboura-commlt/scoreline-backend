require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const db = require('./db');
const auth = require('./auth');
const billing = require('./billing');
const data = require('./data');
const { form, predict } = require('./model');

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET manquant dans .env');
const app = express();
app.use(cors({ origin: process.env.APP_URL }));
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), billing.webhook);
app.use(express.json());
app.use('/api/auth', auth.router);
app.use('/api/billing', billing.router);

const FREE_DAILY = 3;
const day = () => new Date().toISOString().slice(0, 10);
const views = new Map(); // `${userId}:${date}` -> Set(matchId)

// Liste des matchs à venir. Le plan gratuit voit 3 analyses détaillées par jour.
app.get('/api/matches', auth.requireAuth, (req, res) => {
  const sport = req.query.sport === 'basketball' ? 'basketball' : 'football';
  const rows = db.prepare("SELECT * FROM matches WHERE sport=? AND status='scheduled' AND datetime(kickoff)>datetime('now') ORDER BY kickoff LIMIT 30").all(sport);
  const f = form(sport), key = req.user.id + ':' + day();
  const seen = views.get(key) || new Set(); views.set(key, seen);
  const out = rows.map(m => {
    const base = { id: m.id, league: m.league, home: m.home, away: m.away, kickoff: m.kickoff };
    const allowed = req.user.plan !== 'free' || seen.has(m.id) || seen.size < FREE_DAILY;
    if (!allowed) return { ...base, locked: true };
    if (req.user.plan === 'free') seen.add(m.id);
    const p = predict(m, f);
    return { ...base, locked: false, prob: { home: p.home, draw: p.draw, away: p.away }, pick: p.pick, conf: p.conf };
  });
  res.json({ plan: req.user.plan, matches: out });
});

app.post('/api/picks', auth.requireAuth, (req, res) => {
  const { match_id, pick, conf } = req.body || {};
  const m = db.prepare("SELECT id FROM matches WHERE id=? AND status='scheduled' AND datetime(kickoff)>datetime('now')").get(match_id);
  if (!m || !['home', 'draw', 'away'].includes(pick)) return res.status(400).json({ error: 'Pronostic invalide ou match commencé.' });
  db.prepare('INSERT OR REPLACE INTO picks(user_id,match_id,pick,conf,created) VALUES(?,?,?,?,?)')
    .run(req.user.id, match_id, pick, Number(conf) || 0, Date.now());
  res.json({ ok: true });
});

const rate = rows => { const ok = rows.filter(r => r.result === 'ok').length, n = rows.filter(r => r.result).length; return { total: rows.length, settled: n, correct: ok, rate: n ? ok / n : null }; };
app.get('/api/stats/me', auth.requireAuth, (req, res) =>
  res.json(rate(db.prepare('SELECT result FROM picks WHERE user_id=?').all(req.user.id))));
// Taux réel du modèle, public : seuls les pronostics enregistrés avant le coup d'envoi comptent.
app.get('/api/stats/model', (_req, res) => res.json(rate(db.prepare('SELECT result FROM model_log').all())));

app.use(express.static('public'));
app.listen(process.env.PORT || 3000, () => console.log('Scoreline prêt'));
cron.schedule('*/30 * * * *', () => data.sync().catch(console.error));
data.sync().catch(console.error);
