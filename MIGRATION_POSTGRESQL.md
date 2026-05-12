# 🔄 Migration SQLite → PostgreSQL

## ⚠️ CRITIQUE - À FAIRE AVANT DÉPLOIEMENT

Actuellement, ton projet utilise SQLite en local. **Sur Render, le système de fichiers est éphémère** = tu perdras TOUTES tes données à chaque redéploiement.

## 📋 Étapes de Migration

### Étape 1 : Créer une base PostgreSQL

**Option A - Neon.tech (GRATUIT À VIE - RECOMMANDÉ)**
1. Va sur https://neon.tech
2. Sign up avec GitHub
3. Créer un nouveau projet : `kumba-db`
4. Copier la **Connection String** (commence par `postgresql://`)

**Option B - Render (Gratuit 90 jours)**
1. Dashboard Render → **New +** → **PostgreSQL**
2. Name : `agent-baobab-db`
3. Plan : **Free**
4. Copier l'**Internal Database URL**

**Option C - Supabase (Gratuit à vie)**
1. Va sur https://supabase.com
2. New project : `kumba-db`
3. Settings → Database → Connection String (mode: Session)

---

### Étape 2 : Sauvegarder tes données actuelles (si tu en as)

```bash
# Si tu as des données importantes en SQLite
cd C:\Users\Yvon\Desktop\agent_wha\agent-baobab

# Export des données
node -e "
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const prisma = new PrismaClient();

async function backup() {
  const conversations = await prisma.conversation.findMany();
  const conversions = await prisma.conversion.findMany();

  fs.writeFileSync('backup-conversations.json', JSON.stringify(conversations, null, 2));
  fs.writeFileSync('backup-conversions.json', JSON.stringify(conversions, null, 2));

  console.log('✅ Backup créé');
  await prisma.\$disconnect();
}

backup();
"
```

---

### Étape 3 : Supprimer les migrations SQLite

```bash
cd C:\Users\Yvon\Desktop\agent_wha\agent-baobab

# Supprimer le dossier migrations SQLite
rm -rf prisma/migrations/

# Supprimer le fichier SQLite (si tu veux)
rm prisma/dev.db
```

---

### Étape 4 : Mettre à jour les variables d'environnement

**Fichier: `agent-baobab/.env`**
```bash
# Remplacer cette ligne:
DATABASE_URL="file:./dev.db"

# Par ton URL PostgreSQL (exemple Neon):
DATABASE_URL="postgresql://user:password@ep-xxx.us-east-1.aws.neon.tech/kumba_db?sslmode=require"
```

**Fichier: `dashboard/.env` (créer si n'existe pas)**
```bash
# Même URL que le backend
DATABASE_URL="postgresql://user:password@ep-xxx.us-east-1.aws.neon.tech/kumba_db?sslmode=require"

# Autres variables
BACKEND_URL=http://localhost:3000
DASHBOARD_EMAIL=Kouahoyvonmail@gmail.com
DASHBOARD_PASSWORD=Eveille2024
JWT_SECRET=kumba-dashboard-secret-key-change-in-production-2025
```

**Fichier: `dashboard/.env.local`** (également)
```bash
DATABASE_URL="postgresql://user:password@ep-xxx.us-east-1.aws.neon.tech/kumba_db?sslmode=require"
BACKEND_URL=http://localhost:3000
DASHBOARD_EMAIL=Kouahoyvonmail@gmail.com
DASHBOARD_PASSWORD=Eveille2024
JWT_SECRET=kumba-dashboard-secret-key-change-in-production-2025
```

---

### Étape 5 : Recréer les migrations en PostgreSQL

```bash
cd C:\Users\Yvon\Desktop\agent_wha\agent-baobab

# Créer les migrations PostgreSQL
npx prisma migrate dev --name init

# Vérifier que ça a marché
npx prisma studio
```

✅ Tu devrais voir tes tables dans Prisma Studio !

---

### Étape 6 : Mettre à jour le dashboard

```bash
cd C:\Users\Yvon\Desktop\agent_wha\dashboard

# Générer le client Prisma
npx prisma generate

# Créer les migrations (optionnel car même DB)
npx prisma migrate deploy
```

---

### Étape 7 : Restaurer tes données (si tu as fait un backup)

```bash
cd C:\Users\Yvon\Desktop\agent_wha\agent-baobab

# Script de restauration
node -e "
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const prisma = new PrismaClient();

async function restore() {
  const conversations = JSON.parse(fs.readFileSync('backup-conversations.json'));
  const conversions = JSON.parse(fs.readFileSync('backup-conversions.json'));

  // Restaurer conversations
  for (const conv of conversations) {
    await prisma.conversation.create({ data: conv });
  }

  // Restaurer conversions
  for (const conversion of conversions) {
    await prisma.conversion.create({ data: conversion });
  }

  console.log('✅ Données restaurées');
  await prisma.\$disconnect();
}

restore();
"
```

---

### Étape 8 : Tester en local

```bash
# Terminal 1 - Backend
cd agent-baobab
npm start

# Terminal 2 - Dashboard
cd dashboard
npm run dev
```

Teste :
1. Envoie un message WhatsApp → Vérifier dans Prisma Studio
2. Dashboard → Login → Vérifier les conversations
3. Créer une commande → Confirmer Purchase

---

## ✅ Vérifications finales

- [ ] PostgreSQL accessible (teste avec Prisma Studio)
- [ ] Backend démarre sans erreur
- [ ] Dashboard démarre sans erreur
- [ ] Les données se sauvegardent en DB
- [ ] Les deux projets utilisent la même URL PostgreSQL

---

## 🆘 Troubleshooting

### Erreur : "Can't reach database server"
- Vérifie que l'URL PostgreSQL est correcte
- Ajoute `?sslmode=require` à la fin de l'URL si nécessaire
- Vérifie que tu as accès internet

### Erreur : "Migration failed"
- Supprime le dossier `prisma/migrations/` complètement
- Relance `npx prisma migrate dev --name init`

### Erreur : "Schema not found"
- Vérifie que `DATABASE_URL` est bien dans `.env`
- Relance `npx prisma generate`

---

## 📞 Support

Si tu rencontres un problème, vérifie :
1. Que l'URL PostgreSQL est bien copiée (sans espaces)
2. Que tu as bien supprimé le dossier `prisma/migrations/`
3. Que les deux projets (backend + dashboard) utilisent la même DB URL

---

**Une fois la migration terminée, ton projet sera prêt pour le déploiement sur Render ! 🚀**
