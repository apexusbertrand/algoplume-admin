# Algoplume · Administration

Site d'administration d'Algoplume, réservé aux comptes administrateurs. Il sert aujourd'hui à traiter les signalements de nouvelles.

C'est un site statique (React, TypeScript, Vite) publié sur GitHub Pages. Il n'a pas de serveur propre : le navigateur parle directement au projet Supabase d'Algoplume, avec la session de la personne connectée. Le contrôle d'accès est fait par l'API d'administration et par la base, pas par ce code. Sans compte administrateur, on ne voit que l'écran de connexion.

## Lancer en local

Prérequis : Node 22.

```sh
npm ci
cp .env.example .env.local   # adresse du projet et clé publique
npm run dev                  # http://localhost:5173
```

## Vérifier

```sh
npm run typecheck
npm run lint
npm test          # tests unitaires
npm run e2e       # tests de bout en bout, contre un faux Supabase
```

## Publier

Chaque fusion dans `main` publie le site par le workflow « Déploiement GitHub Pages ». Il lit deux variables du dépôt (pas des secrets) : `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY`.
