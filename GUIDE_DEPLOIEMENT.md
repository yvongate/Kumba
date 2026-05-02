# 🚀 Guide de Déploiement - Agent Baobab (Kumba)

## Stack Finale
- **Backend** : Render.com (gratuit)
- **Database** : Render PostgreSQL (gratuit)
- **Dashboard** : Vercel (gratuit)

**Coût total : 0€/mois** ✅

---

## ✅ Checklist Pré-déploiement

### Backend (agent-baobab)
- [x] `render.yaml` créé
- [x] `.dockerignore` créé
- [x] `.env.example` mis à jour avec DATABASE_URL et CORS_ORIGIN
- [x] Prisma schema migré vers PostgreSQL
- [x] CORS configuré dans `src/index.js`
- [x] `package.json` avec engines Node >= 18

### Dashboard
- [x] `.env.example` créé
- [x] `package.json` avec postinstall: prisma generate
- [x] Prisma schema PostgreSQL

---

## 📋 Étape 1 : Créer compte Render

1. Aller sur **https://render.com**
2. Sign up avec GitHub
3. Connecter ta carte prépayée (optionnel, le tier gratuit ne la demande pas au début)

---

## 🗄️ Étape 2 : Créer la base de données PostgreSQL

1. Dashboard Render → **New +** → **PostgreSQL**
2. Remplir :
   - **Name** : `agent-baobab-db`
   - **Database** : `kumba_db`
   - **Region** : **Frankfurt (EU Central)**
   - **Plan** : **Free**
3. **Create Database**
4. ⏳ Attendre 2-3 minutes
5. **IMPORTANT** : Copier **Internal Database URL** (commence par `postgresql://...`)
   - Garde-le dans un fichier texte, tu en auras besoin

---

## 🚀 Étape 3 : Déployer le Backend

### A. Push sur GitHub (si pas déjà fait)

```bash
cd C:\Users\Yvon\Desktop\agent_wha
git add .
git commit -m "1er deploiement"
git push
```

### B. Créer le Web Service

1. Dashboard Render → **New +** → **Blueprint**
2. Connecter ton repo GitHub
3. Sélectionner le repo (agent_wha)
4. Render détecte `agent-baobab/render.yaml`
5. Cliquer **Apply**

### C. Configurer les variables d'environnement

Render va te demander les variables manquantes (celles avec `sync: false` dans render.yaml).

**Copie-colle ces valeurs** (remplace les XXX par tes vraies valeurs) :

```bash
# Database (coller l'URL copiée à l'étape 2)
DATABASE_URL=postgresql://...

# Claude
CLAUDE_API_KEY=sk-ant-xxxxx

# WhatsApp
WHATSAPP_PHONE_NUMBER_ID=123456789
WHATSAPP_BUSINESS_ACCOUNT_ID=123456789
WHATSAPP_ACCESS_TOKEN=ton-token-permanent
WHATSAPP_APP_SECRET=ton-app-secret
WHATSAPP_TEST_NUMBER=+15551594363

# Telegram
TELEGRAM_BOT_TOKEN=123456:ABC-xxxxx
TELEGRAM_CHAT_ID=123456789

# Yvon
YVON_WHATSAPP_NUMBER=+225xxxxxxxxx

# Meta CAPI (optionnel)
META_DATASET_ID=ton-dataset-id
META_CAPI_ACCESS_TOKEN=ton-capi-token
META_TEST_EVENT_CODE=TEST12345

# Webhook
WEBHOOK_VERIFY_TOKEN=baobab_webhook_secret_2025

# CORS (laisser VIDE pour l'instant)
CORS_ORIGIN=
```

6. Cliquer **Create** → Le déploiement démarre (5-10 min)

---

## ✅ Étape 4 : Vérifier le Backend

1. Une fois déployé, copier **l'URL du service** (ex: `https://agent-baobab-backend.onrender.com`)
2. Tester dans le navigateur :
   ```
   https://agent-baobab-backend.onrender.com/health
   ```

   Tu devrais voir :
   ```json
   {
     "status": "ok",
     "service": "agent-baobab-whatsapp",
     "agent": "Kumba"
   }
   ```

✅ **Backend opérationnel !**

---

## 📱 Étape 5 : Configurer le Webhook Meta

1. Aller sur **https://developers.facebook.com**
2. Sélectionner ton app WhatsApp
3. **WhatsApp → Configuration → Webhooks**
4. Modifier :
   - **URL de rappel** : `https://ton-backend.onrender.com/webhook`
   - **Token de vérification** : `baobab_webhook_secret_2025`
5. **Vérifier et enregistrer**
6. S'abonner à : **messages**

---

## 📊 Étape 6 : Déployer le Dashboard sur Vercel

### A. Créer compte Vercel

1. Aller sur **https://vercel.com**
2. Sign up avec GitHub

### B. Importer le projet

1. Dashboard Vercel → **Add New** → **Project**
2. Importer ton repo GitHub
3. **Root Directory** : `dashboard`
4. Render détecte Next.js automatiquement
5. **Environment Variables** → Ajouter :

```bash
# Database (MÊME URL que le backend Render)
DATABASE_URL=postgresql://...

# Backend Render
BACKEND_URL=https://ton-backend.onrender.com

# Auth
DASHBOARD_PASSWORD=ton-mot-de-passe
JWT_SECRET=chaine-aleatoire-32-caracteres-minimum
```

6. **Deploy** → Attendre 3-5 min

---

## 🔗 Étape 7 : Finaliser CORS

1. Une fois le dashboard déployé, copier **l'URL Vercel** (ex: `https://kumba-dashboard.vercel.app`)
2. Retourner sur **Render** → Service backend → **Environment**
3. Modifier :
   ```
   CORS_ORIGIN=https://kumba-dashboard.vercel.app
   ```
4. **Save Changes** → Service redémarre

---

## 🎉 Étape 8 : TESTER

### Test 1 : WhatsApp
Envoie un message au numéro WhatsApp :
```
Bonjour
```

Réponse attendue :
```
Bonjour ! C'est Kumba, médecin et conseillère en produits naturels et bien-être 👋
```

### Test 2 : Dashboard
1. Aller sur `https://ton-dashboard.vercel.app/login`
2. Entrer le mot de passe
3. Tu devrais voir les conversations

---

## ⚠️ IMPORTANT : Auto-Sleep Render

Le tier gratuit Render **s'endort après 15 min d'inactivité**.

**Impact** : Premier message WhatsApp peut échouer (cold start 30-60s)

### Solution : Keep-Alive (Gratuit)

1. Créer compte **UptimeRobot** : https://uptimerobot.com
2. Créer un monitor :
   - **Type** : HTTP(s)
   - **URL** : `https://ton-backend.onrender.com/health`
   - **Interval** : 5 minutes
3. Activer → Ton backend ne dormira plus jamais ✅

---

## 🛠️ Maintenance

### Voir les logs
- **Backend** : Render Dashboard → Service → Logs
- **Dashboard** : Vercel Dashboard → Project → Logs

### Redéployer
```bash
git add .
git commit -m "Update"
git push
```
→ Auto-redeploy sur Render et Vercel

### Accéder à la base
Render Dashboard → Database → **Connect** (psql)

---

## 🆘 Troubleshooting

| Problème | Solution |
|----------|----------|
| Health check échoue | Vérifier logs Render pour erreur |
| Webhook Meta échoue | Vérifier WEBHOOK_VERIFY_TOKEN |
| Dashboard vide | Vérifier DATABASE_URL identique backend/dashboard |
| Prisma error P1001 | Vérifier DATABASE_URL bien configuré |
| Cold start long | Activer UptimeRobot |

---

## 📞 Support

- **Render** : https://render.com/docs
- **Vercel** : https://vercel.com/docs
- **Meta WhatsApp** : https://developers.facebook.com/docs/whatsapp

---

## ✅ Checklist Post-Déploiement

- [ ] Backend health check fonctionne
- [ ] Webhook Meta configuré
- [ ] Test WhatsApp OK
- [ ] Dashboard accessible
- [ ] Dashboard affiche conversations
- [ ] UptimeRobot configuré (optionnel mais recommandé)
- [ ] Logs backend sans erreur
- [ ] Telegram notifications fonctionnent

---

**Félicitations ! 🎉 Ton agent Kumba est en production !**
