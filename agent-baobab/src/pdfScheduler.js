import cron from 'node-cron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sendWhatsAppMessage, sendWhatsAppDocument } from './whatsappClient.js';
import {
  getClientsReadyForPdf,
  updatePdfSent,
  markAsCompleted,
  reactivateCompletedClients,
} from './database/pdfTrackingRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Chemin vers le dossier des PDFs
const PDF_DIR = path.join(__dirname, '..', 'public', 'pdfs');

// Messages personnalisés pour chaque PDF (tu peux les modifier)
const PDF_MESSAGES = {
  1: "Voici votre premier guide ! Il contient les bases pour bien démarrer avec le baobab.",
  2: "Cette semaine, découvrez comment maximiser les bienfaits du baobab.",
  3: "Voici des recettes délicieuses à base de baobab !",
  // Ajoute autant de messages que tu veux
  // Si pas de message spécifique, un message par défaut sera utilisé
};

const DEFAULT_MESSAGE = "Voici votre guide de la semaine. Bonne lecture !";

/**
 * Obtenir l'URL publique d'un PDF
 * @param {string} filename - Nom du fichier PDF
 * @returns {string}
 */
function getPdfUrl(filename) {
  const baseUrl = process.env.RENDER_EXTERNAL_HOSTNAME
    ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`
    : `http://localhost:${process.env.PORT || 3000}`;
  return `${baseUrl}/pdfs/${filename}`;
}

/**
 * Lister tous les PDFs disponibles dans le dossier
 * Format attendu: 01_titre.pdf, 02_titre.pdf, etc.
 * @returns {Array<{number: number, filename: string, title: string}>}
 */
function listAvailablePdfs() {
  try {
    if (!fs.existsSync(PDF_DIR)) {
      console.log('📁 Dossier PDFs non trouvé, création...');
      fs.mkdirSync(PDF_DIR, { recursive: true });
      return [];
    }

    const files = fs.readdirSync(PDF_DIR)
      .filter(f => f.endsWith('.pdf'))
      .map(filename => {
        // Extraire le numéro du début du nom (01_titre.pdf -> 1)
        const match = filename.match(/^(\d+)[_-]?(.*)\.pdf$/i);
        if (match) {
          return {
            number: parseInt(match[1], 10),
            filename,
            title: match[2]?.replace(/[_-]/g, ' ').trim() || `Guide ${match[1]}`,
          };
        }
        return null;
      })
      .filter(Boolean)
      .sort((a, b) => a.number - b.number);

    return files;
  } catch (error) {
    console.error('❌ Erreur lecture dossier PDFs:', error.message);
    return [];
  }
}

/**
 * Obtenir le prochain PDF à envoyer pour un client
 * @param {number} lastPdfNumber - Dernier numéro de PDF envoyé
 * @returns {object|null} - PDF suivant ou null si aucun
 */
function getNextPdf(lastPdfNumber) {
  const pdfs = listAvailablePdfs();
  const nextPdf = pdfs.find(pdf => pdf.number > lastPdfNumber);
  return nextPdf || null;
}

/**
 * Envoyer un PDF à un client
 * @param {object} client - Objet client du tracking
 * @param {object} pdf - Objet PDF à envoyer
 */
async function sendPdfToClient(client, pdf) {
  try {
    const firstName = client.customerName?.split(' ')[0] || 'cher(e) client(e)';
    const personalMessage = PDF_MESSAGES[pdf.number] || DEFAULT_MESSAGE;

    // Message personnalisé
    const message = `Bonjour ${firstName} ! 👋\n\n${personalMessage}\n\nN'hésitez pas si vous avez des questions !\n\nKumba`;

    // Envoyer le message texte d'abord
    await sendWhatsAppMessage(client.customerPhone, message);

    // Petit délai pour que les messages arrivent dans l'ordre
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Envoyer le PDF
    const pdfUrl = getPdfUrl(pdf.filename);
    await sendWhatsAppDocument(
      client.customerPhone,
      pdfUrl,
      pdf.filename,
      `Guide Semaine ${pdf.number}: ${pdf.title}`
    );

    // Mettre à jour le tracking
    await updatePdfSent(client.customerPhone, pdf.number);

    console.log(`📄 PDF #${pdf.number} envoyé à ${client.customerPhone.slice(-4)}`);
    return true;
  } catch (error) {
    console.error(`❌ Erreur envoi PDF à ${client.customerPhone.slice(-4)}:`, error.message);
    return false;
  }
}

/**
 * Exécuter l'envoi des PDFs programmés
 */
async function runPdfSchedule() {
  console.log('⏰ Démarrage envoi PDFs programmés...');

  // Vérifier les PDFs disponibles
  const availablePdfs = listAvailablePdfs();
  if (availablePdfs.length === 0) {
    console.log('📭 Aucun PDF disponible dans le dossier');
    return;
  }

  const maxPdfNumber = Math.max(...availablePdfs.map(p => p.number));
  console.log(`📚 ${availablePdfs.length} PDFs disponibles (max: #${maxPdfNumber})`);

  // Réactiver les clients "completed" si nouveaux PDFs ajoutés
  await reactivateCompletedClients(maxPdfNumber);

  // Récupérer les clients prêts à recevoir un PDF
  const clients = await getClientsReadyForPdf();
  console.log(`👥 ${clients.length} client(s) prêt(s) à recevoir un PDF`);

  let sent = 0;
  let completed = 0;

  for (const client of clients) {
    const nextPdf = getNextPdf(client.lastPdfNumber);

    if (nextPdf) {
      const success = await sendPdfToClient(client, nextPdf);
      if (success) sent++;

      // Petit délai entre chaque envoi pour éviter le rate limiting
      await new Promise(resolve => setTimeout(resolve, 2000));
    } else {
      // Plus de PDF à envoyer, marquer comme completed
      await markAsCompleted(client.customerPhone);
      completed++;
    }
  }

  console.log(`✅ Envoi terminé: ${sent} PDF(s) envoyé(s), ${completed} client(s) ont terminé`);
}

/**
 * Démarrer le scheduler (cron job à 8h tous les jours)
 */
export function startPdfScheduler() {
  // Timezone: Africa/Abidjan (UTC+0, pas de changement d'heure)
  // Cron: "0 8 * * *" = tous les jours à 8h00
  cron.schedule('0 8 * * *', async () => {
    console.log('🕗 8h00 - Lancement envoi PDFs automatique');
    await runPdfSchedule();
  }, {
    timezone: 'Africa/Abidjan',
  });

  console.log('📅 PDF Scheduler démarré (envoi à 8h00 chaque jour, timezone Abidjan)');
}

/**
 * Exécuter manuellement l'envoi des PDFs (pour tests)
 */
export async function runPdfScheduleManually() {
  console.log('🔧 Exécution manuelle du scheduler PDF...');
  await runPdfSchedule();
}

/**
 * Obtenir les stats des PDFs
 */
export function getPdfStats() {
  const pdfs = listAvailablePdfs();
  return {
    total: pdfs.length,
    pdfs: pdfs.map(p => ({ number: p.number, title: p.title })),
  };
}
