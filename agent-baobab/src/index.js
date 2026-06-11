import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from './config.js';
import { verifyWebhook, handleIncomingMessage } from './webhookHandler.js';
import { startPdfScheduler, runPdfScheduleManually, getPdfStats } from './pdfScheduler.js';
import { startWellnessScheduler, runWellnessChecksManually, getWellnessStats } from './wellnessScheduler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

// Servir les fichiers statiques (images marketing et PDFs)
app.use('/images', express.static(join(__dirname, '..', 'public', 'images')));
app.use('/pdfs', express.static(join(__dirname, '..', 'public', 'pdfs')));

// Trust proxy - pour ngrok et autres proxies (X-Forwarded-For)
app.set('trust proxy', true);

// CORS - autoriser le dashboard frontend (Vercel)
const corsOptions = {
  origin: config.app.corsOrigin || '*',
  methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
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

  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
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
app.post('/api/send-manual', async (req, res) => {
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
app.post('/api/follow-up', async (req, res) => {
  try {
    const { phone, conversionId } = req.body;

    if (!phone || !conversionId) {
      return res.status(400).json({ error: 'Phone et conversionId requis' });
    }

    const { sendFollowUp } = await import('./followUpHandler.js');
    const result = await sendFollowUp(phone, conversionId);

    res.json(result);
  } catch (error) {
    console.error('❌ Erreur relance:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// POST /api/follow-up/bulk - Envoyer des relances à plusieurs clients
app.post('/api/follow-up/bulk', async (req, res) => {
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

// GET /api/pdfs/stats - Obtenir les stats des PDFs disponibles
app.get('/api/pdfs/stats', (req, res) => {
  const stats = getPdfStats();
  res.json(stats);
});

// GET /api/pdfs - Lister tous les PDFs avec détails
app.get('/api/pdfs', (req, res) => {
  try {
    const pdfDir = join(__dirname, '..', 'public', 'pdfs');
    const fs = require('fs');

    if (!fs.existsSync(pdfDir)) {
      return res.json({ pdfs: [] });
    }

    const files = fs.readdirSync(pdfDir)
      .filter(f => f.endsWith('.pdf'))
      .map(filename => {
        const match = filename.match(/^(\d+)[_-]?(.*)\.pdf$/i);
        const stats = fs.statSync(join(pdfDir, filename));
        const baseUrl = process.env.RENDER_EXTERNAL_HOSTNAME
          ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`
          : `http://localhost:${process.env.PORT || 3000}`;

        return {
          filename,
          number: match ? parseInt(match[1], 10) : 0,
          title: match ? match[2]?.replace(/[_-]/g, ' ').trim() || `Guide ${match[1]}` : filename,
          size: stats.size,
          uploadedAt: stats.mtime,
          url: `${baseUrl}/pdfs/${filename}`,
        };
      })
      .sort((a, b) => a.number - b.number);

    res.json({ pdfs: files });
  } catch (error) {
    console.error('❌ Erreur liste PDFs:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/pdfs/upload - Uploader un nouveau PDF
app.post('/api/pdfs/upload', express.raw({ type: 'application/pdf', limit: '10mb' }), (req, res) => {
  try {
    const fs = require('fs');
    const pdfDir = join(__dirname, '..', 'public', 'pdfs');

    // Récupérer le nom du fichier depuis le header
    const filename = req.headers['x-filename'];
    if (!filename || !filename.endsWith('.pdf')) {
      return res.status(400).json({ error: 'Nom de fichier PDF requis (header x-filename)' });
    }

    // Valider le format du nom (XX_titre.pdf)
    if (!/^\d+[_-]?.+\.pdf$/i.test(filename)) {
      return res.status(400).json({
        error: 'Format invalide. Utilisez: 01_titre.pdf, 02_titre.pdf, etc.'
      });
    }

    // Créer le dossier si nécessaire
    if (!fs.existsSync(pdfDir)) {
      fs.mkdirSync(pdfDir, { recursive: true });
    }

    // Sauvegarder le fichier
    const filepath = join(pdfDir, filename);
    fs.writeFileSync(filepath, req.body);

    console.log(`📄 PDF uploadé: ${filename}`);
    res.json({ success: true, filename });
  } catch (error) {
    console.error('❌ Erreur upload PDF:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// DELETE /api/pdfs/:filename - Supprimer un PDF
app.delete('/api/pdfs/:filename', (req, res) => {
  try {
    const fs = require('fs');
    const { filename } = req.params;
    const pdfDir = join(__dirname, '..', 'public', 'pdfs');
    const filepath = join(pdfDir, filename);

    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'PDF non trouvé' });
    }

    fs.unlinkSync(filepath);
    console.log(`🗑️ PDF supprimé: ${filename}`);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Erreur suppression PDF:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/pdfs/send-now - Déclencher manuellement l'envoi des PDFs
app.post('/api/pdfs/send-now', async (req, res) => {
  try {
    console.log('🔧 Déclenchement manuel envoi PDFs...');
    await runPdfScheduleManually();
    res.json({ success: true, message: 'Envoi PDFs terminé' });
  } catch (error) {
    console.error('❌ Erreur envoi manuel PDFs:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// ==========================================
// GÉNÉRATION DE PDFs AVEC IA
// ==========================================

// GET /api/pdfs/ideas - Obtenir toutes les idées de PDFs avec leur statut
app.get('/api/pdfs/ideas', async (req, res) => {
  try {
    const { getAllIdeasWithStatus } = await import('./database/generatedPdfRepository.js');
    const ideas = await getAllIdeasWithStatus();
    res.json({ ideas });
  } catch (error) {
    console.error('❌ Erreur liste idées:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/pdfs/ideas/regenerate - Régénérer de nouvelles idées avec Claude
app.post('/api/pdfs/ideas/regenerate', async (req, res) => {
  try {
    const { generateNewIdeas } = await import('./services/pdfGenerator.js');
    const ideas = await generateNewIdeas();
    res.json({ ideas });
  } catch (error) {
    console.error('❌ Erreur régénération idées:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// POST /api/pdfs/generate - Générer des PDFs (séquentiellement)
app.post('/api/pdfs/generate', async (req, res) => {
  try {
    const { keys } = req.body;

    if (!keys || !Array.isArray(keys) || keys.length === 0) {
      return res.status(400).json({ error: 'Liste de clés requise' });
    }

    // Importer les modules nécessaires
    const { generatePdfContent } = await import('./services/pdfGenerator.js');
    const { saveGeneratedPdf } = await import('./database/generatedPdfRepository.js');
    const { getPdfIdeaByKey } = await import('./config/pdfIdeas.js');

    const results = [];

    for (const key of keys) {
      const idea = getPdfIdeaByKey(key);
      if (!idea) {
        results.push({ key, success: false, error: 'Idée non trouvée' });
        continue;
      }

      console.log(`🤖 Génération PDF: ${idea.title}...`);

      const result = await generatePdfContent(key);

      if (result.success) {
        // Sauvegarder en base de données
        const saved = await saveGeneratedPdf(
          key,
          idea.title,
          idea.description,
          result.html,
          idea.weekNumber
        );

        results.push({
          key,
          id: saved.id,
          title: idea.title,
          success: true
        });
      } else {
        results.push({
          key,
          title: idea.title,
          success: false,
          error: result.error
        });
      }
    }

    res.json({
      success: true,
      generated: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      results
    });
  } catch (error) {
    console.error('❌ Erreur génération PDFs:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// GET /api/pdfs/generated - Obtenir les PDFs générés (drafts)
app.get('/api/pdfs/generated', async (req, res) => {
  try {
    const { getDraftPdfs, countPdfsByStatus } = await import('./database/generatedPdfRepository.js');
    const [drafts, counts] = await Promise.all([
      getDraftPdfs(),
      countPdfsByStatus()
    ]);
    res.json({ drafts, counts });
  } catch (error) {
    console.error('❌ Erreur liste PDFs générés:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /api/pdfs/generated/:id/preview - Prévisualiser un PDF (HTML)
app.get('/api/pdfs/generated/:id/preview', async (req, res) => {
  try {
    const { getPdfById } = await import('./database/generatedPdfRepository.js');
    const pdf = await getPdfById(req.params.id);

    if (!pdf) {
      return res.status(404).json({ error: 'PDF non trouvé' });
    }

    // Retourner le HTML directement pour affichage dans iframe
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(pdf.htmlContent);
  } catch (error) {
    console.error('❌ Erreur prévisualisation:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /api/pdfs/generated/:id - Obtenir les détails d'un PDF
app.get('/api/pdfs/generated/:id', async (req, res) => {
  try {
    const { getPdfById } = await import('./database/generatedPdfRepository.js');
    const pdf = await getPdfById(req.params.id);

    if (!pdf) {
      return res.status(404).json({ error: 'PDF non trouvé' });
    }

    res.json({ pdf });
  } catch (error) {
    console.error('❌ Erreur détails PDF:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/pdfs/generated/:id/validate - Valider un PDF
app.post('/api/pdfs/generated/:id/validate', async (req, res) => {
  try {
    const { weekNumber } = req.body;
    const { validatePdf } = await import('./database/generatedPdfRepository.js');

    const pdf = await validatePdf(req.params.id, weekNumber);

    res.json({ success: true, pdf });
  } catch (error) {
    console.error('❌ Erreur validation PDF:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// POST /api/pdfs/generated/:id/reject - Rejeter un PDF
app.post('/api/pdfs/generated/:id/reject', async (req, res) => {
  try {
    const { rejectPdf } = await import('./database/generatedPdfRepository.js');

    const pdf = await rejectPdf(req.params.id);

    res.json({ success: true, pdf });
  } catch (error) {
    console.error('❌ Erreur rejet PDF:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// DELETE /api/pdfs/generated/:id - Supprimer un PDF généré
app.delete('/api/pdfs/generated/:id', async (req, res) => {
  try {
    const { deletePdf } = await import('./database/generatedPdfRepository.js');

    await deletePdf(req.params.id);

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Erreur suppression PDF:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// GET /api/pdfs/calendar - Obtenir le calendrier des PDFs validés
app.get('/api/pdfs/calendar', async (req, res) => {
  try {
    const { getValidatedPdfsCalendar } = await import('./database/generatedPdfRepository.js');
    const calendar = await getValidatedPdfsCalendar();
    res.json({ calendar });
  } catch (error) {
    console.error('❌ Erreur calendrier:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ==========================================
// WELLNESS CHECKS (SUIVI BIEN-ÊTRE)
// ==========================================

// GET /api/wellness/stats - Obtenir les stats des wellness checks
app.get('/api/wellness/stats', async (req, res) => {
  try {
    const stats = await getWellnessStats();
    res.json(stats);
  } catch (error) {
    console.error('❌ Erreur stats wellness:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/wellness/send-now - Déclencher manuellement les wellness checks
app.post('/api/wellness/send-now', async (req, res) => {
  try {
    console.log('💚 Déclenchement manuel wellness checks...');
    const result = await runWellnessChecksManually();
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('❌ Erreur envoi manuel wellness:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
  }
});

// POST /api/wellness/send - Envoyer un wellness check à un client spécifique
app.post('/api/wellness/send', async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ error: 'Phone requis' });
    }

    const { sendWellnessCheck, calculateCureWeek } = await import('./wellnessCheckHandler.js');
    const prisma = (await import('./database/prismaClient.js')).default;

    // Récupérer les données du client
    const client = await prisma.conversion.findFirst({
      where: {
        OR: [
          { customerPhone: phone },
          { customerPhoneRaw: phone }
        ],
        deliveryStatus: 'delivered'
      },
      select: {
        customerName: true,
        deliveredAt: true,
        orderQuantity: true
      }
    });

    if (!client) {
      return res.status(404).json({ error: 'Client livré non trouvé' });
    }

    const result = await sendWellnessCheck(phone, {
      customerName: client.customerName,
      deliveredAt: client.deliveredAt,
      orderQuantity: client.orderQuantity
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error('❌ Erreur wellness check individuel:', error);
    res.status(500).json({ error: 'Erreur serveur', details: error.message });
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

  // Démarrer le scheduler PDF (envoi à 8h chaque jour)
  startPdfScheduler();
  const pdfStats = getPdfStats();
  console.log(`📚 PDFs disponibles: ${pdfStats.total}`);

  // Démarrer le scheduler Wellness (envoi à 10h chaque jour)
  startWellnessScheduler();
  console.log('');

  console.log('⏳ En attente de messages WhatsApp...');
});
