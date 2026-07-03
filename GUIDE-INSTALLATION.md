# Guide d'installation & déploiement — Mon Bao (Kumba)

Ce guide explique comment installer et déployer **tout le projet** : la base de données, le backend (agent WhatsApp) et le dashboard.

---

## 1. Architecture du projet

Le projet a **3 composants** :

```
┌──────────────────────┐      ┌──────────────────────┐
│   Dashboard (Vercel)  │────▶│   Backend (Render)    │
│   Next.js             │      │   Express + Node      │
│   /commandes, /relances│     │   webhook WhatsApp    │
└──────────┬───────────┘      └──────────┬───────────┘
           │                              │
           └──────────────┬───────────────┘
                          ▼
              ┌──────────────────────┐
              │  PostgreSQL (Render)  │
              │  base de données      │
              └──────────────────────┘
```

| Composant | Dossier | Hébergement | Rôle |
|---|---|---|---|
| **Backend** | `agent-baobab/` | Render (Web Service) | Agent IA Kumba, webhook WhatsApp, envoi de messages |
| **Dashboard** | `dashboard/` | Vercel | Interface : commandes, conversations, relances, clients livrés |
| **Base de données** | — | Render (PostgreSQL) | Stocke conversions, conversations, relances |

> ⚠️ Le backend ET le dashboard se connectent à **la même base PostgreSQL** (sur Render).

---

## 2. Comptes nécessaires (prérequis)

Avant de commencer, il faut un compte sur :
- **Render** (render.com) — backend + base de données
- **Vercel** (vercel.com) — dashboard
- **Meta for Developers** (developers.facebook.com) — WhatsApp Business Cloud API
- **Anthropic** (console.anthropic.com) — clé API Claude
- **Telegram** — un bot (via @BotFather) pour recevoir les notifications de commande
- **GitHub** — le code (le repo `Kumba`)

---

## 3. La base de données (PostgreSQL sur Render)

1. Sur Render → **New +** → **PostgreSQL**
2. Donne un nom (ex: `kumba-db`), choisis la région **Frankfurt** (proche CI), plan Free
3. Une fois créée, Render fournit 2 URLs de connexion :
   - **Internal Database URL** → à utiliser pour le **backend** (même région Render)
   - **External Database URL** → pour te connecter depuis ton PC (Prisma Studio, etc.)
4. Note cette URL → c'est ta variable **`DATABASE_URL`** (utilisée par le backend ET le dashboard)

> Le schéma (tables) est créé automatiquement par `prisma db push` au déploiement du backend (voir §4). Aucune migration manuelle à lancer.

---

## 4. Déploiement du BACKEND (Render)

### 4.1 Créer le service
1. Render → **New +** → **Web Service**
2. Connecte le repo GitHub `Kumba`
3. Configuration :

| Réglage | Valeur |
|---|---|
| **Root Directory** | `agent-baobab` |
| **Build Command** | `npm install && npx prisma generate && npx prisma db push` |
| **Start Command** | `npm start` |
| **Branch** | `main` |
| **Region** | Frankfurt (même que la base) |
| **Health Check Path** | `/health` |

> Le `npx prisma db push` du build applique le schéma à la base à chaque déploiement (crée/met à jour les tables).

### 4.2 Variables d'environnement (backend)

**Obligatoires :**
| Variable | Description |
|---|---|
| `DATABASE_URL` | Internal URL de la base PostgreSQL Render |
| `CLAUDE_API_KEY` | Clé API Anthropic (console.anthropic.com) |
| `WHATSAPP_PHONE_NUMBER_ID` | ID du numéro WhatsApp (Meta) |
| `WHATSAPP_ACCESS_TOKEN` | Token d'accès WhatsApp (Meta) |
| `WEBHOOK_VERIFY_TOKEN` | Mot de passe que TU choisis (pour valider le webhook Meta) |
| `TELEGRAM_BOT_TOKEN` | Token du bot Telegram (@BotFather) |
| `TELEGRAM_CHAT_ID` | Ton chat ID Telegram (pour recevoir les commandes) |

**Recommandées :**
| Variable | Description |
|---|---|
| `WHATSAPP_APP_SECRET` | Secret de l'app Meta (vérifie la signature des webhooks) |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | ID du compte WhatsApp Business |
| `CORS_ORIGIN` | URL du dashboard Vercel (ex: `https://kumba-dashboard.vercel.app`) |
| `NODE_ENV` | `production` |

**Optionnelles :**
| Variable | Défaut / note |
|---|---|
| `CLAUDE_MODEL` | défaut `claude-haiku-4-5` |
| `WHATSAPP_TEMPLATE_NAME` | nom d'un template de bienvenue (si utilisé) |
| `YVON_WHATSAPP_NUMBER` | ton numéro |
| `INTERNAL_API_KEY` | **sécurité** — voir §7 (laisser vide = protection inactive) |
| `PRODUCT_NAME`, `PRODUCT_CURRENCY`, `DELIVERY_ZONE` | infos produit secondaires |

> ⚠️ **Les PRIX de l'offre ne sont PAS dans les variables d'env.** Ils sont dans `agent-baobab/src/config/products.json` (Pack 4 Sachets, 20 000 / 16 000). Pour changer un prix, modifie ce fichier et redéploie.

> 🔒 Ne définis PAS `RENDER_EXTERNAL_HOSTNAME` — Render la fournit automatiquement.

### 4.3 Récupérer l'URL du backend
Après déploiement, Render donne une URL type `https://agent-baobab-backend.onrender.com`. Note-la → c'est `BACKEND_URL` pour le dashboard, et la base du webhook WhatsApp.

---

## 5. Déploiement du DASHBOARD (Vercel)

### 5.1 Créer le projet
1. Vercel → **Add New** → **Project** → importe le repo `Kumba`
2. Configuration :

| Réglage | Valeur |
|---|---|
| **Root Directory** | `dashboard` |
| **Framework Preset** | Next.js (auto-détecté) |
| **Build Command** | (laisser par défaut — utilise `prisma generate && next build`) |

### 5.2 Variables d'environnement (dashboard)

**Obligatoires (sans elles, la connexion est REFUSÉE) :**
| Variable | Description |
|---|---|
| `DATABASE_URL` | **La même** base PostgreSQL Render que le backend |
| `BACKEND_URL` | URL Render du backend (ex: `https://agent-baobab-backend.onrender.com`) |
| `DASHBOARD_EMAIL` | Email de connexion au dashboard (tu choisis) |
| `DASHBOARD_PASSWORD` | Mot de passe de connexion (tu choisis) |
| `JWT_SECRET` | Longue chaîne aléatoire secrète (sécurise les sessions) |

**Optionnelle :**
| Variable | Description |
|---|---|
| `INTERNAL_API_KEY` | **sécurité** — voir §7 (la même valeur que le backend, si activé) |

> 🔒 **Depuis l'audit sécurité, il n'y a PLUS de valeurs par défaut** pour `JWT_SECRET`, `DASHBOARD_EMAIL` et `DASHBOARD_PASSWORD`. Si l'une manque, le dashboard refuse toute connexion (comportement voulu : avant, le code contenait un secret public → n'importe qui pouvait forger un accès admin). Vérifie-les dans Vercel → Settings → Environment Variables **avant** de déployer.

> 🛡️ Le login est aussi protégé contre le brute-force : **5 tentatives max par 15 minutes** (ensuite erreur "Trop de tentatives").

---

## 6. Connecter WhatsApp (Meta)

Dans l'app Meta for Developers → produit **WhatsApp** :

1. **Webhook** :
   - Callback URL : `https://<ton-backend-render>.onrender.com/webhook`
   - Verify Token : la **même valeur** que `WEBHOOK_VERIFY_TOKEN` posée sur Render
   - Abonne-toi au champ **`messages`**
2. **Numéro** : ajoute/vérifie ton numéro WhatsApp Business
3. **Templates** : crée les 4 modèles de relance (voir le projet) :
   - `relance_nouvelles`, `relance_guide_pdf`, `relance_temoignage_video`, `relance_rachat`
   - Catégorie **Marketing**, langue **Français**

---

## 7. Activer la sécurité backend (optionnel mais recommandé)

Par défaut, les endpoints du backend sont **ouverts**. Pour les protéger (seul ton dashboard peut les appeler) :

1. Génère une longue chaîne aléatoire (ex: `kumba_a8f3k2p9x7m1q5w4z6`)
2. Pose la **même valeur** dans `INTERNAL_API_KEY` sur **Render** ET **Vercel**
3. Redéploie les deux

> Règle d'or : la **même valeur des 2 côtés**, ou **aucune des 2**. Si elle n'est définie que d'un côté, le backend rejette le dashboard. Pour désactiver : supprime la variable des 2 côtés.

> `/webhook` (Meta) et `/health` ne sont jamais bloqués.

---

## 8. Vidéos de témoignages (envoyées par Kumba)

Kumba envoie des **témoignages vidéo ciblés** pendant la vente (tag `[TEMOIGNAGE:<clé>]` dans ses réponses). Les vidéos sont **hébergées chez WhatsApp** (media IDs) — aucun stockage sur nos serveurs.

**Les 5 témoignages configurés** (angle digestion) :
| Clé | Pour quel client |
|---|---|
| `honte_social` | A honte de son ventre en public |
| `emotion` | Découragé, déjà déçu par d'autres produits |
| `progressif` | Sceptique / impatient |
| `liberte` | Digestion qui gâche vie sociale/travail |
| `autorite` | Veut une caution ("qui le recommande ?") |

**Pour changer/ajouter une vidéo :**
1. Compresser la vidéo **< 16 Mo** (limite WhatsApp) — ex. ffmpeg 720p
2. Uploader : `cd agent-baobab && node scripts/upload-testimonials.js <clé>=<chemin-vidéo>` (nécessite le `.env`)
3. Coller l'ID retourné dans `agent-baobab/src/config/testimonialVideos.json` (champ `id` de la clé)
4. Pour un **nouvel angle** (ex. énergie) : ajouter les entrées dans ce JSON **et** décrire les nouveaux tags dans `system-prompt.md`
5. Redéployer Render

> ⚠️ Les media IDs WhatsApp peuvent expirer après plusieurs mois. Si une vidéo ne part plus (voir logs Render), ré-uploader avec le script → nouveau ID. **Garde les fichiers vidéo compressés en local** (dossier `videos-compressees/`, non commité).

---

## 9. Développement en local

### Backend
```bash
cd agent-baobab
npm install
# crée un fichier .env (voir .env.example) avec au minimum :
#   DATABASE_URL, CLAUDE_API_KEY, WHATSAPP_*, WEBHOOK_VERIFY_TOKEN,
#   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
npx prisma generate
npm start          # démarre sur le port 3000
```

### Dashboard
```bash
cd dashboard
npm install
# crée .env.local avec : DATABASE_URL, BACKEND_URL, DASHBOARD_EMAIL,
#   DASHBOARD_PASSWORD, JWT_SECRET
npm run dev        # démarre sur le port 3001
```

> Pour tester le webhook WhatsApp en local, utilise **ngrok** (`ngrok http 3000`) et mets l'URL ngrok comme Callback URL dans Meta.

---

## 10. Modifier la base de données (schéma)

Le projet utilise **`prisma db push`** (pas de fichiers de migration).

1. Modifie `agent-baobab/prisma/schema.prisma` **ET** `dashboard/prisma/schema.prisma` (garde-les identiques pour les tables partagées)
2. En local : `npx prisma db push` (depuis le dossier concerné, avec une `DATABASE_URL` qui pointe vers la base)
3. En prod : le `db push` du build backend applique les changements au prochain déploiement Render

> ⚠️ `db push` peut **supprimer des colonnes/tables** si tu les retires du schéma. Sauvegarde si besoin.

> ℹ️ Le prochain déploiement ajoutera 2 **index** (`deliveredAt`, `createdAt`) sur la table Conversion — opération **non destructive** (accélère la page Vue d'ensemble et les relances).

---

## 11. Maintenance courante

| Tâche | Comment |
|---|---|
| **Exporter les conversions (CSV pour Facebook)** | Dashboard → page Commandes → bouton **CSV** (nouvelles) ou **Tout re-télécharger** |
| **Changer un prix** | Éditer `agent-baobab/src/config/products.json` → redéployer Render |
| **Changer le comportement de Kumba** | Éditer `agent-baobab/src/prompts/system-prompt.md` → redéployer Render |
| **Voir la base** | `cd agent-baobab && npm run db:studio` (avec l'External DATABASE_URL) |
| **Marquer un client livré** | Dashboard → Commandes → bouton **Livré** |
| **Relancer un client** | Dashboard → Clients Livrés → panneau Relances |
| **Voir les chiffres (CA, funnel, activité)** | Dashboard → bouton **📊 Stats** (page Vue d'ensemble) |
| **Changer une vidéo témoignage** | Voir §8 (upload → ID → `testimonialVideos.json` → redéployer) |

---

## 12. Ordre de déploiement recommandé

1. **Base PostgreSQL** (Render) → récupérer `DATABASE_URL`
2. **Backend** (Render) avec ses variables → récupérer son URL
3. **Dashboard** (Vercel) avec `BACKEND_URL` + `DATABASE_URL` + `JWT_SECRET` + `DASHBOARD_EMAIL`/`PASSWORD` → récupérer son URL
4. Mettre `CORS_ORIGIN` (URL dashboard) sur le backend → redéployer
5. **Webhook WhatsApp** (Meta) → pointer vers le backend
6. (Optionnel) Activer `INTERNAL_API_KEY` des 2 côtés

---

## 13. Dépannage rapide

| Problème | Piste |
|---|---|
| Le build Render échoue sur `prisma db push` | La base n'est pas joignable pendant le build → vérifier `DATABASE_URL` (Internal URL) |
| Le dashboard ne joint pas le backend | Vérifier `BACKEND_URL` (Vercel) et `CORS_ORIGIN` (Render) |
| Webhook WhatsApp refusé | Le `WEBHOOK_VERIFY_TOKEN` (Render) doit être identique à celui saisi dans Meta |
| **Impossible de se connecter ("Configuration serveur incomplète")** | `JWT_SECRET`, `DASHBOARD_EMAIL` ou `DASHBOARD_PASSWORD` manquant sur Vercel → les définir et redéployer |
| **"Trop de tentatives" au login (429)** | Protection brute-force : attendre ~15 minutes |
| Redirigé vers /login en boucle | `JWT_SECRET` non défini ou différent entre déploiements |
| Déconnecté après 7 jours | Normal : le token de session expire → se reconnecter |
| Backend rejette le dashboard (401) | `INTERNAL_API_KEY` posée d'un seul côté → mettre la même des 2 côtés, ou retirer |
| Relance vers un dormant ne part pas | Les 4 templates Meta doivent être **Approuvés** |
| Une vidéo témoignage ne part plus | Media ID expiré → ré-uploader (voir §8) |

---

*Projet : agent WhatsApp Kumba (Mon Bao) — backend `agent-baobab`, dashboard `dashboard`, base PostgreSQL Render.*
