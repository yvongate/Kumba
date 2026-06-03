import prisma from './prismaClient.js';

/**
 * Créer ou mettre à jour le tracking PDF pour un client après son premier achat
 * @param {string} customerPhone - Numéro du client
 * @param {string} customerName - Nom du client (optionnel)
 * @param {Date} firstPurchaseAt - Date du premier achat
 * @returns {Promise<object>}
 */
export async function initPdfTracking(customerPhone, customerName, firstPurchaseAt) {
  try {
    const tracking = await prisma.pdfTracking.upsert({
      where: { customerPhone },
      update: {
        // Ne pas écraser si déjà existant (client récurrent)
      },
      create: {
        customerPhone,
        customerName,
        firstPurchaseAt,
        lastPdfNumber: 0,
        status: 'active',
      },
    });
    console.log(`📋 PDF tracking initialisé pour ${customerPhone.slice(-4)}`);
    return tracking;
  } catch (error) {
    console.error('❌ Erreur init PDF tracking:', error.message);
    throw error;
  }
}

/**
 * Récupérer tous les clients actifs qui doivent recevoir un PDF
 * (1 semaine depuis le dernier envoi ou depuis le premier achat)
 * @returns {Promise<Array>}
 */
export async function getClientsReadyForPdf() {
  try {
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const clients = await prisma.pdfTracking.findMany({
      where: {
        status: 'active',
        OR: [
          // Jamais reçu de PDF et première commande il y a + d'1 semaine
          {
            lastPdfNumber: 0,
            firstPurchaseAt: { lte: oneWeekAgo },
          },
          // A déjà reçu des PDFs et dernier envoi il y a + d'1 semaine
          {
            lastPdfNumber: { gt: 0 },
            lastSentAt: { lte: oneWeekAgo },
          },
        ],
      },
    });

    return clients;
  } catch (error) {
    console.error('❌ Erreur récupération clients pour PDF:', error.message);
    return [];
  }
}

/**
 * Mettre à jour le tracking après envoi d'un PDF
 * @param {string} customerPhone - Numéro du client
 * @param {number} pdfNumber - Numéro du PDF envoyé
 * @returns {Promise<object>}
 */
export async function updatePdfSent(customerPhone, pdfNumber) {
  try {
    const tracking = await prisma.pdfTracking.update({
      where: { customerPhone },
      data: {
        lastPdfNumber: pdfNumber,
        lastSentAt: new Date(),
      },
    });
    console.log(`✅ PDF #${pdfNumber} envoyé à ${customerPhone.slice(-4)}`);
    return tracking;
  } catch (error) {
    console.error('❌ Erreur mise à jour PDF tracking:', error.message);
    throw error;
  }
}

/**
 * Marquer un client comme "completed" (tous les PDFs reçus)
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<object>}
 */
export async function markAsCompleted(customerPhone) {
  try {
    const tracking = await prisma.pdfTracking.update({
      where: { customerPhone },
      data: { status: 'completed' },
    });
    console.log(`🎉 Client ${customerPhone.slice(-4)} a reçu tous les PDFs`);
    return tracking;
  } catch (error) {
    console.error('❌ Erreur marquage completed:', error.message);
    throw error;
  }
}

/**
 * Réactiver un client pour recevoir les nouveaux PDFs
 * (Appelé quand de nouveaux PDFs sont ajoutés)
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<object>}
 */
export async function reactivateClient(customerPhone) {
  try {
    const tracking = await prisma.pdfTracking.update({
      where: { customerPhone },
      data: { status: 'active' },
    });
    console.log(`▶️ Client ${customerPhone.slice(-4)} réactivé pour nouveaux PDFs`);
    return tracking;
  } catch (error) {
    console.error('❌ Erreur réactivation client:', error.message);
    throw error;
  }
}

/**
 * Réactiver tous les clients "completed" pour recevoir les nouveaux PDFs
 * @param {number} newMaxPdfNumber - Nouveau nombre max de PDFs disponibles
 * @returns {Promise<number>} - Nombre de clients réactivés
 */
export async function reactivateCompletedClients(newMaxPdfNumber) {
  try {
    const result = await prisma.pdfTracking.updateMany({
      where: {
        status: 'completed',
        lastPdfNumber: { lt: newMaxPdfNumber },
      },
      data: { status: 'active' },
    });
    console.log(`▶️ ${result.count} clients réactivés pour nouveaux PDFs`);
    return result.count;
  } catch (error) {
    console.error('❌ Erreur réactivation clients:', error.message);
    return 0;
  }
}

/**
 * Obtenir le tracking d'un client
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<object|null>}
 */
export async function getPdfTracking(customerPhone) {
  try {
    return await prisma.pdfTracking.findUnique({
      where: { customerPhone },
    });
  } catch (error) {
    console.error('❌ Erreur récupération PDF tracking:', error.message);
    return null;
  }
}
