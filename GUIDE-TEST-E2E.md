# 🧪 Guide de test End-to-End — Mon Bao (agent WhatsApp « Kumba »)

> **But de ce fichier :** te permettre (ou un assistant IA quelconque — Opus, etc.) de dérouler un test complet du système **le jour où tu seras prêt**, sans dépendre d'aucune conversation antérieure. Tout est ici, de A à Z.
>
> **À l'assistant qui lit ceci :** ce projet est un **agent de vente WhatsApp** nommé Kumba, qui vend des sachets de poudre de baobab (« Mon Bao ») en Côte d'Ivoire. Il est propulsé par **Claude `claude-haiku-4-5`** (le modèle de l'agent — indépendant du modèle qui te fait fonctionner, toi). Deux composants : un **backend** Node/Express (`agent-baobab/`) qui reçoit les webhooks WhatsApp, appelle Claude et répond ; un **dashboard** Next.js (`dashboard/`) pour le suivi. Base **PostgreSQL** partagée (Render). Ta mission, si on te demande d'aider au test : suivre ce guide étape par étape, faire exécuter les commandes à l'utilisateur, et l'aider à interpréter les résultats.

---

## 0. Ce qu'un test E2E doit valider ici

Le tunnel complet :
```
Message WhatsApp du client
   → webhook backend
   → Claude (Kumba) répond (ton humain, techniques de vente)
   → drip de témoignages vidéo selon la situation
   → détection de commande (nom/adresse/tél/quantité)
   → sauvegarde en base + notification Telegram
   → visible dans le dashboard (Commandes, Vue d'ensemble)
   → livraison marquée (Livré / Refusée)
   → relances (fenêtre 24h gratuite OU template payant)
```

---

## 1. Prérequis (à cocher AVANT de commencer)

- [ ] **Crédits sur le compte Anthropic** (console.anthropic.com) — l'agent utilise `claude-haiku-4-5`, très bon marché mais non gratuit. Sans crédits, Kumba renvoie un message d'erreur générique.
- [ ] **Backend accessible** : soit déployé sur Render, soit lancé en local (voir §3).
- [ ] **Numéro WhatsApp Business connecté** dans Meta (webhook branché sur le backend).
- [ ] **Un téléphone** avec WhatsApp pour envoyer les messages de test (un numéro qui **n'est pas** le numéro business).
- [ ] **Accès au dashboard** (déployé sur Vercel, ou lancé en local).
- [ ] **Le fichier `.env`** (à la racine) contient toutes les variables — c'est ton pense-bête. Voir aussi `GUIDE-INSTALLATION.md`.

> ⚠️ **Un vrai test E2E nécessite un envoi WhatsApp réel** (un message parti d'un téléphone, une réponse reçue). Un assistant IA **ne peut pas** simuler ça tout seul : il faut ton téléphone. L'IA peut piloter le reste (lancer le backend, lire les logs, vérifier la base, interpréter).

---

## 2. Deux modes de test

### Mode A — RÉEL (recommandé) : via WhatsApp, depuis ton téléphone
C'est le vrai test de bout en bout. Tu écris au numéro Mon Bao, Kumba répond. Tout le funnel est exercé. **C'est ce mode que décrit le scénario du §5.**

### Mode B — SIMULÉ (optionnel, sans téléphone) : injecter un faux webhook
Utile pour tester **la logique** (Claude, détection, base) sans WhatsApp. Limite : **l'envoi de la réponse échouera** (pas de vrai destinataire), mais Claude tourne et la base se remplit. À faire uniquement en **local, `NODE_ENV=development`** (la vérification de signature est alors contournée si aucun header de signature n'est envoyé).

Exemple de commande (backend lancé sur le port 3000) :
```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "object": "whatsapp_business_account",
    "entry": [{
      "id": "TEST_WABA",
      "changes": [{
        "field": "messages",
        "value": {
          "messaging_product": "whatsapp",
          "metadata": { "display_phone_number": "+225000000000", "phone_number_id": "TEST" },
          "messages": [{
            "from": "2250700000000",
            "id": "wamid.TEST_'$(date +%s)'",
            "timestamp": "'$(date +%s)'",
            "type": "text",
            "text": { "body": "Bonjour, j ai le ventre gonflé" }
          }]
        }
      }]
    }]
  }'
```
> Change le `id` (wamid) à **chaque** appel, sinon l'anti-doublon ignore le message. Regarde les logs backend pour voir Claude répondre.

---

## 3. Préparer l'environnement

### Option 1 — Tester le backend DÉPLOYÉ (Render)
Rien à lancer : assure-toi que le service Render tourne (dashboard Render → « Live »), et que le webhook Meta pointe dessus. Les logs se lisent dans Render → onglet **Logs**.

### Option 2 — Tester le backend en LOCAL
```bash
cd agent-baobab
npm install
# Le .env doit contenir au minimum :
#   CLAUDE_API_KEY, WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
#   WEBHOOK_VERIFY_TOKEN, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,
#   DATABASE_URL (⚠️ l'URL EXTERNE de la base Render pour joindre depuis ton PC)
npx prisma generate
npm start        # démarre sur le port 3000
```
Puis expose le port à Meta avec **ngrok** :
```bash
ngrok http 3000
```
→ mets l'URL ngrok `https://xxxx.ngrok.app/webhook` comme Callback URL dans Meta (avec le même `WEBHOOK_VERIFY_TOKEN`).

### Dashboard (pour voir les résultats)
- Déployé : ouvre l'URL Vercel, connecte-toi (`DASHBOARD_EMAIL` / `DASHBOARD_PASSWORD`).
- Local :
  ```bash
  cd dashboard
  npm install
  # .env.local : DATABASE_URL (externe), BACKEND_URL, JWT_SECRET, DASHBOARD_EMAIL, DASHBOARD_PASSWORD
  npm run dev      # port 3001
  ```

### Voir la base directement (optionnel)
```bash
cd agent-baobab
npm run db:studio   # ouvre Prisma Studio (avec DATABASE_URL externe)
```

---

## 4. Vérifier la santé avant de tester

- [ ] `GET /health` du backend renvoie 200. (`curl https://<backend>/health`)
- [ ] Le token WhatsApp est valide :
  ```bash
  cd agent-baobab
  # remplace les valeurs par celles du .env
  curl -s "https://graph.facebook.com/v21.0/<WHATSAPP_PHONE_NUMBER_ID>?fields=verified_name,quality_rating&access_token=<WHATSAPP_ACCESS_TOKEN>"
  ```
  → doit renvoyer `verified_name` et `quality_rating` (idéalement `GREEN`).
- [ ] Le dashboard se connecte et affiche les pages (Vue d'ensemble, Commandes, Clients Livrés, Relances).

---

## 5. SCÉNARIO E2E PRINCIPAL (mode réel)

> Envoie chaque message **depuis ton téléphone** vers le numéro Mon Bao. Après chaque réponse de Kumba, fais les vérifications indiquées. Les temps de réponse sont **volontairement humains** (quelques secondes) — c'est normal.

### Étape 1 — Premier contact
**Tu envoies :** `Bonjour`
**Attendu (Kumba) :** se présente UNE fois (« Bonjour ! C'est Kumba, conseillère… »), pose une question pour cerner le besoin. Réponse un peu posée (délai ~8-14 s : « premier contact »).
**Vérifie :**
- [ ] Logs backend : `🤖 Envoi à Claude...` puis `📊 Tokens: … in / … out | cache: …`
- [ ] Dashboard → **Conversations** : la conversation apparaît.

### Étape 2 — Le problème (déclenche l'expertise ciblée + preuve sociale)
**Tu envoies :** `J'ai souvent le ventre gonflé et lourd après manger`
**Attendu :** Kumba reformule avec empathie, relie au baobab (digestion), **peut** envoyer une image `[IMAGE:1A]` (tu reçois une image) et/ou commencer le **drip de témoignages** avec une vidéo ciblée (ex. « progressif » ou « emotion »).
**Vérifie :**
- [ ] Si une image/vidéo arrive : elle correspond au problème (digestion), pas autre chose.
- [ ] Logs : `🎥 Témoignage "…" envoyé` le cas échéant.

### Étape 3 — L'objection / l'hésitation (A.C.R.C. + drip)
**Tu envoies :** `Mais est-ce que ça marche vraiment ? J'ai déjà été déçu`
**Attendu :** Kumba **accueille** l'objection (ne contredit pas), honnête (« ça prend 2-3 semaines »), envoie **un** témoignage adapté (scepticisme/déception), puis **re-propose**. **Une seule vidéo à la fois.**
**Vérifie :**
- [ ] Pas deux vidéos d'un coup.
- [ ] La vidéo n'est pas une déjà envoyée à l'étape 2.

### Étape 4 — Le prix (signal d'achat proche)
**Tu envoies :** `c'est combien ?`
**Attendu :** Kumba annonce la **PROMO** : ~~prix barré~~ → **20 000 FCFA le pack de 4 sachets**, énumère la valeur (produit + accompagnement 24h/24 + livraison gratuite + paiement à la livraison), crée l'urgence. Peut envoyer un dernier témoignage.
**Vérifie :**
- [ ] Le prix n'est JAMAIS annoncé seul (toujours suivi de ce qui est inclus).
- [ ] Mentionne le **paiement à la livraison**.

### Étape 5 — La décision (closing → collecte)
**Tu envoies :** `ok je prends`
**Attendu :** Kumba **arrête de vendre** et passe à la **collecte** : demande le **nom** d'abord. Réponses plus **vives** (délai ~2-5 s : « collecte »).
**Vérifie :**
- [ ] Elle ne relance pas d'argument ni de vidéo après le « oui ».

### Étape 6 — Collecte des infos (une par une)
**Tu envoies (à la demande) :**
1. `Awa Traoré`
2. `Yopougon, vers le marché`
3. `0700000000` *(mets un vrai format ivoirien à ≥8 chiffres)*

**Attendu :** Kumba demande nom → adresse → téléphone → (nombre de packs), puis fait un **récap** (« Je récapitule : Awa, 1 pack (4 sachets), 20 000 FCFA, Yopougon, paiement à la livraison. C'est bon ? »).
**Vérifie :**
- [ ] Elle ne promet **pas** de délai précis (« demain ») → doit dire **« au plus vite »**.

### Étape 7 — Confirmation (déclenche la commande)
**Tu envoies :** `oui c'est bon`
**Attendu :** Kumba clôture chaleureusement.
**Vérifications CRITIQUES (le cœur du E2E) :**
- [ ] **Logs backend :** `📦 COMMANDE DÉTECTÉE !` puis `💾 Conversion sauvegardée en DB (ID: …)`
- [ ] **Telegram :** tu reçois la notification « 🆕 NOUVELLE COMMANDE BAOBAB » avec nom, téléphone, adresse, quantité, prix total.
- [ ] **Dashboard → Commandes :** une nouvelle ligne « Attente » avec Awa Traoré, montant 20 000.
- [ ] **Dashboard → Vue d'ensemble :** le compteur « Commandes » a augmenté.

### Étape 8 — Livraison (COD)
Dans le dashboard → **Commandes** :
- [ ] Clique **« Livré »** sur la commande → elle passe en vert « Livré », le compteur « Livrées » et le « CA livré » (Vue d'ensemble) augmentent.
- [ ] (Alternative) Clique **« Refusée »** sur une autre commande de test → elle passe en rouge, le compteur « Refusées » et le taux de fuite COD (Vue d'ensemble) apparaissent.

---

## 6. Vérifications par sous-système (tests ciblés)

### 6.1 Délais de réponse humains
- [ ] Premier message : réponse un peu lente (~8-14 s).
- [ ] Pendant la collecte (nom/adresse/tél) : réponses plus rapides (~2-5 s).
- Logs : `⏳ Attente X.Xs avant réponse (collecte: rapide / 1er contact: posé)`.

### 6.2 Prompt caching (coût)
- [ ] Dès le **2ᵉ** message d'une conversation, les logs montrent `cache: ~15000 lus (x0,1)` → le gros prompt vient du cache (économie ~90 % sur cette part). Si tu vois toujours `0 lus`, le cache ne prend pas (à investiguer).

### 6.3 Cohérence dans le temps (client qui revient)
- [ ] Réécris **plus tard** depuis le **même numéro** → Kumba t'accueille comme un **retour** (« content de vous revoir… »), ne rejoue pas le pitch de zéro, ne répète pas une urgence datée à l'identique.

### 6.4 Opt-out (STOP) — protège la note de qualité
**Tu envoies :** `stop` (ou « arrête de m'écrire »)
**Attendu :** Kumba répond **une** dernière fois poliment (« Pas de souci, je ne vous écrirai plus… ») puis silence.
**Vérifie :**
- [ ] Logs : `🚫 OPT-OUT détecté … → client marqué inactif`.
- [ ] Dashboard → **Clients Livrés** : ce client passe en **Inactif** (n'apparaît plus dans « Actifs »).

### 6.5 Surveillance de la qualité (alarme)
- [ ] Au démarrage du backend : log `📶 Surveillance qualité WhatsApp activée`. En cas de note ≠ GREEN, tu recevrais une **alerte Telegram** (contrôle toutes les 12h).

### 6.6 Relances / templates (⚠️ à tester séparément — voir §7)

---

## 7. TEST DES RELANCES (fenêtre 24h + templates Meta)

> Ce sous-système dépend de **templates approuvés côté Meta**. À vérifier AVANT.

### 7.1 Pré-requis Meta (dans WhatsApp Manager)
- [ ] 4 templates existent avec les **noms EXACTS** : `relance_nouvelles`, `relance_guide_pdf`, `relance_temoignage_video`, `relance_rachat`.
- [ ] Langue = **`fr`** (français), catégorie **Marketing**, statut **Approuvé**.
- [ ] **Corps 100 % statique** (aucune variable `{{1}}`) — le code envoie les templates **sans paramètre**. Une variable non fournie ⇒ erreur `132000`.
- [ ] Templates média : en-tête du **bon type** (`relance_guide_pdf` = **Document**, `relance_temoignage_video` = **Vidéo**).

### 7.2 Test « client actif » (fenêtre 24h ouverte = GRATUIT)
1. Écris au bot depuis ton téléphone (ouvre la fenêtre 24h).
2. Dashboard → **Clients Livrés** → sélectionne ce client → module **Relances**.
3. Lance une relance **« Prise de nouvelles »** (texte).
   - [ ] Tu reçois un message **personnalisé** (généré par Claude), instantané.
   - [ ] Logs : `📨 Relance "nouvelles" … (session, gratuit)`.
4. Lance **« Vidéo témoignage »** ou **« Guide PDF »** → choisis un fichier (<16 Mo).
   - [ ] Tu reçois le média.

### 7.3 Test « client dormant » (>24h = TEMPLATE payant)
1. Utilise un numéro qui **n'a pas écrit depuis >24h** (ou attends).
2. Lance **« Fin de cure / rachat »** (template texte).
   - [ ] Le template approuvé part.
   - [ ] Logs : `… (template)`. Coût ≈ 13,5 FCFA (marketing, CI).
3. Lance **« Guide PDF »** (template média) — **LE POINT LE PLUS INCERTAIN** :
   - [ ] Le PDF part via le template. Si erreur Meta dans les logs → l'en-tête média par **ID uploadé** pose problème ; envisager de passer par un **lien public** à la place.

### 7.4 Où voir le résultat
- [ ] Dashboard → la relance est tracée (historique « il y a X jours » par type) et ajoutée au fil de conversation.

---

## 8. Grille de résultats (à cocher le jour J)

| # | Test | OK ? | Notes |
|---|---|---|---|
| 1 | Premier contact + présentation | ☐ | |
| 2 | Expertise ciblée sur le problème | ☐ | |
| 3 | Image marketing pertinente | ☐ | |
| 4 | Drip témoignage : 1 vidéo, ciblée, pas de doublon | ☐ | |
| 5 | Objection gérée (A.C.R.C.) + re-close | ☐ | |
| 6 | Prix = promo + valeur du pack + paiement à la livraison | ☐ | |
| 7 | Closing → collecte (nom→adresse→tél→packs) | ☐ | |
| 8 | Récap avant validation, « au plus vite » (pas « demain ») | ☐ | |
| 9 | **Commande détectée** (logs) | ☐ | |
| 10 | **Notification Telegram** reçue | ☐ | |
| 11 | **Commande visible dans le dashboard** | ☐ | |
| 12 | Bouton **Livré** fonctionne (CA livré ↑) | ☐ | |
| 13 | Bouton **Refusée** fonctionne (fuite COD) | ☐ | |
| 14 | Délais humains (rapide en collecte) | ☐ | |
| 15 | Prompt caching actif (logs `cache: … lus`) | ☐ | |
| 16 | Client qui revient = accueilli comme retour | ☐ | |
| 17 | **STOP** → client marqué inactif + silence | ☐ | |
| 18 | Relance actif (gratuit, personnalisé) | ☐ | |
| 19 | Relance dormant (template) | ☐ | |
| 20 | Relance média template (le point à risque) | ☐ | |

---

## 9. Dépannage rapide

| Symptôme | Où regarder / cause probable |
|---|---|
| Kumba ne répond pas | Logs backend : webhook reçu ? `NODE_ENV` ? IA activée pour ce numéro ? (toggle IA dans le dashboard) |
| Réponse = « problème technique » | Crédits Anthropic épuisés, ou clé `CLAUDE_API_KEY` invalide |
| Webhook refusé par Meta | `WEBHOOK_VERIFY_TOKEN` (Render) ≠ celui saisi dans Meta |
| Commande non détectée | Le dernier message doit contenir ≥8 chiffres OU un mot de confirmation ; sinon la détection ne se déclenche pas (économie d'appels) |
| Pas de notif Telegram | `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` ; la commande est quand même en base |
| Commande absente du dashboard | `DATABASE_URL` : backend et dashboard doivent pointer la **même** base |
| Vidéo/PDF ne part pas | Fichier > 16 Mo ? media ID expiré ? (voir `PLAN-CONTINUITE.md` pour ré-uploader) |
| Template refusé (`132001`) | Nom de template inexact, ou langue ≠ `fr` |
| Template refusé (`132000`) | Le template contient une variable `{{1}}` non fournie → le rendre statique |
| Cache toujours à `0 lus` | Le system-prompt a peut-être changé entre deux appels, ou < 4096 tokens (peu probable ici) |
| Dashboard : « Configuration serveur incomplète » | `JWT_SECRET` / `DASHBOARD_EMAIL` / `DASHBOARD_PASSWORD` manquants sur Vercel |

---

## 10. Nettoyage après le test

Les messages/commandes de test polluent tes vraies stats. Pour les retirer :
- **Commandes de test** : dashboard → Commandes → bouton **Suppr** sur chaque ligne de test.
- **Conversations de test** : via Prisma Studio (`npm run db:studio`) → table `Conversation` → filtrer par `customerPhone` de test → supprimer. Idem tables `Conversion`, `Relance`, `ConversationSettings`.
- ⚠️ Ne supprime que les données de **ton numéro de test**.

---

## 11. Rappels importants

- **Coûts** : chaque message = un appel Claude Haiku (~quelques FCFA, réduit par le cache). Les envois WhatsApp dans la fenêtre 24h sont **gratuits** ; les templates (clients dormants) sont **payants** (~13,5 FCFA).
- **Le modèle de l'agent est `claude-haiku-4-5`** — il ne change pas selon l'assistant qui t'aide à tester.
- **Un test 100 % autonome par une IA est impossible** : il faut un vrai message WhatsApp depuis un téléphone. L'IA pilote et vérifie ; toi, tu envoies.

---

## 12. Fichiers de référence (dans ce dépôt)

| Fichier | Contenu |
|---|---|
| `GUIDE-INSTALLATION.md` | Déploiement Render + Vercel, toutes les variables d'env |
| `PLAN-CONTINUITE.md` | Que faire si le numéro WhatsApp est banni + ré-upload des vidéos |
| `REVUE-CODE.md` | Rapport d'audit du code (30 correctifs appliqués) |
| `.env` (racine, non commité) | Pense-bête central de toutes les variables |
| `agent-baobab/src/prompts/system-prompt.md` | Le cerveau de Kumba (personnalité, vente, règles) |
| `agent-baobab/src/config/testimonialVideos.json` | Les 5 témoignages vidéo (clés + IDs WhatsApp) |

---

*Dernière mise à jour du guide : 2026-06-30. Projet : agent WhatsApp Kumba (Mon Bao).*
