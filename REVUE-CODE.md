# 🔍 Revue de code — agent_wha

> Revue adversariale (Blind Hunter + Edge Case Hunter) par groupes.
> Sévérités : 🔴 Haute · 🟠 Moyenne · 🟡 Basse

## ✅ ÉTAT : TOUS LES PATCHS APPLIQUÉS (30/30) — 2026-06-30

Les 30 correctifs ci-dessous ont été appliqués et vérifiés (syntaxe des 20 fichiers JS,
tests backend, 2 schémas Prisma valides, tsc + build Next.js complet OK).
Restent uniquement les 2 **defer** (G1-6 sérialisation par client, G1-7 webhook multi-messages).

⚠️ **Avant déploiement Vercel :** `JWT_SECRET`, `DASHBOARD_EMAIL`, `DASHBOARD_PASSWORD`
doivent être définis (plus aucune valeur par défaut — sans elles, connexion refusée).

## 📊 Avancement

| Groupe | Périmètre | Statut | Patch | Defer |
|---|---|---|---|---|
| 1 | Backend agent — cœur runtime | ✅ Revu | 5 | 2 |
| 2 | Backend agent — config/entrée/scripts | ✅ Revu | 9 | 0 |
| 3 | Dashboard — routes API | ✅ Revu | 10 | 0 |
| 4 | Dashboard — pages + lib + middleware | ✅ Revu | 6 | 0 |
| | **TOTAL** | | **30** | **2** |

---

# Groupe 1 — Backend agent (cœur runtime)

Fichiers : `webhookHandler.js`, `claudeClient.js`, `whatsappClient.js`, `orderDetector.js`, `database/conversionsRepository.js`, `database/conversationsRepository.js`, `relanceHandler.js`

**Bilan : 0 decision-needed · 5 patch · 2 defer · 1 rejetée**

## 🔧 À corriger (patch)

### G1-1 · 🔴 HAUTE · `fullName.trim()` plante → commande perdue silencieusement
- **Fichier :** `agent-baobab/src/database/conversionsRepository.js:56` (+ `orderDetector.js:54-59`)
- **Source :** Blind + Edge (les 2)
- **Problème :** Si Claude renvoie `isComplete:true` avec `fullName:null` (le prompt autorise littéralement `"null"`), `null.trim()` lève une `TypeError`, avalée par le `catch (dbError)`. La commande n'est **ni sauvée ni notifiée**, et l'erreur **se répète à chaque message** suivant.
- **Fix :** valider `fullName && address && phone` (chaînes non vides) dans `detectOrder` **et** garde `(fullName||'').trim()` dans `saveConversion`.

### G1-2 · 🟠 MOYENNE · `orderQuantity` non-entier → erreur Prisma `Int` → commande perdue
- **Fichier :** `agent-baobab/src/database/conversionsRepository.js:53` (+ `orderDetector.js:59`)
- **Source :** Edge
- **Problème :** Si Claude renvoie `"quantity":"2"` (chaîne) ou `1.5`, `packs` garde la valeur brute → Prisma rejette le champ `Int` → même `catch` silencieux → commande perdue.
- **Fix :** `const packs = Math.max(1, Math.trunc(Number(quantity)) || 1)`.

### G1-3 · 🟠 MOYENNE · `ordersDetectedCache` (Set sans TTL) bloque les rachats + croît sans limite
- **Fichier :** `agent-baobab/src/webhookHandler.js:19`
- **Source :** Blind
- **Problème :** Une fois un client ajouté, il n'en sort jamais → un client qui **revient racheter** ne déclenche plus la détection tant que le serveur tourne ; le Set grossit indéfiniment. Désaccord avec le dedup DB (fenêtre 14 j).
- **Fix :** remplacer par un `LRUCache` avec TTL (comme les autres caches), ou se reposer uniquement sur `hasRecentPendingOrder` (DB).

### G1-4 · 🟡 BASSE · `message.content[0].text` non gardé
- **Fichier :** `agent-baobab/src/claudeClient.js:62` et `:114`
- **Source :** Blind + Edge
- **Problème :** Réponse Claude au `content` vide ou premier bloc non-texte → `TypeError` évitable (transformée en message d'erreur client).
- **Fix :** `const block = message.content.find(b => b.type === 'text'); const responseText = block?.text ?? '';`

### G1-5 · 🟡 BASSE · `uploadWhatsAppMedia` sans timeout
- **Fichier :** `agent-baobab/src/whatsappClient.js:272`
- **Source :** Blind
- **Problème :** Seul appel en `fetch` brut sans timeout (les autres ont `API_TIMEOUT` 30s) → upload bloqué = attente infinie.
- **Fix :** `signal: AbortSignal.timeout(API_TIMEOUT)`.

## ⏸️ Reportées (defer)

### G1-6 · 🟠 MOYENNE-HAUTE · Messages concurrents du même client s'entrelacent
- **Fichier :** `agent-baobab/src/webhookHandler.js:213/258`
- **Source :** Edge
- **Problème :** Pas de sérialisation par numéro. Les messages en rafale (la norme sur WhatsApp) + le délai artificiel 3-10s rendent le chevauchement systématique → historique écrasé (last-writer-wins), **double réponse**, double détection de commande.
- **Pourquoi reportée :** le fix demande un choix de conception (sérialiser par `from` vs coalescer les messages). **À traiter en priorité.**

### G1-7 · 🟡 BASSE · Seul `value.messages[0]` traité (batch ignoré)
- **Fichier :** `agent-baobab/src/webhookHandler.js:187`
- **Source :** Edge
- **Problème :** Un webhook livrant plusieurs messages → les suivants sont ignorés. Rare sur le Cloud API.
- **Pourquoi reportée :** refactor plus large de la boucle webhook.

## 🗑️ Rejetée
- Découpage des tags `[IMAGE]`/`[TEMOIGNAGE]` via `replace` (Blind, basse) : **faux positif** — vérifié, fonctionne correctement même avec tags identiques.

---

# Groupe 2 — Backend agent (config / entrée / scripts)

Fichiers : `index.js`, `config.js`, `config/productConfig.js`, `config/testimonialVideos.js`, `database/prismaClient.js`, `followUpHandler.js`, `manualMessageHandler.js`, `orderForwarder.js`, `purchaseTracker.js`, `telegramClient.js`, `scripts/export-csv.js`, `scripts/upload-testimonials.js`, `test/productConfig.test.js`

**Bilan : 0 decision-needed · 9 patch · 0 defer · 0 rejetée**

## 🔧 À corriger (patch)

### G2-1 · 🔴 HAUTE · `timingSafeEqual` plante sur signature de mauvaise longueur → crash / DoS non-authentifié
- **Fichier :** `agent-baobab/src/index.js:75` (`verifyWebhookSignature`)
- **Source :** Blind + Edge (les 2 — top priorité)
- **Problème :** En prod (`APP_SECRET` défini), un `POST /webhook` avec un header `x-hub-signature-256` de longueur ≠ 71 fait lever `RangeError: Input buffers must have the same byte length`. L'appel est synchrone dans le handler `async` (ligne 121) **sans try/catch**, aucun handler global `unhandledRejection` → la requête reste sans réponse (Meta réessaie) et le process peut planter. **Une seule requête forgée = DoS.**
- **Fix :** garde de longueur `if (Buffer.byteLength(signature) !== Buffer.byteLength(expectedSignature)) return false;` avant, et/ou try/catch retournant `false`.

### G2-2 · 🟠 MOYENNE · Injection Markdown Telegram → notification de commande perdue
- **Fichier :** `agent-baobab/src/orderForwarder.js:21` + `telegramClient.js:19`
- **Source :** Blind + Edge
- **Problème :** `fullName`/`address` (contrôlés par le client) sont interpolés dans un message envoyé en `parse_mode: 'Markdown'` sans échappement. Un nom/adresse avec `_ * [ \`` → Telegram renvoie 400 → `forwardOrderToYvon` jette → **la commande n'arrive jamais à Yvon** alors que le client a confirmé.
- **Fix :** échapper les champs client (MarkdownV2) ou retirer `parse_mode` pour les portions dynamiques.

### G2-3 · 🟠 MOYENNE · `trust proxy: true` → contournement du rate-limit
- **Fichier :** `agent-baobab/src/index.js:19`
- **Source :** Blind
- **Problème :** Faire confiance à tous les proxies → `X-Forwarded-For` pris du client tel quel → un attaquant fait tourner un faux IP par requête et ne touche jamais la limite 100/min.
- **Fix :** `app.set('trust proxy', 1)` (nombre de hops réel) au lieu de `true`.

### G2-4 · 🟠 MOYENNE · CORS `origin: '*'` avec `credentials: true`
- **Fichier :** `agent-baobab/src/index.js:23-26`
- **Source :** Blind
- **Problème :** Si `CORS_ORIGIN` non défini → `Access-Control-Allow-Origin: *` + `Allow-Credentials: true` : combinaison rejetée par les navigateurs (les appels crédentialés cassent) et défaut peu sûr.
- **Fix :** exiger un `corsOrigin` explicite (désactiver credentials ou échouer si absent) au lieu du `*`.

### G2-5 · 🟠 MOYENNE · Follow-up : envoi WhatsApp AVANT l'écrit DB + `conversionId` non typé → 500 et double envoi
- **Fichier :** `agent-baobab/src/followUpHandler.js:84-90` (+ validation `index.js:161`)
- **Source :** Edge
- **Problème :** L'endpoint ne valide que la présence de `conversionId` (pas le type). `Conversion.id` est `Int` → un `"123"` (chaîne) ou un id inexistant fait jeter `prisma.update` **après** que `sendWhatsAppMessage` a déjà envoyé → 500, et un retry **renvoie le message**. `followUpSentAt` jamais enregistré.
- **Fix :** convertir/valider `conversionId` en nombre à l'endpoint, et écrire/pré-vérifier la ligne **avant** d'envoyer le message.

### G2-6 · 🟡 BASSE · `manualMessageHandler` crée un 2e `PrismaClient` au lieu du singleton
- **Fichier :** `agent-baobab/src/manualMessageHandler.js:4`
- **Source :** Blind
- **Problème :** `new PrismaClient()` ouvre un pool de connexions séparé → aggrave l'épuisement des connexions (restarts serverless). Le singleton existe déjà (`database/prismaClient.js`).
- **Fix :** `import prisma from './database/prismaClient.js';`.

### G2-7 · 🟡 BASSE · `followUpHandler` : `indexOf` dans la boucle (O(n²) + faux sur doublons)
- **Fichier :** `agent-baobab/src/followUpHandler.js:133`
- **Source :** Blind
- **Problème :** `clients.indexOf(client) < clients.length - 1` pour décider du délai → O(n²) et logique fausse si deux clients identiques.
- **Fix :** utiliser l'index d'une boucle `for (let i…)`.

### G2-8 · 🟡 BASSE · `productConfig` plante au chargement si `products` est vide
- **Fichier :** `agent-baobab/src/config/productConfig.js:14-15`
- **Source :** Edge
- **Problème :** `products[0].price` → si `products: []` dans `products.json`, `TypeError` à l'import → tombe tous les modules qui importent `productConfig`. Latent (le JSON actuel a 1 entrée).
- **Fix :** valider `products.length > 0` et jeter une erreur de config claire.

### G2-9 · 🟡 BASSE · `escapeCSV` n'échappe ni `\r` ni l'injection de formule
- **Fichier :** `agent-baobab/scripts/export-csv.js` (`escapeCSV`)
- **Source :** Blind + Edge
- **Problème :** `\r` seul non échappé (corrompt la ligne dans certains parseurs) ; valeurs commençant par `= + - @` interprétées comme formules par un tableur. Impact faible (champs surtout hashés/numériques, script offline).
- **Fix :** ajouter `\r` aux déclencheurs ; préfixer les `= + - @` en tête par `'`.

---

# Groupe 3 — Dashboard (routes API)

20 routes `app/api/**` (commandes, relances, clients-livrés, conversations, stats, auth, debug).

**Bilan : 0 decision-needed · 10 patch · 0 defer · 1 rejetée**

> ✅ **Vérifié : `middleware.ts` impose le JWT sur toutes les routes `/api/*`** (sauf `/api/auth/login`). Donc **aucun bypass d'authentification** — les alertes "endpoint non protégé" du Blind Hunter sont **rejetées** (admin connecté requis). Les fuites debug sont réelles mais limitées à un admin authentifié (sévérité abaissée).

## 🔧 À corriger (patch)

### G3-1 · 🔴 HAUTE · Secret JWT de repli + mot de passe par défaut codés en dur
- **Fichier :** `dashboard/app/api/auth/login/route.ts:11-17` + `dashboard/middleware.ts:5`
- **Source :** Blind
- **Problème :** `JWT_SECRET || 'kumba-dashboard-secret-...-2025'` et `DASHBOARD_PASSWORD || 'changeme'`. Si les variables d'env ne sont **pas** définies, l'app tourne avec une **clé de signature publiquement connue** → n'importe qui peut **forger un token admin valide** et passer tout le middleware. Seulement un `console.warn`.
- **Fix :** **échouer au démarrage** si `JWT_SECRET`/`DASHBOARD_PASSWORD` manquent, au lieu d'un repli codé en dur. ⚠️ Vérifier d'abord que ces vars **sont bien définies sur Vercel**.

### G3-2 · 🟠 MOYENNE-HAUTE · `confirm-purchase` : race → lignes `Purchase` en double (revenu compté 2×)
- **Fichier :** `dashboard/app/api/commandes/[id]/confirm-purchase/route.ts`
- **Source :** Blind + Edge
- **Problème :** Deux `POST` concurrents (double-clic) passent tous deux le test `deliveryStatus !== 'delivered'` avant que l'un ne commit → deux `Purchase` créés (eventId diffère par la seconde) → **revenu doublé** / double export Meta. Même seconde → 500 (collision unique).
- **Fix :** garde atomique `updateMany({ where: { id, deliveryStatus: { not: 'delivered' } } })` dans une transaction, ne créer le `Purchase` que si une ligne a été modifiée.

### G3-3 · 🟠 MOYENNE · `export-csv` : GET à effet de bord + race + non borné
- **Fichier :** `dashboard/app/api/commandes/export-csv/route.ts`
- **Source :** Blind + Edge
- **Problème :** Un `GET` **modifie l'état** (`updateMany exportedAt`) → non idempotent (préfetch/retry marquent exporté) ; deux appels concurrents exportent **les mêmes lignes 2×** (double envoi Meta) ; aucun `take` → toute la table en mémoire.
- **Fix :** passer en `POST`, sélectionner+marquer dans une **transaction**, plafonner/streamer les gros exports.

### G3-4 · 🟠 MOYENNE · `stats` charge toute la table en mémoire à chaque refresh
- **Fichier :** `dashboard/app/api/stats/route.ts`
- **Source :** Blind
- **Problème :** `findMany` de **tous** les `InitiateCheckout` + 2 `findMany distinct` des conversations, filtrage/agrégation en JS, à chaque chargement (`force-dynamic`). Ne passe pas à l'échelle (mémoire/latence). *(Acceptable à faible volume actuel, mais à optimiser.)*
- **Fix :** pousser le filtre de dates + l'agrégation en SQL (`groupBy`/`aggregate` avec `where createdAt >= since`).

### G3-5 · 🟠 MOYENNE · `clients-livres` PATCH sur id inexistant → 500 au lieu de 404
- **Fichier :** `dashboard/app/api/clients-livres/[id]/route.ts`
- **Source :** Edge
- **Problème :** `findUnique` → `null`, `target?.customerPhoneRaw` falsy → branche `else` fait `update({ where: { id } })` → `P2025` → 500 générique. Un 404 propre était voulu.
- **Fix :** `if (!target) return 404` ; n'`updateMany` par téléphone que si `customerPhoneRaw` présent.

### G3-6 · 🟡 BASSE · `relances` : fenêtre de mois en heure locale vs timestamps UTC
- **Fichier :** `dashboard/app/api/relances/[month]/route.ts` + `relances/route.ts`
- **Source :** Edge
- **Problème :** `new Date(year, monthNum-1, 1)` crée des bornes en **minuit local**, mais `createdAt` est en UTC → sur un serveur non-UTC, les achats en bordure de mois sont mal classés. *(Render tourne en UTC → impact faible en pratique, mais code incorrect.)*
- **Fix :** construire les bornes avec `Date.UTC(...)` et grouper via les getters UTC.

### G3-7 · 🟡 BASSE · Routes `/api/debug` et `/api/debug-db` (fuite préfixe `DATABASE_URL` + dump PII non borné)
- **Fichier :** `dashboard/app/api/debug/route.ts`, `dashboard/app/api/debug-db/route.ts`
- **Source :** Blind + Edge
- **Problème :** `debug-db` renvoie `DATABASE_URL.substring(0,30)` (schéma/user/début mdp) + **toutes** les conversions sans limite ; `debug` révèle la présence des secrets + préfixe email. Derrière JWT (admin) donc pas public → sévérité abaissée, mais inutile en prod.
- **Fix :** **supprimer ces 2 routes** (ce sont des artefacts de dev).

### G3-8 · 🟡 BASSE · Login : comparaison non constant-time + pas de rate-limit
- **Fichier :** `dashboard/app/api/auth/login/route.ts:41`
- **Source :** Blind
- **Problème :** `email !== ... || password !== ...` (court-circuit, non timing-safe) et aucune limitation → brute-force possible (route login hors middleware).
- **Fix :** comparer avec `crypto.timingSafeEqual` + ajouter un rate-limit.

### G3-9 · 🟡 BASSE · `clients-livres` : `status` inconnu → renvoie tous (incl. inactifs)
- **Fichier :** `dashboard/app/api/clients-livres/route.ts`
- **Source :** Edge
- **Problème :** `?status=actif` (typo) ne matche ni `active` ni `inactive` → aucun filtre `isActive` → expose les inactifs (que le défaut voulait cacher), silencieusement.
- **Fix :** valider `status` contre une liste blanche, 400 sinon.

### G3-10 · 🟡 BASSE · Décodage `[phone]` malformé → 500 au lieu de 400
- **Fichier :** `dashboard/app/api/conversations/[phone]/{route,ai-toggle,send-manual}.ts`
- **Source :** Edge
- **Problème :** `decodeURIComponent('%')` jette `URIError` → 500 générique au lieu d'un 400 pour paramètre malformé.
- **Fix :** envelopper le décodage et renvoyer 400 sur `URIError`.

## 🗑️ Rejetée
- "Endpoints mutants/PII sans autorisation" (Blind, High) : **faux positif** — `middleware.ts` impose le JWT sur toutes les routes `/api/*`. Le Blind Hunter n'avait pas accès au projet.

---

# Groupe 4 — Dashboard (pages + lib + middleware + schéma)

Pages React (`page.tsx`), `middleware.ts`, `lib/*`, `prisma/schema.prisma`.

**Bilan : 0 decision-needed · 6 patch · 0 defer · 0 rejetée** *(le secret JWT de repli détecté ici = même que G3-1)*

## 🔧 À corriger (patch)

### G4-1 · 🟠 MOYENNE · 5 pages crashent (écran blanc) si l'API renvoie une erreur
- **Fichier :** `dashboard/app/page.tsx` (conversations + messages), `vue-ensemble/page.tsx` (stats), `relances/page.tsx`, `relances/[month]/page.tsx`
- **Source :** Blind + Edge (les 2, fortement)
- **Problème :** Ces `fetch` ne vérifient ni `res.ok` ni la forme. Sur une 500, l'API renvoie `{error:'Erreur serveur'}` → `setX(data)` stocke l'objet d'erreur → `.map`/`.reduce`/`data.kpis.x` jettent → **page blanche**. `commandes` et `clients-livres` se gardent déjà avec `Array.isArray` → ces 5 pages sont des **régressions** du pattern établi.
- **Fix :** vérifier `res.ok` + `setX(Array.isArray(data)?data:[])` / `setData(res.ok && json?.kpis ? json : null)`. (Pour `[month]`, `notamonth` dans l'URL = 400 → même crash.)

### G4-2 · 🟠 MOYENNE · Expiration du token pendant le polling → données figées, pas de redirection
- **Fichier :** `dashboard/middleware.ts:31` + pages avec polling
- **Source :** Edge
- **Problème :** À l'expiration du JWT, le middleware redirige les requêtes `/api/*` vers `/login` (307) ; le `fetch` suit la redirection et reçoit du **HTML** (200) → `res.json()` jette → avalé par le `catch` → l'utilisateur reste sur des **données périmées sans être renvoyé au login**.
- **Fix :** renvoyer un **401 JSON** pour `/api/*` dans le middleware, et rediriger vers `/login` côté client sur 401.

### G4-3 · 🟡 BASSE · `setConfirming`/états par ligne : spread sur closure périmée
- **Fichier :** `dashboard/app/commandes/page.tsx` + `relances/[month]/page.tsx`
- **Source :** Blind
- **Problème :** `setConfirming({ ...confirming, [id]: true })` capture `confirming` du rendu courant → si deux lignes se chevauchent, le spread périmé **réinitialise le flag d'une autre ligne** (boutons bloqués).
- **Fix :** mise à jour fonctionnelle `setConfirming(prev => ({ ...prev, [id]: true }))`.

### G4-4 · 🟡 BASSE · Course de fetch au changement rapide de conversation
- **Fichier :** `dashboard/app/page.tsx` (effet `selectedPhone`)
- **Source :** Blind
- **Problème :** Un `fetchMessages` en vol pour le téléphone précédent peut résoudre **après** le changement → affiche les messages de l'ancienne conversation (pas de flag d'annulation).
- **Fix :** flag `let ignore=false` dans l'effet (skip `setMessages` si `ignore`), ou `AbortController`.

### G4-5 · 🟡 BASSE · Index Prisma manquants sur `deliveredAt` / `createdAt`
- **Fichier :** `dashboard/prisma/schema.prisma`
- **Source :** Blind
- **Problème :** Les KPIs (7/30/90 j) et le groupement mensuel filtrent sur `deliveredAt`/`createdAt`, non indexés → full scan quand la table grossit. (Lié à G3-4.)
- **Fix :** `@@index([deliveredAt])` et `@@index([createdAt])`.

### G4-6 · 🟡 BASSE · Toggle IA affiche "OFF" sur une 500
- **Fichier :** `dashboard/app/page.tsx` (`fetchAiStatus`)
- **Source :** Edge
- **Problème :** Sur 500, `data.aiEnabled` vaut `undefined` (falsy) → le toggle affiche "IA OFF" alors que le défaut voulu est `true`. Trompeur (pas un crash).
- **Fix :** `setAiEnabled(res.ok && typeof data.aiEnabled === 'boolean' ? data.aiEnabled : true)`.

---

# 🎯 Synthèse & priorités

**Total : 30 patch · 2 defer · 2 rejetées** sur les 4 groupes.

## À corriger AVANT le déploiement (🔴 + sécurité)
1. **G3-1 / G4** 🔴 Secret JWT de repli codé en dur (`middleware.ts`, `lib/auth.ts`, `login`) → forge de token admin si `JWT_SECRET` absent. **+ vérifier que `JWT_SECRET` & `DASHBOARD_PASSWORD` sont bien définis sur Vercel.**
2. **G2-1** 🔴 `timingSafeEqual` plante sur signature de mauvaise longueur → DoS/crash du webhook.
3. **G1-1** 🔴 `fullName.trim()` sur `null` → commande perdue silencieusement (+ se répète).

## Important (🟠)
4. **G1-2** quantité non-entière → commande perdue · **G1-3** cache rachats sans TTL
5. **G2-2** injection Markdown Telegram → notif commande perdue · **G2-3** trust proxy · **G2-4** CORS · **G2-5** follow-up envoi avant DB
6. **G3-2** doublons Purchase (revenu 2×) · **G3-3** export-csv GET/race · **G3-4** stats non borné · **G3-5** PATCH 404
7. **G4-1** 5 pages crashent sur erreur API · **G4-2** token expiré pendant polling

## Petits / durcissement (🟡)
G1-4, G1-5, G2-6→9, G3-6→10, G4-3→6 (gardes, timeouts, index, validations, suppression routes debug).

## Reportées (defer)
- **G1-6** sérialisation des messages concurrents (choix de conception — à trancher)
- **G1-7** webhook multi-messages (`messages[0]`)

