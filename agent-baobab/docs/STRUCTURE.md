# Structure du Projet Agent Baobab

## 📁 Architecture des dossiers

```
agent-baobab/
├── docs/               # Documentation
│   ├── META_CAPI.md   # Guide Meta Conversions API
│   └── STRUCTURE.md   # Ce fichier
├── exports/            # Exports CSV (gitignored)
├── prisma/            # Base de données
│   ├── migrations/    # Migrations Prisma
│   ├── schema.prisma  # Schéma de la base
│   └── dev.db        # Base SQLite (gitignored)
├── scripts/           # Scripts utilitaires
│   ├── export-csv.js         # Export CSV pour Meta
│   └── upload-to-meta.js     # Upload vers Meta (non fonctionnel)
└── src/               # Code source
    ├── database/      # Repositories Prisma
    │   ├── conversationsRepository.js
    │   ├── conversionsRepository.js
    │   └── prismaClient.js
    ├── prompts/       # Prompts système IA
    │   └── system-prompt.md
    ├── claudeClient.js        # Client API Claude
    ├── config.js              # Configuration environnement
    ├── index.js               # Point d'entrée serveur Express
    ├── manualMessageHandler.js # Gestion messages manuels
    ├── metaCapiClient.js      # Client Meta CAPI
    ├── orderDetector.js       # Détection commandes
    ├── orderForwarder.js      # Transfer commandes
    ├── purchaseTracker.js     # Tracking achats
    ├── telegramClient.js      # Notifications Telegram
    ├── webhookHandler.js      # Gestion webhooks WhatsApp
    └── whatsappClient.js      # Client WhatsApp Business API
```

## 🔑 Fichiers principaux

| Fichier | Description |
|---------|-------------|
| `.env` | Variables d'environnement (GITIGNORED) |
| `.env.example` | Template des variables d'environnement |
| `package.json` | Dépendances Node.js |
| `README.md` | Documentation principale |

## 🚀 Points d'entrée

- **Backend Express** : `src/index.js` (port 3000)
- **Export CSV** : `npm run export-csv`
- **Upload Meta** : `npm run upload-meta` (non fonctionnel)
- **Prisma Studio** : `npm run db:studio`

## 📊 Base de données

- **Type** : SQLite (Prisma)
- **Tables** :
  - `Conversion` : Événements Meta (InitiateCheckout, Purchase)
  - `Conversation` : Historique messages WhatsApp

## 🔐 Sécurité

- Signature webhook vérifiée (HMAC SHA-256)
- Rate limiting (100 req/min)
- LRU cache (max 500 conversations, TTL 24h)
- Phone masking dans les logs
- CSV injection protection
