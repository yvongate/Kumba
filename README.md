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
│   ├── config.js              # Configuration centralisée
│   ├── claudeClient.js        # Client pour communiquer avec Claude API
│   ├── index.js               # Point d'entrée de l'application
│   └── prompts/
│       └── system-prompt.md   # Prompt système complet de Kumba
├── .env                       # Variables d'environnement (ne pas committer)
├── .env.example               # Template pour .env
├── .gitignore
├── package.json
├── test-claude.js             # Script de test Claude API
└── README.md
```

## Utilisation

### Mode développement

```bash
npm start
```

### Test du prompt Kumba

```bash
npm test
```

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

## Prochaines étapes du développement

- [ ] **Session #2** : Serveur webhook WhatsApp (recevoir/envoyer messages)
- [ ] **Session #3** : Intégration conversationnelle Claude (gestion contexte)
- [ ] **Session #4** : Système de transfert de commandes (envoi à Yvon)
- [ ] **Session #5** : Intégration Meta CAPI (tracking conversions)
- [ ] **Session #6** : Tests end-to-end avec numéros de test
- [ ] **Session #7** : Déploiement production

## Meta CAPI - Flow des conversions

1. **InitiateCheckout** : Client confirme vouloir acheter (après collecte nom/adresse/téléphone)
2. **Purchase** : Yvon confirme livraison et paiement reçu (manuel ou via notification)

Le `ctwa_clid` (Click-to-WhatsApp ID) est automatiquement capturé par Meta lors du clic sur la publicité et doit être récupéré via l'API WhatsApp pour lier l'événement à la bonne source publicitaire.

## Sécurité

- **CRITIQUE** : Ne jamais committer le fichier `.env` contenant vos clés API
- Le `.gitignore` est configuré pour exclure `.env` automatiquement
- Utiliser des tokens de test pour le développement
- Révoquer immédiatement toute clé exposée publiquement

## Support

Pour toute question sur le projet, contacter l'équipe de développement.

## Licence

Privé - Usage commercial uniquement
