# Configuration Webhook WhatsApp - Meta for Developers

Ce guide explique comment configurer le webhook WhatsApp dans Meta for Developers pour que Kumba puisse recevoir et répondre aux messages.

## Prérequis

- Serveur accessible publiquement (pas `localhost`)
- URL HTTPS (Meta exige HTTPS pour la production)
- Port configuré (par défaut: 3000)

## Option 1 : Développement local avec ngrok (RECOMMANDÉ pour tests)

### 1. Installer ngrok

```bash
# Windows (avec Chocolatey)
choco install ngrok

# Ou télécharger depuis https://ngrok.com/download
```

### 2. Créer un tunnel vers votre serveur local

```bash
# Lancer votre serveur
npm start

# Dans un autre terminal, créer le tunnel
ngrok http 3000
```

Vous obtiendrez une URL publique comme :
```
https://abc123.ngrok-free.app
```

### 3. Configurer dans Meta for Developers

1. Aller sur https://developers.facebook.com/
2. Sélectionner votre application WhatsApp
3. Menu latéral → **WhatsApp** → **Configuration**
4. Section **Webhooks** → Cliquer **Modifier**

5. Remplir les champs :
   - **URL de rappel** : `https://abc123.ngrok-free.app/webhook`
   - **Verify token** : `baobab_webhook_secret_2025` (celui dans votre .env)

6. Cliquer **Vérifier et enregistrer**

7. S'abonner aux événements :
   - Cocher : **messages**
   - Cliquer **Enregistrer**

## Option 2 : Déploiement production (VPS, Cloud)

### Plateformes recommandées

**Railway** (Facile, gratuit pour commencer)
```bash
# 1. Installer Railway CLI
npm i -g @railway/cli

# 2. Login
railway login

# 3. Déployer
railway up

# 4. Ajouter les variables d'environnement dans Railway dashboard
```

**Heroku** (Classique)
```bash
heroku create agent-baobab-whatsapp
heroku config:set CLAUDE_API_KEY=sk-ant-...
heroku config:set WHATSAPP_ACCESS_TOKEN=EAAM...
# ... autres variables
git push heroku main
```

**Render** (Gratuit)
1. Connecter votre repo GitHub
2. Ajouter variables d'environnement dans dashboard
3. Déployer automatiquement

**VPS Direct** (DigitalOcean, Linode, AWS EC2)
```bash
# 1. Installer Node.js sur le VPS
# 2. Cloner le repo
# 3. npm install
# 4. Configurer Nginx/Caddy pour HTTPS
# 5. PM2 pour garder le process actif
pm2 start src/index.js --name agent-baobab
pm2 save
pm2 startup
```

### Obtenir HTTPS (obligatoire)

**Let's Encrypt (gratuit)** avec Caddy ou Certbot :
```bash
# Avec Caddy (plus simple)
caddy reverse-proxy --from yourdomain.com --to localhost:3000
```

## Vérification

Une fois configuré, vous devriez voir dans vos logs :
```
✅ Webhook vérifié avec succès
```

## Tester le webhook

### Test manuel avec curl

```bash
curl -X POST https://votre-url.com/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "object": "whatsapp_business_account",
    "entry": [{
      "changes": [{
        "value": {
          "messages": [{
            "from": "+2250143329517",
            "id": "test_123",
            "text": {"body": "Bonjour"},
            "type": "text"
          }]
        }
      }]
    }]
  }'
```

### Test depuis WhatsApp

1. Envoyer un message au numéro de test WhatsApp
2. Kumba devrait répondre automatiquement
3. Vérifier les logs du serveur :
   ```
   📩 Message reçu de +2250143329517: "Bonjour"
   🤖 Envoi à Claude...
   ✅ Réponse envoyée à +2250143329517
   ```

## Dépannage

### Erreur "Webhook verification failed"
- Vérifier que `WEBHOOK_VERIFY_TOKEN` dans .env correspond exactement à celui entré dans Meta
- S'assurer que le serveur est accessible publiquement (pas localhost)

### Pas de messages reçus
- Vérifier que vous êtes bien abonné à l'événement **messages** dans Meta
- Vérifier les logs du serveur (`npm start`)
- Tester l'endpoint manuellement avec curl

### Erreur d'envoi WhatsApp
- Vérifier `WHATSAPP_ACCESS_TOKEN` dans .env
- Vérifier `WHATSAPP_PHONE_NUMBER_ID` dans .env
- Le token peut expirer, en regénérer un nouveau dans Meta

## Variables d'environnement requises

Assurez-vous que toutes ces variables sont configurées :

```env
CLAUDE_API_KEY=sk-ant-...
WHATSAPP_PHONE_NUMBER_ID=1052536167947652
WHATSAPP_ACCESS_TOKEN=EAAM...
WEBHOOK_VERIFY_TOKEN=baobab_webhook_secret_2025
PORT=3000
```

## Sécurité

- **JAMAIS** committer le fichier `.env`
- Utiliser des tokens avec durée de vie limitée
- Valider la signature des webhooks Meta (à implémenter en production)
- Utiliser HTTPS en production (obligatoire)

## Ressources

- [Documentation officielle WhatsApp Business Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [Ngrok documentation](https://ngrok.com/docs)
- [Meta for Developers](https://developers.facebook.com/)
