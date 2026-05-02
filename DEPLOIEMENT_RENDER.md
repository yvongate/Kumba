# Guide de Déploiement Render.com

## Architecture finale
- **Backend (agent-baobab)** : Render Web Service (Frankfurt)
- **Database** : Render PostgreSQL (Frankfurt)
- **Dashboard** : Vercel (Next.js)

---

## Étape 1 : Préparer le code

### A. Push sur GitHub (si pas déjà fait)

```bash
cd agent-baobab
git init
git add .
git commit -m "Prepare for Render deployment"
git remote add origin https://github.com/ton-username/agent-baobab.git
git push -u origin main
```

---

## Étape 2 : Déployer sur Render

### A. Créer un compte Render
1. Aller sur https://render.com
2. Sign up avec GitHub
3. Connecter ta carte prépayée (optionnel pour tier gratuit)

### B. Créer la base de données PostgreSQL

1. Dashboard Render → **New +** → **PostgreSQL**
2. Configuration :
   - **Name** : `agent-baobab-db`
   - **Database** : `kumba_db`
   - **Region** : `Frankfurt (EU Central)`
   - **Plan** : `Free`
3. Cliquer **Create Database**
4. ⏳ Attendre 2-3 minutes (création en cours)
5. **Copier** l'URL `Internal Database URL` (commence par `postgresql://...`)

### C. Déployer le backend

#### Option 1 : Via render.yaml (Recommandé)

1. Dashboard Render → **New +** → **Blueprint**
2. Connecter ton repo GitHub `agent-baobab`
3. Render détecte automatiquement `render.yaml`
4. Cliquer **Apply**
5. Configurer les variables d'environnement manquantes (voir section Variables)

#### Option 2 : Manuellement

1. Dashboard Render → **New +** → **Web Service**
2. Connecter ton repo GitHub `agent-baobab`
3. Configuration :
   - **Name** : `agent-baobab-backend`
   - **Region** : `Frankfurt`
   - **Branch** : `main`
   - **Root Directory** : (laisser vide)
   - **Runtime** : `Node`
   - **Build Command** : `npm install && npx prisma generate`
   - **Start Command** : `npx prisma migrate deploy && npm start`
   - **Plan** : `Free`
4. Cliquer **Create Web Service**

---

## Étape 3 : Configurer les variables d'environnement

Dans le dashboard Render → Ton service → **Environment**

### Variables CRITIQUES (à remplir absolument)

```
NODE_ENV=production
PORT=3000

# Database (copier depuis la base PostgreSQL créée)
DATABASE_URL=postgresql://user:password@hostname:5432/kumba_db

# Claude API
CLAUDE_API_KEY=sk-ant-xxxxx
CLAUDE_MODEL=claude-haiku-4-5

# WhatsApp Business API
WHATSAPP_PHONE_NUMBER_ID=123456789
WHATSAPP_BUSINESS_ACCOUNT_ID=123456789
WHATSAPP_ACCESS_TOKEN=ton-token-permanent-system-user
WHATSAPP_APP_SECRET=ton-app-secret (optionnel)
WHATSAPP_TEST_NUMBER=+15551594363
WHATSAPP_TEMPLATE_NAME=kumba_welcome

# Telegram Notifications
TELEGRAM_BOT_TOKEN=123456:ABC-xxxxx
TELEGRAM_CHAT_ID=123456789

# Yvon (réception commandes)
YVON_WHATSAPP_NUMBER=+225xxxxxxxxx

# Meta Conversions API (optionnel)
META_DATASET_ID=ton-dataset-id
META_CAPI_ACCESS_TOKEN=ton-capi-token
META_TEST_EVENT_CODE=TEST12345

# Produit
PRODUCT_NAME=Poudre de Baobab Bio
PRODUCT_PRICE_500G=12000
PRODUCT_CURRENCY=FCFA
PRODUCT_FORMATS=500g
DELIVERY_ZONE=Abidjan

# Webhook
WEBHOOK_VERIFY_TOKEN=baobab_webhook_secret_2025

# CORS (laisser vide pour l'instant, on mettra l'URL Vercel après)
CORS_ORIGIN=
```

Cliquer **Save Changes** → Le service redémarre automatiquement.

---

## Étape 4 : Vérifier le déploiement

### A. Tester l'API

1. Copier l'URL du service (ex: `https://agent-baobab-backend.onrender.com`)
2. Tester le health check :
   ```bash
   curl https://agent-baobab-backend.onrender.com/health
   ```

   Réponse attendue :
   ```json
   {
     "status": "ok",
     "service": "agent-baobab-whatsapp",
     "agent": "Kumba",
     "model": "claude-haiku-4-5",
     "env": "production"
   }
   ```

### B. Vérifier les logs

Dashboard Render → Ton service → **Logs**

Tu devrais voir :
```
🌳 Agent Baobab WhatsApp - Kumba
================================
✅ Serveur démarré sur port 3000
📱 Webhook: https://agent-baobab-backend.onrender.com/webhook
❤️  Health check: https://agent-baobab-backend.onrender.com/health
🤖 Modèle: claude-haiku-4-5
📍 Zone: Abidjan

⏳ En attente de messages WhatsApp...
```

---

## Étape 5 : Configurer le webhook Meta

1. Aller sur https://developers.facebook.com
2. Sélectionner ton app WhatsApp
3. **WhatsApp → Configuration**
4. Modifier l'URL du webhook :
   - **URL de rappel** : `https://agent-baobab-backend.onrender.com/webhook`
   - **Token de vérification** : `baobab_webhook_secret_2025` (celui dans WEBHOOK_VERIFY_TOKEN)
5. Cliquer **Vérifier et enregistrer**
6. S'abonner aux événements : **messages**

---

## Étape 6 : Tester WhatsApp

Envoie un message WhatsApp au numéro configuré :

```
Bonjour
```

Tu devrais recevoir :
```
Bonjour ! C'est Kumba, médecin et conseillère en produits naturels et bien-être 👋

Comment puis-je t'aider aujourd'hui ?
```

✅ Si ça marche : **Backend opérationnel** 🎉

---

## Étape 7 : Déployer le Dashboard sur Vercel

### A. Créer un compte Vercel
1. Aller sur https://vercel.com
2. Sign up avec GitHub

### B. Importer le projet

1. Dashboard Vercel → **Add New** → **Project**
2. Importer ton repo GitHub
3. Configuration :
   - **Framework Preset** : Next.js
   - **Root Directory** : `dashboard`
   - **Build Command** : `npm run build` (auto-détecté)
   - **Output Directory** : `.next` (auto-détecté)

### C. Variables d'environnement Vercel

Ajouter dans **Environment Variables** :

```
# Database (même URL que le backend Render)
DATABASE_URL=postgresql://user:password@hostname:5432/kumba_db

# Backend API Render
BACKEND_URL=https://agent-baobab-backend.onrender.com

# Auth Dashboard
DASHBOARD_PASSWORD=ton-mot-de-passe-dashboard
JWT_SECRET=une-chaine-aleatoire-32-caracteres-minimum
```

4. Cliquer **Deploy**

### D. Finaliser CORS

1. Une fois déployé, copier l'URL Vercel (ex: `https://kumba-dashboard.vercel.app`)
2. Retourner sur **Render** → Environment → Modifier :
   ```
   CORS_ORIGIN=https://kumba-dashboard.vercel.app
   ```
3. Save → Le backend redémarre

---

## Étape 8 : Tester le Dashboard

1. Aller sur `https://kumba-dashboard.vercel.app/login`
2. Entrer le mot de passe configuré
3. Tu devrais voir les conversations WhatsApp

---

## ⚠️ Points d'attention Render Free Tier

### Auto-sleep après 15 minutes d'inactivité
- Le service s'endort si pas de requête pendant 15 min
- Cold start : 30-60 secondes au réveil
- **Impact** : Premier message WhatsApp peut échouer si dormant

### Solution : Keep-alive (optionnel)

Utiliser un service externe pour ping toutes les 10 min :
- **UptimeRobot** (gratuit) : https://uptimerobot.com
- **Cron-job.org** (gratuit) : https://cron-job.org

Ping : `https://agent-baobab-backend.onrender.com/health` toutes les 10 min

---

## Maintenance

### Voir les logs
Dashboard Render → Service → **Logs**

### Redéployer
```bash
git add .
git commit -m "Update"
git push
```
→ Render redéploie automatiquement

### Base de données
Dashboard Render → Database → **Connect** pour psql

---

## Coûts

- **Render Backend** : Gratuit (750h/mois)
- **Render PostgreSQL** : Gratuit (1GB)
- **Vercel Dashboard** : Gratuit (100GB bandwidth)

**Total : 0€/mois** ✅

---

## Troubleshooting

### Erreur "Application failed to respond"
→ Vérifier les logs Render pour voir l'erreur exacte

### Webhook Meta échoue
→ Vérifier que WEBHOOK_VERIFY_TOKEN correspond

### Dashboard ne charge pas les données
→ Vérifier que DATABASE_URL est identique backend/dashboard

### Prisma error "P1001: Can't reach database"
→ Vérifier que DATABASE_URL est bien configuré

---

## Support

- **Render Docs** : https://render.com/docs
- **Render Community** : https://community.render.com
