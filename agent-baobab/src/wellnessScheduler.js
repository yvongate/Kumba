/**
 * Wellness Scheduler
 * Envoie automatiquement des messages de suivi bien-etre aux clients livres
 * S'execute le MEME JOUR que l'envoi du PDF, 2h apres
 *
 * Flux:
 * - 8h: Client reçoit message + PDF (pdfScheduler)
 * - 10h: Client reçoit message de suivi wellness (ce scheduler)
 */

import cron from 'node-cron';
import prisma from './database/prismaClient.js';
import {
  sendWellnessCheck,
  calculateCureWeek
} from './wellnessCheckHandler.js';

/**
 * Executer l'envoi des wellness checks
 */
async function runWellnessChecks() {
  console.log('💚 Demarrage envoi wellness checks...');

  try {
    // Recuperer les clients eligibles
    const clients = await getClientsForWellnessCheck();
    console.log(`👥 ${clients.length} client(s) eligible(s) pour wellness check`);

    if (clients.length === 0) {
      console.log('📭 Aucun client a contacter aujourd\'hui');
      return { sent: 0, failed: 0, results: [] };
    }

    let sent = 0;
    let failed = 0;
    const results = [];

    for (const client of clients) {
      try {
        const result = await sendWellnessCheck(client.phone, {
          customerName: client.customerName,
          deliveredAt: client.deliveredAt,
          orderQuantity: client.orderQuantity
        });

        results.push({
          phone: client.phone.slice(-4),
          week: result.week,
          success: true
        });
        sent++;

        console.log(`✅ Wellness check envoye: ...${client.phone.slice(-4)} (semaine ${result.week})`);

      } catch (error) {
        results.push({
          phone: client.phone.slice(-4),
          success: false,
          error: error.message
        });
        failed++;

        console.error(`❌ Echec wellness check ...${client.phone.slice(-4)}:`, error.message);
      }

      // Delai entre chaque envoi pour eviter le rate limiting WhatsApp
      if (clients.indexOf(client) < clients.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 3000));
      }
    }

    console.log(`💚 Wellness checks termines: ${sent} envoyes, ${failed} echecs`);

    return { sent, failed, results };

  } catch (error) {
    console.error('❌ Erreur globale wellness scheduler:', error);
    return { sent: 0, failed: 0, error: error.message };
  }
}

/**
 * Demarrer le scheduler wellness (cron job a 10h tous les jours)
 * Envoie les messages de suivi aux clients qui ont recu un PDF CE MATIN a 8h
 */
export function startWellnessScheduler() {
  // Timezone: Africa/Abidjan (UTC+0)
  // Cron: "0 10 * * *" = tous les jours a 10h00 (2h apres les PDFs)
  cron.schedule('0 10 * * *', async () => {
    console.log('🕙 10h00 - Lancement wellness checks (2h apres PDF)');
    await runWellnessChecks();
  }, {
    timezone: 'Africa/Abidjan',
  });

  console.log('💚 Wellness Scheduler demarre (10h00, 2h apres PDF, timezone Abidjan)');
}

/**
 * Executer manuellement les wellness checks (pour tests)
 */
export async function runWellnessChecksManually() {
  console.log('🔧 Execution manuelle du wellness scheduler...');
  return await runWellnessChecks();
}

/**
 * Obtenir les stats des wellness checks a faire
 */
export async function getWellnessStats() {
  const { getAllDeliveredClientsForDashboard } = await import('./wellnessCheckHandler.js');

  // Clients eligibles aujourd'hui (3-4 jours apres PDF)
  const eligibleClients = await getClientsForWellnessCheck();

  // Tous les clients livres pour stats globales
  const allClients = await getAllDeliveredClientsForDashboard();

  // Grouper par semaine de cure
  const byWeek = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  allClients.forEach(client => {
    byWeek[client.week] = (byWeek[client.week] || 0) + 1;
  });

  return {
    totalPending: eligibleClients.length,
    totalDelivered: allClients.length,
    byWeek,
    // Clients eligibles aujourd'hui
    clients: eligibleClients.map(c => ({
      phone: c.phone,
      name: c.customerName,
      week: calculateCureWeek(c.deliveredAt),
      lastCheck: c.lastWellnessCheckAt,
      lastPdfNumber: c.lastPdfNumber
    })),
    // Tous les clients livres
    allClients: allClients.map(c => ({
      phone: c.phone,
      name: c.customerName,
      week: c.week,
      lastCheck: c.lastWellnessCheckAt
    }))
  };
}

export default {
  startWellnessScheduler,
  runWellnessChecksManually,
  getWellnessStats
};
