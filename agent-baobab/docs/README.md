# Documentation Agent Baobab - Kumba

## 📚 Documents disponibles

- **[META_CAPI.md](./META_CAPI.md)** - Guide complet Meta Conversions API
- **[STRUCTURE.md](./STRUCTURE.md)** - Architecture et structure du projet

## 🔗 Liens utiles

- [README principal](../README.md) - Guide de démarrage
- [Prompt système](../src/prompts/system-prompt.md) - Configuration de l'IA Kumba

## 📋 Vue d'ensemble

Agent Baobab est un agent commercial IA sur WhatsApp pour vendre de la poudre de baobab en Côte d'Ivoire.

### Technologies

- **Backend** : Node.js + Express
- **IA** : Claude API (Anthropic)
- **Base de données** : SQLite + Prisma
- **Messaging** : WhatsApp Business Cloud API
- **Analytics** : Meta Conversions API (CAPI)
- **Notifications** : Telegram

### Workflow

1. Client envoie message WhatsApp → Webhook Meta
2. Kumba (Claude) génère réponse personnalisée
3. Détection commande → Enregistrement BDD
4. Notification Telegram + Export CSV pour Meta
5. Dashboard Next.js pour suivi conversations/commandes
