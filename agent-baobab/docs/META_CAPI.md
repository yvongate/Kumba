# Meta Conversions API (CAPI) - Documentation

Ce document explique l'intégration de Meta Conversions API pour tracker les conversions WhatsApp et optimiser vos publicités Facebook.

## Qu'est-ce que Meta CAPI ?

Meta Conversions API permet d'envoyer des événements de conversion (achats, inscriptions, etc.) **directement depuis votre serveur** vers Meta. Ces données améliorent le ciblage et l'optimisation de vos publicités Facebook.

### Avantages vs Pixel Facebook

| Pixel Facebook | Meta CAPI (serveur) |
|----------------|---------------------|
| JavaScript sur site web | Serveur backend |
| Bloqué par adblockers | Jamais bloqué |
| Données incomplètes | Données complètes |
| Web seulement | WhatsApp, CRM, etc. |

## Architecture

```
Facebook Ad (Click) → WhatsApp → Client discute avec Kumba → Commande complète
                                                                     ↓
                                                         ┌───────────┴───────────┐
                                                         ↓                       ↓
                                               InitiateCheckout              Yvon livre
                                               (Meta CAPI)                       ↓
                                                                           Purchase
                                                                           (Meta CAPI)
                                                                                ↓
                                                                    Meta optimise les pubs
```

## Événements trackés

### 1. InitiateCheckout

**Quand ?** Client confirme sa commande (nom, adresse, téléphone, quantité collectés)

**Données envoyées :**
- Informations client hashées (téléphone, nom, ville)
- Valeur de la commande (FCFA)
- Produit et quantité
- Source: `chat` (WhatsApp)
- `ctwa_clid` si disponible (lien avec la pub Facebook)

**Code :** `webhookHandler.js:86-94`

### 2. Purchase

**Quand ?** Yvon livre et reçoit le paiement cash

**Données envoyées :**
- Mêmes données qu'InitiateCheckout
- Confirme la conversion finale

**Code :** `purchaseTracker.js`

## Configuration

### Variables d'environnement requises

```env
META_DATASET_ID=903347232708192
META_CAPI_ACCESS_TOKEN=EAAM...
META_TEST_EVENT_CODE=TEST12345  # Pour tests
```

### Obtenir ces credentials

1. **Dataset ID** : Meta Business Manager → Gestionnaire d'événements → Votre dataset
2. **Access Token** : Même token que WhatsApp Business API
3. **Test Event Code** : Test Events → Générer un code de test

## Flux automatique

### InitiateCheckout (automatique)

```javascript
// Déclenché automatiquement quand commande détectée
Client → Kumba collecte infos → Commande complète détectée
                                        ↓
                        trackInitiateCheckout() appelé automatiquement
                                        ↓
                        Événement envoyé à Meta CAPI
                                        ↓
                        Meta optimise les pubs
```

### Purchase (manuel)

```javascript
// Yvon doit confirmer après livraison
import { confirmPurchase } from './src/purchaseTracker.js';

// Après avoir livré et reçu le paiement
await confirmPurchase('+2250143329517');
```

## Hachage des données (RGPD)

Meta CAPI exige que les données personnelles soient **hashées en SHA256** :

```javascript
// Exemple
Phone: +2250143329517 → 7a3f2d8e9c1b4a5e... (hash)
Name: Jean Kouassi → 8b2e4f7a3d9c1e5b... (hash)
City: Cocody → 3c7e9f2a5b8d1e4c... (hash)
```

Le client `metaCapiClient.js` fait cela automatiquement.

## Test en développement

Quand `NODE_ENV=development`, les événements sont marqués comme **test events** grâce au `test_event_code`.

### Vérifier les test events

1. Meta Business Manager
2. Gestionnaire d'événements
3. Test Events
4. Voir vos événements en temps réel

### Désactiver le mode test (production)

```env
NODE_ENV=production
# Ne pas mettre META_TEST_EVENT_CODE
```

## ctwa_clid : Lier l'événement à la pub

`ctwa_clid` (Click-to-WhatsApp ID) est généré par Meta quand quelqu'un clique sur votre pub Facebook.

### Comment le récupérer ?

Meta l'envoie automatiquement dans le webhook WhatsApp :

```json
{
  "entry": [{
    "changes": [{
      "value": {
        "contacts": [{
          "wa_id": "2250143329517"
        }],
        "metadata": {
          "phone_number_id": "...",
          "display_phone_number": "..."
        }
      }
    }]
  }]
}
```

**TODO :** Extraire `ctwa_clid` du webhook (peut être dans `metadata` ou `contacts` selon la version Meta API)

### Sans ctwa_clid

Meta peut quand même lier l'événement grâce au **numéro de téléphone haché**. Moins précis mais fonctionne.

## Structure des données

### userData (hashé)

```json
{
  "ph": "hash_telephone",
  "fn": "hash_prenom",
  "ln": "hash_nom",
  "ct": "hash_ville",
  "country": "hash_ci",
  "ctwa_clid": "clid_si_disponible"
}
```

### customData

```json
{
  "currency": "FCFA",
  "value": 12000,
  "content_name": "Poudre de Baobab Bio",
  "content_type": "product",
  "content_ids": ["baobab_500g"],
  "contents": [
    {
      "id": "baobab_500g",
      "quantity": 1,
      "item_price": 12000
    }
  ],
  "num_items": 1
}
```

## Vérification des événements

### Dans les logs serveur

```
✅ Événement Meta CAPI envoyé: InitiateCheckout
   Event ID: InitiateCheckout_+2250143329517_1704537600
   Reçu par Meta: 1 événement(s)
```

### Dans Meta Business Manager

1. Gestionnaire d'événements
2. Vue d'ensemble
3. Voir les événements reçus (délai: quelques minutes)

## Troubleshooting

### Erreur "Invalid Access Token"

- Vérifier `META_CAPI_ACCESS_TOKEN` dans .env
- Régénérer un token dans Meta for Developers

### Événements non reçus

- Vérifier `META_DATASET_ID` correct
- Voir les logs serveur pour erreurs
- Utiliser Test Events pour debug

### Événements reçus mais pas de conversions

- Délai de processing Meta: jusqu'à 24h
- Vérifier que Purchase est bien envoyé après livraison
- S'assurer que ctwa_clid est présent

### Événement en double

- Le système génère un `event_id` unique : `{eventName}_{phone}_{timestamp}`
- Meta déduplique automatiquement les événements avec même `event_id`

## Optimisation des pubs

### Étape 1 : Collecte de données (1-2 semaines)

Laissez tourner le système et collecter des conversions.

### Étape 2 : Campagne d'optimisation

Meta Business Manager → Campagnes → Créer campagne
- Objectif: **Conversions**
- Événement de conversion: **Purchase** (ou InitiateCheckout si peu de Purchase)
- Meta optimisera pour trouver les gens qui achètent

### Étape 3 : Analyse

- Comparer coût par Purchase
- Ajuster ciblage/créatifs
- Augmenter budget sur les pubs performantes

## Production vs Développement

| Environnement | test_event_code | Événements |
|---------------|-----------------|------------|
| Development   | Oui (TEST12345) | Marqués "test" |
| Production    | Non             | Comptés réellement |

## Code references

- `metaCapiClient.js:8-157` - Client Meta CAPI complet
- `webhookHandler.js:86-94` - Trigger InitiateCheckout automatique
- `purchaseTracker.js:1-88` - Gestion Purchase manuel
- `orderDetector.js:1-78` - Détection commandes complètes

## Ressources

- [Documentation officielle Meta CAPI](https://developers.facebook.com/docs/marketing-api/conversions-api)
- [Test Events](https://business.facebook.com/events_manager2/list/test_events)
- [Événements standards](https://developers.facebook.com/docs/meta-pixel/reference#standard-events)
