const Stripe = require('stripe');
const db = require('./db');
const { requireAuth } = require('./auth');
const router = require('express').Router();
const stripe = () => new Stripe(process.env.STRIPE_SECRET_KEY);
const PRICES = () => ({ pro: process.env.STRIPE_PRICE_PRO, team: process.env.STRIPE_PRICE_TEAM });
const planOf = priceId => Object.entries(PRICES()).find(([, v]) => v === priceId)?.[0] || 'free';

router.post('/checkout', requireAuth, async (req, res) => {
  const price = PRICES()[req.body.plan];
  if (!price) return res.status(400).json({ error: 'Formule inconnue.' });
  const s = await stripe().checkout.sessions.create({
    mode: 'subscription', line_items: [{ price, quantity: 1 }],
    customer: req.user.stripe_customer || undefined,
    customer_email: req.user.stripe_customer ? undefined : req.user.email,
    client_reference_id: String(req.user.id),
    success_url: process.env.APP_URL + '/?abonnement=ok', cancel_url: process.env.APP_URL + '/?abonnement=annule'
  });
  res.json({ url: s.url });
});

router.post('/portal', requireAuth, async (req, res) => {
  if (!req.user.stripe_customer) return res.status(400).json({ error: 'Aucun abonnement.' });
  const s = await stripe().billingPortal.sessions.create({ customer: req.user.stripe_customer, return_url: process.env.APP_URL });
  res.json({ url: s.url });
});

// Monté avec express.raw() dans server.js : Stripe signe le corps brut.
function webhook(req, res) {
  let ev;
  try { ev = stripe().webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return res.status(400).send('Signature invalide'); }
  const o = ev.data.object;
  if (ev.type === 'checkout.session.completed' && o.client_reference_id)
    db.prepare('UPDATE users SET stripe_customer=? WHERE id=?').run(o.customer, o.client_reference_id);
  if (ev.type === 'customer.subscription.created' || ev.type === 'customer.subscription.updated') {
    const active = ['active', 'trialing'].includes(o.status);
    db.prepare('UPDATE users SET plan=? WHERE stripe_customer=?').run(active ? planOf(o.items.data[0].price.id) : 'free', o.customer);
  }
  if (ev.type === 'customer.subscription.deleted')
    db.prepare("UPDATE users SET plan='free' WHERE stripe_customer=?").run(o.customer);
  res.json({ received: true });
}
module.exports = { router, webhook };
