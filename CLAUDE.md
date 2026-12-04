# Algoplume · Administration

Site d'administration d'Algoplume. Ce dépôt est public : rien de confidentiel n'y entre (cahier des charges, emails, données, décisions internes, identifiants d'autres projets).

## Où sont les choses

- Ce dépôt : le code du site, ses tests, sa CI, sa publication sur GitHub Pages.
- Dépôt de l'app Algoplume, privé : le cahier des charges du site (`docs/admin-console.md`), l'API d'administration (`docs/api-administration.md`) et tout ce qui vit dans Supabase (migrations, réglages Auth, Edge Functions). Ce dépôt-ci n'a aucune migration ni dossier `supabase/`. Un besoin côté base ou API devient une PR séparée dans le dépôt de l'app, avec ses règles.
- Une session de travail sur ce site a donc besoin des deux dépôts.

## Architecture

- Site statique : Vite, React, TypeScript, React Router. Aucun serveur à nous.
- Supabase Auth pour la connexion (email et mot de passe, Google), avec les comptes de l'app.
- L'accès est décidé par l'API (`GET /admin`, puis `403 acces_reserve` pour tout autre compte). Le site ne fait que suivre ses réponses : il n'est pas une barrière de sécurité.
- Double authentification (TOTP, niveau aal2) exigée pour l'administration seulement. Un compte qui n'est pas administrateur n'est jamais invité à l'enrôler.
- Les écritures passent par l'API d'administration. Le site n'écrit jamais directement dans une table.

## Commandes

- `npm ci`, `npm run dev`, `npm run build`.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e`.
- Les tests de bout en bout tournent contre un faux Supabase (`e2e/faux-supabase.ts`), qui suit le contrat de l'API. Toute évolution de l'API s'y reporte dans la même PR.

## Règles

1. TypeScript strict, aucun `any`.
2. Aucun secret dans le dépôt. Seules l'adresse du projet et sa clé publique servent au site, par les variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY`. Jamais la clé `service_role` ni une clé secrète : le site refuse de démarrer avec.
3. Aucun email, jeton ou texte de nouvelle dans les journaux, la console ou les exports. Les comptes s'affichent sous un identifiant pseudonyme (`U-7F3A9C21`).
4. Le texte d'une nouvelle et tout ce qu'un lecteur a saisi s'affichent comme du texte, jamais comme du HTML.
5. L'identifiant de story figure dans chaque message de commit : `US-901: file des signalements`. Travail sans story : `LOT-<lettre>: ...`. Dépendances : `MAINT: ...`.
6. Chaque lot livre ses tests, dont le contrôle d'accès : compte non administrateur, session sans second facteur.
7. Interface, textes, commentaires et commits en français, typographie française, dates au format JJ/MM/AAAA.

## Façon de travailler

- Un lot à la fois, une branche `lot-<lettre>`, une PR vers `main`. Ne jamais commencer le lot suivant sans la validation de Bertrand.
- Avant d'écrire le code d'un lot : lister ce qu'il faut de Bertrand et poser les questions sur les points flous.
