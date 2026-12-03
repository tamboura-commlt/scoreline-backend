const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const router = require('express').Router();
const sign = u => jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '30d' });

router.post('/register', (req, res) => {
  const { email, password } = req.body || {};
  if (!/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 8)
    return res.status(400).json({ error: 'Email invalide ou mot de passe de moins de 8 caractères.' });
  try {
    const info = db.prepare('INSERT INTO users(email,hash,created) VALUES(?,?,?)')
      .run(email.toLowerCase(), bcrypt.hashSync(password, 12), Date.now());
    res.json({ token: sign({ id: info.lastInsertRowid }) });
  } catch { res.status(409).json({ error: 'Cet email est déjà utilisé.' }); }
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=?').get((email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(password || '', u.hash))
    return res.status(401).json({ error: 'Email ou mot de passe incorrect.' });
  res.json({ token: sign(u) });
});

function requireAuth(req, res, next) {
  try {
    const t = (req.headers.authorization || '').replace('Bearer ', '');
    const { id } = jwt.verify(t, process.env.JWT_SECRET);
    req.user = db.prepare('SELECT id,email,plan,stripe_customer FROM users WHERE id=?').get(id);
    if (!req.user) throw new Error();
    next();
  } catch { res.status(401).json({ error: 'Connexion requise.' }); }
}
module.exports = { router, requireAuth };
