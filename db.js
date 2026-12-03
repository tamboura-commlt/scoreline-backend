const Database = require('better-sqlite3');
const db = new Database(process.env.DB_PATH || 'scoreline.db');
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free', stripe_customer TEXT, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS matches(
  id TEXT PRIMARY KEY, sport TEXT NOT NULL, league TEXT, home TEXT NOT NULL, away TEXT NOT NULL,
  kickoff TEXT NOT NULL, p_home REAL, p_draw REAL, p_away REAL,
  status TEXT NOT NULL DEFAULT 'scheduled', home_score INTEGER, away_score INTEGER);
CREATE TABLE IF NOT EXISTS picks(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, match_id TEXT NOT NULL,
  pick TEXT NOT NULL CHECK(pick IN ('home','draw','away')), conf REAL NOT NULL,
  result TEXT CHECK(result IN ('ok','ko')), created INTEGER NOT NULL,
  UNIQUE(user_id, match_id));
CREATE TABLE IF NOT EXISTS model_log(
  match_id TEXT PRIMARY KEY, pick TEXT NOT NULL, conf REAL NOT NULL, result TEXT);
CREATE INDEX IF NOT EXISTS idx_matches_sport ON matches(sport, kickoff);
`);
module.exports = db;
