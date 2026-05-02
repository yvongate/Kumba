# 📊 Solution Offline Conversions - Meta CAPI en Attendant la Validation Business

## 🎯 Problème Actuel

**Situation** : Facebook n'a pas encore validé ton entreprise, donc tu ne peux pas utiliser Meta Conversions API (CAPI) en temps réel.

**Impact** :
- ❌ Tu ne peux pas envoyer automatiquement les événements `InitiateCheckout` et `Purchase` à Meta
- ❌ Meta ne sait pas qui a vraiment acheté via tes pubs Facebook
- ❌ Meta ne peut pas optimiser tes pubs pour les **achats réels**, seulement pour les **conversations**
- ⚠️ Si le serveur redémarre, toutes les conversions en mémoire sont perdues

---

## 🏗️ Architecture Actuelle de l'Application

### Flow Complet (Comment ça marche maintenant)

```
1. CLIENT ENVOIE MESSAGE WHATSAPP
   ↓
2. Meta WhatsApp Business API → Webhook (ngrok tunnel)
   ↓
3. webhookHandler.js reçoit le message
   ↓
4. Envoie à Claude API (claudeClient.js)
   ├── Utilise system-prompt.md (Kumba, langage familier, conversationnel)
   └── Historique de conversation stocké en mémoire (Map)
   ↓
5. Claude répond (réponse de Kumba)
   ↓
6. Envoie réponse sur WhatsApp (whatsappClient.js)
   ↓
7. DÉTECTION INTELLIGENTE DE COMMANDE (orderDetector.js)
   ├── Analyse si conversation a 6+ messages
   └── Claude analyse si commande complète (nom, adresse, téléphone, quantité)
   ↓
8. SI COMMANDE COMPLÈTE :
   ├── A. Envoi sur Telegram (telegramClient.js)
   │   └── Yvon reçoit notification avec toutes les infos
   │
   ├── B. TENTATIVE Meta CAPI (metaCapiClient.js)
   │   ├── trackInitiateCheckout() → ❌ BLOQUÉ (business non validé)
   │   └── Erreur : "Error validating application"
   │
   └── C. Enregistrement pendingOrders (purchaseTracker.js)
       └── Stocké en mémoire pour futur Purchase (après livraison)
```

### Fichiers Clés

| Fichier | Rôle |
|---------|------|
| `src/index.js` | Serveur Express, webhook endpoint |
| `src/webhookHandler.js` | Orchestrateur principal, gestion des messages |
| `src/claudeClient.js` | Communication avec Claude API |
| `src/whatsappClient.js` | Envoi de messages WhatsApp |
| `src/orderDetector.js` | Détection intelligente de commande (via Claude) |
| `src/orderForwarder.js` | Envoi notifications Telegram |
| `src/telegramClient.js` | Client Telegram Bot API |
| `src/metaCapiClient.js` | ❌ Bloqué - Envoi événements Meta CAPI |
| `src/purchaseTracker.js` | Stockage en mémoire des commandes (Purchase futur) |
| `src/config.js` | Configuration centralisée |
| `src/prompts/system-prompt.md` | Personnalité et règles de Kumba |

### Stack Technique

- **Runtime** : Node.js avec ES Modules
- **Framework** : Express.js (webhook server)
- **AI** : Claude API (Haiku 4.5)
- **Messaging** :
  - WhatsApp Business Cloud API (Meta)
  - Telegram Bot API (notifications)
- **Stockage actuel** : In-memory Map ⚠️ (perdu au redémarrage)
- **Tunnel** : ngrok (`https://unsage-ethyl-personably.ngrok-free.dev`)

---

## ✅ Solution : Offline Conversions avec Base de Données

### Principe

Au lieu d'envoyer les événements Meta CAPI en temps réel (impossible sans validation), on va :

1. **Stocker chaque événement en base de données** (persistant, pas perdu au redémarrage)
2. **Générer un fichier CSV** compatible avec Meta Offline Conversions
3. **Yvon upload le CSV manuellement** dans Events Manager (chaque jour ou semaine)
4. **Meta reçoit les conversions** et optimise les pubs (avec quelques heures/jours de retard)
5. **Quand CAPI sera validé** → Bascule automatique sur envoi temps réel (sans toucher au workflow)

### Avantages

✅ **Pas de perte de données** - Tout est en base de données (même si serveur redémarre)
✅ **Meta reçoit les conversions** - Peut optimiser tes pubs (avec retard acceptable)
✅ **Workflow identique** - Yvon reçoit toujours Telegram, rien ne change
✅ **Migration facile** - Quand CAPI validé, juste activer l'envoi automatique
✅ **Historique complet** - Tu peux analyser toutes tes conversions

### Comparaison : Avec vs Sans Validation Business

| Aspect | Avec CAPI (après validation) | Sans CAPI (maintenant) |
|--------|------------------------------|------------------------|
| **Envoi événements** | Automatique temps réel (2 sec) | Manuel via CSV (retard heures/jours) |
| **Optimisation Meta** | Optimale | Bonne (avec retard) |
| **Effort manuel** | Aucun | Upload CSV 1x par jour/semaine |
| **Données perdues si crash** | Non (DB) | Non (DB) |
| **Coût technique** | Faible | Faible |

---

## 🏗️ Architecture de la Solution

### Nouveau Flow avec Base de Données

```
[...même flow jusqu'à "SI COMMANDE COMPLÈTE"]
   ↓
8. SI COMMANDE COMPLÈTE :
   ├── A. Envoi sur Telegram (inchangé)
   │   └── Yvon reçoit notification
   │
   ├── B. STOCKAGE EN BASE DE DONNÉES (NOUVEAU)
   │   ├── Table: conversions
   │   │   ├── event_id (unique)
   │   │   ├── event_name (InitiateCheckout ou Purchase)
   │   │   ├── event_time (timestamp Unix)
   │   │   ├── customer_phone (hashé SHA256 pour RGPD)
   │   │   ├── customer_name (hashé)
   │   │   ├── customer_city
   │   │   ├── order_value
   │   │   ├── order_quantity
   │   │   ├── currency
   │   │   ├── ctwa_clid (si dispo)
   │   │   ├── exported_at (null si pas encore exporté)
   │   │   └── sent_to_capi_at (null si pas encore envoyé)
   │   │
   │   └── Essayer CAPI en temps réel (try/catch)
   │       ├── Si CAPI fonctionne → Marquer sent_to_capi_at
   │       └── Si CAPI bloqué → Continuer (sera dans CSV)
   │
   └── C. Enregistrement pendingOrders (inchangé)
       └── Pour futur Purchase après livraison

9. NOUVELLE COMMANDE CLI : npm run export-csv
   ├── Lit toutes les conversions non exportées
   ├── Génère CSV Meta-compatible
   ├── Marque comme exported_at
   └── Yvon upload dans Events Manager

10. QUAND CAPI VALIDÉ (futur)
    ├── CAPI fonctionne → sent_to_capi_at rempli automatiquement
    └── Plus besoin de CSV manuel
```

### Stack Technique Amélioré

**Ajouts** :
- **Prisma** - ORM pour gérer la base de données
- **SQLite** - Base de données locale (simple, pas de serveur)
  - ⚠️ Pour production future → migrer vers PostgreSQL (Supabase)
- **CSV Generator** - Script d'export pour Offline Conversions

**Dépendances à ajouter** :
```json
{
  "prisma": "^5.x",
  "@prisma/client": "^5.x"
}
```

---

## 📋 Structure de la Base de Données

### Table : `conversions`

```prisma
model Conversion {
  id               Int       @id @default(autoincrement())
  eventId          String    @unique  // event_id Meta
  eventName        String              // InitiateCheckout ou Purchase
  eventTime        Int                 // Timestamp Unix

  // Données client (hashées pour RGPD)
  customerPhone    String              // SHA256
  customerPhoneRaw String?             // Optionnel : numéro clair pour Yvon
  firstName        String?             // SHA256
  lastName         String?             // SHA256
  city             String?             // Texte clair

  // Données commande
  orderValue       Float               // Prix total
  orderQuantity    Int                 // Nombre de sachets
  currency         String              // FCFA
  productName      String              // "Poudre de Baobab Bio"

  // Tracking
  ctwaClid         String?             // Click-to-WhatsApp ID (si dispo)

  // Statut
  exportedAt       DateTime?           // Quand exporté en CSV
  sentToCapiAt     DateTime?           // Quand envoyé via CAPI temps réel

  // Metadata
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt
}
```

### Table : `conversations` (bonus, optionnel)

Pour sauvegarder l'historique des conversations (actuellement en mémoire).

```prisma
model Conversation {
  id            Int       @id @default(autoincrement())
  customerPhone String
  role          String              // "user" ou "assistant"
  content       String              // Message
  createdAt     DateTime  @default(now())

  @@index([customerPhone])
}
```

---

## 📤 Format CSV pour Meta Offline Conversions

### Structure du CSV

```csv
event_name,event_time,event_id,ph,fn,ln,ct,country,currency,value,content_name,content_type,num_items,ctwa_clid
InitiateCheckout,1735689600,InitiateCheckout_+2250143329517_1735689600,abc123...,def456...,ghi789...,cocody,ci,XOF,24000,Poudre de Baobab Bio,product,2,ctwa_abc123
Purchase,1735776000,Purchase_+2250143329517_1735776000,abc123...,def456...,ghi789...,cocody,ci,XOF,24000,Poudre de Baobab Bio,product,2,ctwa_abc123
```

### Colonnes Requises Meta

| Colonne | Description | Exemple |
|---------|-------------|---------|
| `event_name` | Nom événement | `InitiateCheckout`, `Purchase` |
| `event_time` | Timestamp Unix | `1735689600` |
| `event_id` | ID unique | `InitiateCheckout_+225...._1735689600` |
| `ph` | Téléphone (hashé SHA256) | `abc123def...` |
| `fn` | Prénom (hashé SHA256) | `def456ghi...` |
| `ln` | Nom (hashé SHA256) | `ghi789jkl...` |
| `ct` | Ville | `cocody` |
| `country` | Pays (code ISO) | `ci` |
| `currency` | Devise | `XOF` (Franc CFA) |
| `value` | Valeur commande | `24000` |
| `content_name` | Nom produit | `Poudre de Baobab Bio` |
| `content_type` | Type | `product` |
| `num_items` | Quantité | `2` |
| `ctwa_clid` | Click-to-WhatsApp ID | `ctwa_abc123` (si dispo) |

**Note** : `ctwa_clid` sera `null` au début (pas encore de pubs Click-to-WhatsApp), mais dès que tu lanceras des pubs, Meta passera cet ID automatiquement dans le webhook.

---

## 🛠️ Implémentation Technique

### Étapes d'Implémentation

1. **Installer Prisma + SQLite**
   ```bash
   npm install prisma @prisma/client
   npx prisma init --datasource-provider sqlite
   ```

2. **Créer le schéma Prisma** (`prisma/schema.prisma`)
   - Table `Conversion` avec tous les champs
   - (Optionnel) Table `Conversation` pour historique

3. **Migrer la base de données**
   ```bash
   npx prisma migrate dev --name init
   ```

4. **Créer `src/database/conversionsRepository.js`**
   - `saveConversion(eventName, userData, customData, ctwaClid)` → Enregistre en DB
   - `getUnexportedConversions()` → Liste pour CSV
   - `markAsExported(ids)` → Marque exported_at

5. **Modifier `webhookHandler.js`**
   - Ligne 108-118 : Ajouter `await saveConversion()` avant `trackInitiateCheckout()`
   - Garder try/catch pour CAPI (non-bloquant)

6. **Créer `scripts/export-csv.js`**
   - Lit toutes conversions non exportées
   - Génère CSV Meta-compatible
   - Marque comme exportées
   - Sauvegarde dans `exports/conversions-YYYY-MM-DD.csv`

7. **Ajouter script package.json**
   ```json
   "scripts": {
     "export-csv": "node scripts/export-csv.js"
   }
   ```

8. **(Optionnel) Migrer conversations en DB**
   - Remplacer Map par Prisma dans `webhookHandler.js`
   - Plus de perte d'historique au redémarrage

### Fichiers à Créer/Modifier

**NOUVEAUX** :
- `prisma/schema.prisma` - Schéma base de données
- `src/database/conversionsRepository.js` - Interactions DB pour conversions
- `scripts/export-csv.js` - Export CSV pour Offline Conversions

**MODIFIÉS** :
- `webhookHandler.js` - Ajouter saveConversion()
- `package.json` - Ajouter dépendances Prisma + script export-csv

**INCHANGÉS** :
- Tous les autres fichiers (Claude, WhatsApp, Telegram, etc.)

---

## 🚀 Workflow Yvon (Utilisation Quotidienne)

### Pendant que CAPI est bloqué

**Chaque jour ou semaine** :

1. **Générer le CSV**
   ```bash
   npm run export-csv
   ```
   → Fichier créé dans `exports/conversions-2025-01-15.csv`

2. **Uploader dans Meta Events Manager**
   - Aller sur https://business.facebook.com/events_manager
   - Choisir ton Dataset (903347232708192)
   - Cliquer "Upload Offline Events"
   - Sélectionner le CSV
   - Uploader

3. **C'est tout !**
   - Meta reçoit les conversions
   - Optimise tes pubs Facebook

**Le reste ne change pas** :
- Kumba continue de discuter sur WhatsApp
- Yvon reçoit toujours les notifications Telegram
- Aucun changement dans le workflow client

### Quand CAPI sera validé (futur)

**Plus RIEN à faire manuellement !**
- CAPI fonctionne → Envoi automatique temps réel
- CSV devient inutile (mais toujours généré en backup)
- Workflow 100% automatique

---

## 🔄 Migration Future : SQLite → PostgreSQL (Production)

Quand l'application sera en production et que tu auras beaucoup de clients, il faudra migrer vers une vraie base de données.

**Stack recommandée** :
- **Supabase** (PostgreSQL gratuit + dashboard)
- **Prisma** (même ORM, juste changer datasource)

**Migration** :
```prisma
// Dans prisma/schema.prisma, changer de :
datasource db {
  provider = "sqlite"
  url      = "file:./dev.db"
}

// Vers :
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")  // URL Supabase
}
```

**Aucun code à changer** - Prisma gère tout.

---

## 📊 Résumé : Avant/Après

### ❌ Avant (Problème Actuel)

- Conversions stockées en mémoire → Perdues au redémarrage
- CAPI bloqué → Meta ne sait pas qui a acheté
- Impossible d'optimiser pubs Facebook pour achats réels
- Pas d'historique des conversions

### ✅ Après (Solution Offline Conversions)

- Conversions en base de données → Jamais perdues
- Export CSV → Meta reçoit les conversions (avec retard)
- Optimisation pubs Facebook possible (avec retard acceptable)
- Historique complet et analysable
- Migration automatique vers CAPI quand validé

---

## 🎯 Prochaines Étapes

1. ✅ **Lire et valider ce document**
2. 🔨 **Implémenter Prisma + SQLite**
3. 🔨 **Créer conversionsRepository.js**
4. 🔨 **Modifier webhookHandler.js**
5. 🔨 **Créer script export-csv.js**
6. ✅ **Tester le workflow complet**
7. 🚀 **Lancer les pubs Facebook + Upload CSV quotidien**
8. 🎉 **Quand CAPI validé → Activer envoi temps réel**

---

## ❓ Questions Fréquentes

**Q : Le CSV remplace CAPI ou c'est temporaire ?**
R : Temporaire. Dès que CAPI sera validé, l'envoi redevient automatique. Le CSV est un workaround.

**Q : Je dois uploader le CSV combien de fois ?**
R : Ça dépend de toi. Chaque jour = Meta optimise plus vite. Chaque semaine = moins de travail manuel. Recommandé : 2-3x par semaine au début.

**Q : Les données en DB sont sécurisées (RGPD) ?**
R : Oui, les données sensibles (téléphone, nom) sont hashées SHA256. Même si quelqu'un accède à la DB, il ne peut pas lire les données personnelles.

**Q : Si je perds le fichier SQLite ?**
R : Pour l'instant c'est un fichier local. En production, on migrera vers Supabase (cloud, backup automatique).

**Q : Ça coûte de l'argent ?**
R : Non. SQLite = gratuit. Supabase = gratuit jusqu'à 500MB. Meta Offline Conversions = gratuit.

**Q : Combien de temps entre upload CSV et optimisation Meta ?**
R : Meta traite les CSV en quelques heures. L'optimisation commence dès que Meta a assez de données (minimum ~50 conversions).

---

**Auteur** : Claude Sonnet 4.5
**Date** : 2025-01-15
**Projet** : Agent Baobab - Kumba WhatsApp AI
