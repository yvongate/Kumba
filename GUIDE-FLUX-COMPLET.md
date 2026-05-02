# Guide Complet : Du Client WhatsApp à Meta CAPI

Ce document explique le parcours complet d'une commande, depuis la conversation WhatsApp jusqu'au tracking Meta.

---

## 📱 ÉTAPE 1 : Conversation WhatsApp Client → Kumba

### Scénario exemple

**Client** : Salut

**Kumba** : Salut ! Comment tu vas ?

**Client** : Je suis fatigué tout le temps

**Kumba** : Je te comprends. Beaucoup de mes clients avaient la même chose. Le baobab les a aidés à retrouver la pêche grâce à plein de vitamines naturelles. Tu veux essayer ?

**Client** : C'est combien ?

**Kumba** : Le sachet 500g c'est 12 000 FCFA. On livre seulement à Abidjan et aux alentours, et la livraison est GRATUITE.

**Client** : Ok je prends

**Kumba** : Super ! C'est quoi ton nom complet ?

**Client** : Jean Kouassi

**Kumba** : Parfait Jean ! Et où dois-je te livrer ? (commune, quartier)

**Client** : Yopougon, Sideci

**Kumba** : Super ! Combien de sachets tu veux ?

**Client** : 2 sachets

**Kumba** : Parfait ! Sur quel numéro le livreur peut t'appeler ?

**Client** : +2250709876543

**Kumba** : D'accord Jean ! Ta commande est bien enregistrée.

2 sachet(s) 500g = 24 000 FCFA
Livraison à Yopougon, Sideci
Paiement à la livraison

Nous t'appellerons demain pour confirmer l'heure de livraison.

Merci beaucoup !

---

## 📨 ÉTAPE 2 : Notification Telegram (vers Yvon)

Dès que Kumba détecte une commande complète, tu reçois une notification sur Telegram :

```
🎉 NOUVELLE COMMANDE BAOBAB 🎉

👤 Client: Jean Kouassi
📞 Téléphone: +2250709876543
📍 Adresse: Yopougon, Sideci

📦 Commande:
   • 2 sachet(s) de 500g
   • Total: 24 000 FCFA

💰 Paiement: À la livraison (cash)

---
Conversation WhatsApp:
[...historique de la conversation...]
```

---

## 💾 ÉTAPE 3 : Sauvegarde automatique dans la base de données

### Ce qui se passe en arrière-plan (automatique)

**Fichier concerné** : `agent-baobab/src/webhookHandler.js` (ligne 124-145)

Quand Kumba détecte la commande, 3 choses se passent automatiquement :

#### 3.1 - Sauvegarde en DB (table `Conversion`)

```javascript
// Événement InitiateCheckout enregistré
{
  eventName: 'InitiateCheckout',
  customerPhoneRaw: '+2250709876543',
  customerPhoneHash: 'SHA256(...)',
  firstNameHash: 'SHA256(jean)',
  lastNameHash: 'SHA256(kouassi)',
  city: 'Yopougon',
  orderValue: 24000,
  orderQuantity: 2,
  currency: 'FCFA',
  createdAt: '2025-04-28T10:30:00Z'
}
```

#### 3.2 - Tentative d'envoi Meta CAPI temps réel (MODE TEST)

```
✅ Événement Meta CAPI envoyé: InitiateCheckout
   Event ID: InitiateCheckout_+2250709876543_1745834600
   Reçu par Meta: 1 événement(s)

🔍 Mode TEST actif (visible dans "Test Events" uniquement)
```

> **Note** : Si ton business Meta n'est pas encore validé, l'envoi CAPI peut échouer. Pas grave, les données sont sauvegardées en DB pour export CSV.

#### 3.3 - Conversations sauvegardées (table `Conversation`)

Chaque message (client + Kumba) est enregistré pour le dashboard :

```javascript
// Message 1
{ customerPhone: '+2250709876543', role: 'user', content: 'Salut' }

// Message 2
{ customerPhone: '+2250709876543', role: 'assistant', content: 'Salut ! Comment tu vas ?' }

// ... etc
```

---

## 🚚 ÉTAPE 4 : Livraison et confirmation du paiement

### 4.1 - Tu livres la commande

Tu prépares les 2 sachets et le livreur les apporte à Jean à Yopougon.

### 4.2 - Tu reçois le paiement (24 000 FCFA cash)

Le livreur te remet l'argent.

### 4.3 - Tu confirmes le Purchase via le dashboard

1. **Ouvre le dashboard** : http://localhost:3001/commandes

2. **Trouve la commande de Jean Kouassi** dans la liste :
   - Type : InitiateCheckout (bleu "En attente")
   - Client : +2250709876543
   - Montant : 24 000 FCFA

3. **Clique sur "Marquer livré"** dans la colonne Actions

4. **Confirme** la popup

5. **Un événement Purchase est créé automatiquement** :

```javascript
{
  eventName: 'Purchase',
  customerPhoneRaw: '+2250709876543',
  customerPhoneHash: 'SHA256(...)',
  firstNameHash: 'SHA256(jean)',
  lastNameHash: 'SHA256(kouassi)',
  city: 'Yopougon',
  orderValue: 24000,
  orderQuantity: 2,
  currency: 'FCFA',
  createdAt: '2025-04-29T14:00:00Z'
}
```

6. **La commande passe en vert "Livré"** dans le dashboard

---

---

## 📤 ÉTAPE 6 : Exporter vers Meta (via Dashboard)

### Export CSV depuis le Dashboard

1. **Ouvre le dashboard** : http://localhost:3001/commandes

2. **Clique sur le bouton orange "Exporter CSV"** en haut à droite
   - Le bouton affiche le nombre de commandes à exporter
   - Le fichier CSV se télécharge automatiquement

3. **Upload dans Meta Events Manager** :
   - Va sur **Meta Events Manager** > Ton Dataset
   - Clique sur **"Import Offline Events"**
   - Upload le fichier CSV téléchargé
   - Meta va matcher les données hashées avec tes utilisateurs Facebook

4. **Les commandes sont marquées "CSV"** dans le dashboard après export

**Contenu du CSV** :
```csv
event_name,event_time,event_id,phone,fn,ln,ct,country,value,currency,content_type,content_ids
InitiateCheckout,1745834600,InitiateCheckout_+225...,SHA256(...),SHA256(jean),SHA256(kouassi),yopougon,ci,24000,XOF,product,baobab_500g
Purchase,1745920800,Purchase_+225...,SHA256(...),SHA256(jean),SHA256(kouassi),yopougon,ci,24000,XOF,product,baobab_500g
```

> **Note** : Le CAPI temps réel est désactivé pour le moment. Tu peux l'activer plus tard dans `webhookHandler.js` si ton business Meta est validé.

---

## 🗂️ ÉTAPE 7 : Visualiser dans le Dashboard

### Page Conversations (http://localhost:3001)

- Liste de tous les clients ayant discuté avec Kumba
- Historique complet des messages par conversation
- Rafraîchissement automatique toutes les 5 secondes

### Page Commandes (http://localhost:3001/commandes)

- **Stats globales** :
  - Nombre d'InitiateCheckout (intentions d'achat)
  - Nombre de Purchase (commandes livrées)
  - Revenu total
  - Commandes à exporter (CSV)

- **Tableau détaillé** :
  - Date de la commande
  - Type (En attente / Livré)
  - Client (téléphone)
  - Ville
  - Quantité
  - Montant
  - Statut export (CSV, CAPI)
  - **Actions** : Bouton "Marquer livré"

---

## 📋 Récapitulatif du flux complet

```
1. Client écrit sur WhatsApp
   ↓
2. Kumba (IA) répond et collecte la commande
   ↓
3. Détection automatique de commande complète
   ↓
4. ✉️ Notification Telegram → Yvon
   ↓
5. 💾 InitiateCheckout sauvegardé en DB
   ↓
6. 🚚 Yvon prépare et livre la commande
   ↓
7. 💰 Yvon reçoit le paiement
   ↓
8. 🖱️ Yvon clique "Marquer livré" dans le dashboard
   ↓
9. 💾 Purchase enregistré en DB
   ↓
10. 📤 Yvon clique "Exporter CSV" dans le dashboard
    ↓
11. 📊 Yvon upload le CSV dans Meta Events Manager
    ↓
12. 🎯 Meta optimise tes publicités avec les données
```

---

## 🔧 Fichiers techniques impliqués

| Fichier | Rôle |
|---------|------|
| `agent-baobab/src/webhookHandler.js` | Gère les messages WhatsApp, détecte les commandes |
| `agent-baobab/src/metaCapiClient.js` | Envoie les événements à Meta CAPI |
| `agent-baobab/src/database/conversionsRepository.js` | Sauvegarde/récupère les conversions en DB |
| `agent-baobab/src/purchaseTracker.js` | Gère les Purchase après livraison |
| `agent-baobab/prisma/schema.prisma` | Structure de la base de données |
| `dashboard/app/api/commandes/route.ts` | API pour lister les commandes |
| `dashboard/app/api/commandes/[id]/confirm-purchase/route.ts` | API pour confirmer un Purchase |
| `dashboard/app/commandes/page.tsx` | Interface du dashboard commandes |

---

## ❓ FAQ

### Pourquoi 2 événements (InitiateCheckout + Purchase) ?

- **InitiateCheckout** : Mesure les **intentions d'achat** (le client a confirmé mais pas encore payé)
- **Purchase** : Mesure les **achats réels** (le client a payé et reçu le produit)

Meta utilise les 2 pour optimiser tes publicités.

### Comment exporter mes données vers Meta ?

1. Va sur le dashboard commandes
2. Clique sur "Exporter CSV"
3. Upload le fichier dans Meta Events Manager > Import Offline Events

### Le bouton "Exporter CSV" n'apparaît pas ?

Le bouton n'apparaît que s'il y a des commandes à exporter (non encore exportées).

### Je peux exporter plusieurs fois ?

Une commande exportée est marquée "CSV" et ne sera plus incluse dans les exports suivants. Chaque export ne contient que les nouvelles commandes.

---

**Fin du guide** 🎉
