# Scoreline – backend

Comptes, abonnements Stripe, matchs et suivi réel du taux de réussite.

## Démarrer en local
1. `cp .env.example .env` puis remplir les valeurs.
2. `npm install && npm start` (Node 20 ou plus).

## Ce qu'il reste à brancher (je ne peux pas le faire à votre place)
1. **Fournisseur de données** : choisir une API sportive (par exemple API-Football pour le foot, une API NBA pour le basket), créer `src/providers/<nom>.js` qui renvoie des matchs au format décrit dans `src/data.js`, puis l'ajouter à `adapters`. Vérifier les conditions d'utilisation et le prix du plan.
2. **Stripe** : créer deux produits récurrents (Pro 9,99 €, Équipe 29 €), copier leurs `price_...` dans `.env`. Ajouter un endpoint webhook `https://votre-domaine/api/billing/webhook` avec les événements `checkout.session.completed` et `customer.subscription.created/updated/deleted`, et copier la clé `whsec_...`. Activer le portail client dans Stripe.
3. **Interface** : `public/index.html` est la maquette actuelle. Elle doit appeler l'API (`/api/auth/*`, `/api/matches`, `/api/picks`, `/api/billing/checkout`) à la place des données embarquées.
4. **Hébergement** : Render, Railway ou Fly.io avec un disque persistant pour `scoreline.db`, et HTTPS.

## API
- `POST /api/auth/register|login` → `{ token }`
- `GET /api/matches?sport=football|basketball` (Bearer) → matchs, 3 analyses/jour en plan gratuit
- `POST /api/picks` `{ match_id, pick:'home'|'draw'|'away', conf }`
- `GET /api/stats/me`, `GET /api/stats/model` (taux réel public)
- `POST /api/billing/checkout` `{ plan:'pro'|'team' }`, `POST /api/billing/portal`

## Honnêteté sur les 70 %
Le modèle enregistre son pronostic avant chaque match (`model_log`) et le résultat est fixé automatiquement. `/api/stats/model` donne le taux réel. N'annoncez à vos clients que ce chiffre mesuré, avec le nombre de matchs, jamais un objectif.
Prévoir aussi : mentions légales, CGV, RGPD, et un avertissement jeu responsable. Certains pays encadrent la promotion de pronostics sportifs.
