import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from './config.js';
import { verifyWebhook, handleIncomingMessage } from './webhookHandler.js';
import { startQualityMonitoring } from './qualityMonitor.js';
import { startAutoRelance } from './autoRelance.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

// Servir les fichiers statiques (images marketing)
app.use('/images', express.static(join(__dirname, '..', 'public', 'images')));

// Trust proxy - 1 seul saut (Render/ngrok) : `true` permettrait de forger
// X-Forwarded-For et de contourner le rate-limit par IP
app.set('trust proxy', 1);

// CORS - autoriser le dashboard frontend (Vercel)
// Sans CORS_ORIGIN explicite : pas de wildcard + credentials (combo invalide navigateur).
// Les appels dashboard passent côté serveur (backendFetch) → non concernés par CORS.
const corsOptions = config.app.corsOrigin
  ? {
      origin: config.app.corsOrigin,
      methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
      credentials: true,
    }
  : {
      origin: '*',
      methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
      credentials: false,
    };
app.use(cors(corsOptions));

// Rate limiting - protection contre les abus
const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // Max 100 requêtes par minute par IP
  message: { error: 'Trop de requêtes, réessayez plus tard' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Middleware pour parser JSON avec raw body pour signature
app.use(express.json({
  verify: (req, res, buf) => {
    req.rawBody = buf; // Garder le body brut pour vérifier la signature
  }
}));

/**
 * Vérifier la signature du webhook Meta (X-Hub-Signature-256)
 * @param {Request} req - Requête Express
 * @returns {boolean}
 */
function verifyWebhookSignature(req) {
  const signature = req.headers['x-hub-signature-256'];

  // En développement, permettre les requêtes sans signature (tests locaux)
  if (config.app.env === 'development' && !signature) {
    console.log('⚠️ Mode dev: signature non vérifiée');
    return true;
  }

  if (!signature || !req.rawBody) {
    return false;
  }

  const appSecret = config.whatsapp.appSecret;
  if (!appSecret) {
    console.log('⚠️ APP_SECRET non configuré, signature non vérifiée');
    return true; // Permettre si pas configuré (backward compatible)
  }

  const expectedSignature = 'sha256=' +
    crypto.createHmac('sha256', appSecret)
      .update(req.rawBody)
      .digest('hex');

  // timingSafeEqual jette une RangeError si les longueurs diffèrent :
  // une signature forgée de mauvaise longueur ne doit PAS faire planter le serveur
  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);
  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  } catch {
    return false;
  }
}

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

/**
 * Protection des endpoints internes appelés par le dashboard.
 * ACTIVATION DOUCE : si INTERNAL_API_KEY n'est PAS définie, on laisse tout passer
 * (comportement actuel, rien ne casse). Dès qu'elle est définie (sur Render ET
 * envoyée par le dashboard via x-api-key), la clé devient obligatoire.
 * N'est JAMAIS appliquée à /webhook ni /health (Meta doit y accéder librement).
 */
function requireInternalKey(req, res, next) {
  const expected = process.env.INTERNAL_API_KEY;
  if (!expected) return next(); // pas configurée → on laisse passer
  const provided = req.headers['x-api-key'];
  if (provided && provided === expected) return next();
  return res.status(401).json({ error: 'Non autorisé' });
}

// GET /webhook - Vérification webhook Meta
app.get('/webhook', (req, res) => {
  const result = verifyWebhook(req.query);

  if (result === 403) {
    return res.sendStatus(403);
  }

  res.status(200).send(result);
});

// POST /webhook - Réception messages WhatsApp (avec rate limiting)
app.post('/webhook', webhookLimiter, async (req, res) => {
  // Vérifier la signature du webhook
  if (!verifyWebhookSignature(req)) {
    console.error('❌ Signature webhook invalide');
    return res.sendStatus(403);
  }

  // Répondre immédiatement à Meta (obligatoire dans les 20 secondes)
  res.sendStatus(200);

  // Traiter le message de manière asynchrone
  handleIncomingMessage(req.body).catch((error) => {
    console.error('❌ Erreur traitement webhook:', error);
  });
});

// POST /api/send-manual - Envoyer un message manuel (intervention superviseur)
app.post('/api/send-manual', requireInternalKey, async (req, res) => {
  try {
    const { phone, message } = req.body;

    if (!phone || !message) {
      return res.status(400).json({ error: 'Phone et message requis' });
    }

    // Importer dynamiquement pour éviter les dépendances circulaires
    const { sendManualMessage } = await import('./manualMessageHandler.js');

    await sendManualMessage(phone, message);

    res.json({ success: true, message: 'Message envoyé' });
  } catch (error) {
    console.error('❌ Erreur envoi manuel:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/follow-up - Envoyer une relance à un client
app.post('/api/follow-up', requireInternalKey, async (req, res) => {
  try {
    const { phone, conversionId } = req.body;

    // Prisma exige un Int : valider le type AVANT tout envoi (un id invalide
    // faisait échouer l'écriture DB après l'envoi WhatsApp → double envoi au retry)
    const id = Number(conversionId);
    if (!phone || !Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Phone et conversionId (entier) requis' });
    }

    const { sendFollowUp } = await import('./followUpHandler.js');
    const result = await sendFollowUp(phone, id);

    res.json(result);
  } catch (error) {
    console.error('❌ Erreur relance:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// POST /api/follow-up/bulk - Envoyer des relances à plusieurs clients
app.post('/api/follow-up/bulk', requireInternalKey, async (req, res) => {
  try {
    const { clients } = req.body;

    if (!clients || !Array.isArray(clients) || clients.length === 0) {
      return res.status(400).json({ error: 'Liste de clients requise' });
    }

    const { sendBulkFollowUp } = await import('./followUpHandler.js');
    const result = await sendBulkFollowUp(clients);

    res.json(result);
  } catch (error) {
    console.error('❌ Erreur relances bulk:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// POST /api/relance - Relance texte (ou média par lien) à un client
app.post('/api/relance', requireInternalKey, async (req, res) => {
  try {
    const { phone, type, mediaUrl } = req.body;

    if (!phone || !type) {
      return res.status(400).json({ error: 'phone et type requis' });
    }

    const { sendRelance } = await import('./relanceHandler.js');
    const media = mediaUrl ? { link: mediaUrl } : null;
    const result = await sendRelance(phone, type, media);

    res.json(result);
  } catch (error) {
    console.error('❌ Erreur relance:', error);
    res.status(500).json({ error: error.message || 'Erreur serveur' });
  }
});

// POST /api/relance/media?phone=&type= - Relance avec fichier uploadé (PDF/vidéo)
// Le fichier est dans le body brut, son type dans Content-Type, son nom dans x-filename
app.post('/api/relance/media', requireInternalKey, express.raw({ type: () => true, limit: '30mb' }), async (req, res) => {
  try {
    const { phone, type } = req.query;
    const mime = req.headers['content-type'];
    const filename = req.headers['x-filename'] || 'fichier';

    if (!phone || !type) {
      return res.status(400).json({ error: 'phone et type requis' });
    }
    if (!req.body || !req.body.length) {
      return res.status(400).json({ error: 'Fichier manquant' });
    }

    const { uploadWhatsAppMedia } = await import('./whatsappClient.js');
    const { sendRelance } = await import('./relanceHandler.js');

    const mediaId = await uploadWhatsAppMedia(req.body, mime, filename);
    const result = await sendRelance(phone, type, { id: mediaId });

    res.json(result);
  } catch (error) {
    console.error('❌ Erreur relance média:', error);
    res.status(500).json({ error: error.message || 'Erreur serveur' });
  }
});

// GET /api/relance/history?phone= - Historique des relances par type
app.get('/api/relance/history', requireInternalKey, async (req, res) => {
  try {
    const { phone } = req.query;

    if (!phone) {
      return res.status(400).json({ error: 'phone requis' });
    }

    const { getRelanceHistory } = await import('./relanceHandler.js');
    const history = await getRelanceHistory(phone);

    res.json(history);
  } catch (error) {
    console.error('❌ Erreur historique relance:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Démarrer le serveur
const PORT = config.app.port;

app.listen(PORT, () => {
  // Construire l'URL de base selon l'environnement
  const baseUrl = config.app.env === 'production' && process.env.RENDER_EXTERNAL_HOSTNAME
    ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`
    : `http://localhost:${PORT}`;

  console.log('🌳 Agent Baobab WhatsApp - Kumba');
  console.log('================================');
  console.log(`✅ Serveur démarré sur port ${PORT}`);
  console.log(`📱 Webhook: ${baseUrl}/webhook`);
  console.log(`❤️  Health check: ${baseUrl}/health`);
  console.log(`🤖 Modèle: ${config.claude.model}`);
  console.log(`📍 Zone: ${config.product.deliveryZone}`);
  console.log('');
  console.log('⏳ En attente de messages WhatsApp...');

  // Surveillance de la note qualité WhatsApp (alerte Telegram si dégradée)
  startQualityMonitoring();

  // Relance automatique des conversations actives qui se sont arrêtées
  startAutoRelance();
});
