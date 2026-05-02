# Agent Baobab WhatsApp - Kumba

Agent commercial IA sur WhatsApp pour vendre de la poudre de baobab bio en Côte d'Ivoire, avec tracking Meta CAPI pour optimiser les publicités Facebook.

## Description

**Kumba** est une conseillère professionnelle en produits de baobab qui communique avec les clients potentiels via WhatsApp. Elle est propulsée par Claude (Anthropic) et conçue pour maximiser les conversions en trouvant toujours un lien entre le problème du client et les bienfaits du baobab.

### Caractéristiques principales

- **Conversationnelle** : Dialogue naturel en français adapté au contexte ivoirien
- **Conversion-focused** : Objectif unique de convertir à l'achat
- **Preuve sociale systématique** : Utilise des témoignages clients pour chaque problème
- **Aucun emoji** : Communication professionnelle sans emojis
- **Meta CAPI intégré** : Tracking des conversions pour optimiser les Facebook Ads
- **Livraison Abidjan** : Paiement à la livraison (cash on delivery)

## Stack technique

- **Node.js** avec ES Modules
- **Claude API** (Anthropic) - Modèle `claude-haiku-4-5` pour l'efficacité coût
- **WhatsApp Business Cloud API** (Meta)
- **Meta Conversions API (CAPI)** pour tracking serveur-side
- **Express.js** pour le serveur webhook
- **Axios** pour les requêtes HTTP

## Installation

### 1. Cloner le repository

```bash
git clone <votre-repo>
cd agent-baobab
```

### 2. Installer les dépendances

```bash
npm install
```

### 3. Configuration

Créer un fichier `.env` à la racine du projet en utilisant `.env.example` comme modèle :

```bash
cp .env.example .env
```

Remplir les variables d'environnement requises :

```env
# Claude API
CLAUDE_API_KEY=votre-clé-api-claude
CLAUDE_MODEL=claude-haiku-4-5

# WhatsApp Business API
WHATSAPP_PHONE_NUMBER_ID=votre-phone-number-id
WHATSAPP_BUSINESS_ACCOUNT_ID=votre-business-account-id
WHATSAPP_ACCESS_TOKEN=votre-whatsapp-access-token
WHATSAPP_TEMPLATE_NAME=kumba_welcome

# Meta CAPI
META_DATASET_ID=votre-dataset-id
META_CAPI_ACCESS_TOKEN=votre-meta-token

# Configuration produit
PRODUCT_PRICE_500G=12000
DELIVERY_ZONE=Abidjan

# Numéro de réception des commandes
YVON_WHATSAPP_NUMBER=+225XXXXXXXXX
```

### 4. Tester la connexion Claude API

```bash
npm test
```

Cela enverra un message de test à Claude pour vérifier que :
- La clé API fonctionne
- Le prompt système Kumba est correctement chargé
- Les réponses respectent les règles (pas d'emojis, preuve sociale, lien avec baobab)

## Structure du projet

```
agent-baobab/
├── src/
│   ├── config.js              # Configuration centralisée + validation
│   ├── index.js               # Serveur Express (webhook + health check)
│   ├── claudeClient.js        # Client Claude API + gestion conversations
│   ├── whatsappClient.js      # Client WhatsApp Business API
│   ├── webhookHandler.js      # Traitement webhooks WhatsApp entrants
│   ├── orderDetector.js       # Détection intelligente des commandes complètes
│   ├── orderForwarder.js      # Formatage et envoi commandes à Yvon
│   ├── metaCapiClient.js      # Client Meta Conversions API
│   ├── purchaseTracker.js     # Gestion purchases après livraison
│   └── prompts/
│       └── system-prompt.md   # Prompt système Kumba (250+ lignes)
├── .env                       # Variables d'environnement (JAMAIS committer)
├── .env.example               # Template pour .env
├── .gitignore                 # Protection fichiers sensibles
├── package.json               # Dépendances Node.js
├── test-claude.js             # Test Claude API + prompt Kumba
├── README.md                  # Ce fichier
├── SETUP_WEBHOOK.md           # Guide configuration webhook (ngrok, production)
└── META_CAPI.md               # Documentation Meta CAPI complète
```

## Utilisation

### Démarrer le serveur

```bash
npm start
```

Le serveur démarrera sur le port 3000 (configurable via `PORT` dans .env) :
- Webhook WhatsApp : `http://localhost:3000/webhook`
- Health check : `http://localhost:3000/health`

### Test du prompt Kumba

```bash
npm test
```

Ce script teste la connexion Claude API et vérifie que Kumba répond correctement (preuve sociale, pas d'emojis, lien avec baobab).

### Configuration webhook Meta

Voir `SETUP_WEBHOOK.md` pour instructions complètes :
- Développement local avec **ngrok**
- Déploiement production (Railway, Heroku, VPS)
- Vérification webhook Meta
- Troubleshooting

### Tracking des conversions

Voir `META_CAPI.md` pour documentation Meta CAPI :
- Architecture des événements
- InitiateCheckout (automatique)
- Purchase (manuel après livraison)
- Test events
- Optimisation des pubs Facebook

## Le Prompt Système : Kumba

Kumba est configurée avec un prompt système complet qui définit :

1. **Identité** : Conseillère professionnelle en baobab
2. **Mission** : Convertir à l'achat, toujours
3. **Philosophie** : "Tout problème a une solution baobab"
4. **Stratégie conversationnelle** :
   - Détection des signaux clients (pressé, sceptique, curieux, etc.)
   - Structure de conversation en 8 étapes
   - Gestion des objections
5. **Preuve sociale obligatoire** : Pattern systématique avec témoignages clients
6. **Connaissance produit** : Composition, bénéfices, utilisation, prix
7. **Règles critiques** :
   - PAS d'emojis
   - TOUJOURS utiliser preuve sociale
   - TOUJOURS trouver un lien avec le baobab

## Développement complété

- [x] **Session #1** : Setup projet + Claude API + Prompt Kumba
- [x] **Session #2** : Serveur webhook WhatsApp (recevoir/envoyer messages)
- [x] **Session #3** : Détection et transfert automatique des commandes
- [x] **Session #4** : Intégration Meta CAPI (tracking InitiateCheckout + Purchase)

## Prochaines étapes (optionnelles)

- [ ] Extraire `ctwa_clid` du webhook WhatsApp pour lier conversions aux pubs
- [ ] Remplacer stockage mémoire (Map) par base de données (MongoDB/PostgreSQL)
- [ ] Dashboard admin pour visualiser conversations et commandes
- [ ] Système de notification Yvon (email/SMS) en plus de WhatsApp
- [ ] A/B testing de différents prompts Kumba
- [ ] Support multi-produits (différentes tailles, prix)
- [ ] Gestion stock et ruptures
- [ ] Déploiement production avec CI/CD

## Architecture du système

```
┌─────────────────┐
│  Facebook Ads   │ 1. Utilisateur clique sur pub
│  Click-to-WA    │    → ctwa_clid généré par Meta
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│   WhatsApp      │ 2. Message du client arrive
│   Webhook       │    → POST /webhook
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│  Kumba (IA)     │ 3. Kumba répond via Claude
│  Claude Haiku   │    → Collecte: nom, adresse, tel, quantité
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│ Détection       │ 4. Commande complète détectée ?
│ Commande        │    → Analyse intelligente avec Claude
└────────┬────────┘
         │
         ├─────────────────────┐
         ↓                     ↓
┌─────────────────┐    ┌──────────────────┐
│ Transfer Yvon   │    │  Meta CAPI       │
│ (WhatsApp)      │    │  InitiateCheckout│
└─────────────────┘    └──────────────────┘
                                │
                       ┌────────┴────────┐
                       ↓                 ↓
              ┌──────────────┐   ┌─────────────┐
              │ Yvon livre   │   │ Meta optimise│
              │ + reçoit $   │   │ les pubs     │
              └──────┬───────┘   └─────────────┘
                     │
                     ↓
              ┌──────────────┐
              │  Meta CAPI   │
              │  Purchase    │
              └──────────────┘
```

## Flux de conversation complet

1. **Utilisateur clique** sur publicité Facebook → Ouvre WhatsApp
2. **Meta envoie** message à votre webhook → `POST /webhook`
3. **Webhook reçoit** message → Extrait texte et numéro client
4. **Claude analyse** message avec prompt Kumba → Génère réponse personnalisée
5. **WhatsApp envoie** réponse au client
6. **Kumba collecte** progressivement : nom, adresse, téléphone, quantité
7. **Détection automatique** quand commande complète
8. **Transfert à Yvon** sur WhatsApp avec toutes les infos
9. **Meta CAPI** envoie `InitiateCheckout` → Optimise les pubs
10. **Yvon livre** et reçoit paiement cash
11. **Purchase confirmé** manuellement → Meta CAPI finalise conversion

## Données et stockage

### Actuel (Session 1-4)

- **Conversations** : Stockées en mémoire (Map)
- **Commandes** : Transférées immédiatement à Yvon via WhatsApp
- **Persistence** : Aucune (redémarrage = perte conversations)

### Recommandations production

Pour un usage production sérieux, remplacer par :
- **Base de données** : MongoDB ou PostgreSQL
- **Stockage** : Conversations, commandes, historique CAPI
- **Backup** : Sauvegarde régulière
- **Analytics** : Dashboard avec métriques (taux conversion, panier moyen, etc.)

## Coûts estimés

### Par conversation

- **Claude Haiku 4.5** : ~3000 tokens entrée + ~300 tokens sortie
- Coût : ~$0.0015 par conversation (très faible)
- 1000 conversations = ~$1.50

### Infrastructure

- **WhatsApp Business API** : Gratuit (1000 premiers messages/mois)
- **Meta CAPI** : Gratuit
- **Serveur** :
  - Gratuit : Railway (500h/mois), Render free tier
  - Payant : $5-10/mois (VPS basique)

### Total mensuel estimé

- 1000 conversations/mois : ~$6-11 (Claude + serveur)
- 10 000 conversations/mois : ~$20-30

## Sécurité

- **CRITIQUE** : Ne jamais committer le fichier `.env` contenant vos clés API
- Le `.gitignore` est configuré pour exclure `.env` automatiquement
- Utiliser des tokens de test pour le développement
- Révoquer immédiatement toute clé exposée publiquement
- En production : Variables d'environnement via dashboard hébergeur
- HTTPS obligatoire pour webhook Meta (Let's Encrypt gratuit)

## Troubleshooting

### Le serveur ne démarre pas

```bash
# Vérifier que les dépendances sont installées
npm install

# Vérifier les variables .env
node src/config.js
```

### Messages WhatsApp non reçus

1. Vérifier que le webhook est accessible publiquement (pas localhost)
2. Vérifier les logs serveur : `npm start`
3. Tester avec curl (voir `SETUP_WEBHOOK.md`)
4. Vérifier abonnement à l'événement "messages" dans Meta

### Kumba ne répond pas correctement

1. Tester isolément : `npm test`
2. Vérifier `CLAUDE_API_KEY` dans .env
3. Lire les logs pour voir la réponse de Claude
4. Ajuster `src/prompts/system-prompt.md` si besoin

### Meta CAPI événements non reçus

1. Vérifier `META_DATASET_ID` et `META_CAPI_ACCESS_TOKEN`
2. Utiliser Test Events dans Meta Business Manager
3. Vérifier les logs : "✅ Événement Meta CAPI envoyé"
4. Attendre jusqu'à 24h pour processing Meta

## Ressources

- [Documentation Claude API](https://docs.anthropic.com/)
- [WhatsApp Business Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api)
- [Meta Conversions API](https://developers.facebook.com/docs/marketing-api/conversions-api)
- [Meta Business Manager](https://business.facebook.com/)
- [Ngrok](https://ngrok.com/) (tunnel localhost)

## Support

Pour toute question sur le projet, contacter l'équipe de développement.

## Licence

Privé - Usage commercial uniquement

---

Développé avec [Claude Code](https://claude.com/claude-code) et Claude Sonnet 4.5
