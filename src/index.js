import express from 'express';
import { config } from './config.js';
import { verifyWebhook, handleIncomingMessage } from './webhookHandler.js';

const app = express();

// Middleware pour parser JSON
app.use(express.json());

// Endpoint de santé
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'agent-baobab-whatsapp',
    agent: 'Kumba',
    model: config.claude.model,
    env: config.app.env,
  });
});

// GET /webhook - Vérification webhook Meta
app.get('/webhook', (req, res) => {
  const result = verifyWebhook(req.query);

  if (result === 403) {
    return res.sendStatus(403);
  }

  res.status(200).send(result);
});

// POST /webhook - Réception messages WhatsApp
app.post('/webhook', async (req, res) => {
  // Répondre immédiatement à Meta (obligatoire dans les 20 secondes)
  res.sendStatus(200);

  // Traiter le message de manière asynchrone
  handleIncomingMessage(req.body).catch((error) => {
    console.error('❌ Erreur traitement webhook:', error);
  });
});

// Démarrer le serveur
const PORT = config.app.port;

app.listen(PORT, () => {
  console.log('🌳 Agent Baobab WhatsApp - Kumba');
  console.log('================================');
  console.log(`✅ Serveur démarré sur port ${PORT}`);
  console.log(`📱 Webhook: http://localhost:${PORT}/webhook`);
  console.log(`❤️  Health check: http://localhost:${PORT}/health`);
  console.log(`🤖 Modèle: ${config.claude.model}`);
  console.log(`📍 Zone: ${config.product.deliveryZone}`);
  console.log('');
  console.log('⏳ En attente de messages WhatsApp...');
});
