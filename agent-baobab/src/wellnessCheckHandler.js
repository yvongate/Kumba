/**
 * Wellness Check Handler
 * Genere des messages de suivi personnalises pour les clients livres
 */

import { sendMessageWithCustomPrompt } from './claudeClient.js';
import { sendWhatsAppMessage } from './whatsappClient.js';
import { getConversationHistory, saveMessage } from './database/conversationsRepository.js';
import prisma from './database/prismaClient.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Charger le prompt systeme wellness check
const wellnessPromptPath = join(__dirname, 'prompts', 'wellness-check-prompt.md');
const WELLNESS_SYSTEM_PROMPT = readFileSync(wellnessPromptPath, 'utf-8');

/**
 * Calculer la semaine de cure d'un client
 * @param {Date} deliveredAt - Date de livraison
 * @returns {number} - Numero de semaine (1, 2, 3, 4, ou 5+ pour apres 30 jours)
 */
export function calculateCureWeek(deliveredAt) {
  const now = new Date();
  const delivered = new Date(deliveredAt);
  const diffMs = now - delivered;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 7) return 1;
  if (diffDays <= 14) return 2;
  if (diffDays <= 21) return 3;
  if (diffDays <= 30) return 4;
  return 5; // Apres 30 jours
}

/**
 * Generer un message wellness check personnalise
 * @param {string} customerPhone - Numero du client
 * @param {object} clientData - Donnees du client (nom, date livraison, etc.)
 * @returns {Promise<string>} - Message personnalise
 */
export async function generateWellnessMessage(customerPhone, clientData) {
  try {
    const cureWeek = calculateCureWeek(clientData.deliveredAt);

    // Recuperer l'historique recent pour personnaliser
    const history = await getConversationHistory(customerPhone);
    const recentHistory = history?.slice(-10) || [];

    // Construire l'instruction
    let instruction = `Genere UN message de suivi wellness pour ce client. Reponds UNIQUEMENT avec le message a envoyer.

## DONNEES CLIENT:
- Prenom: ${clientData.customerName?.split(' ')[0] || 'cher(e) client(e)'}
- Semaine de cure: ${cureWeek}
- Date de livraison: ${new Date(clientData.deliveredAt).toLocaleDateString('fr-FR')}
- Quantite commandee: ${clientData.orderQuantity || 1} sachet(s)`;

    // Ajouter le contexte de la semaine
    if (cureWeek === 1) {
      instruction += `\n\n## FOCUS SEMAINE 1:
C'est sa premiere semaine! Demande comment il/elle se sent, s'il/elle a commence a prendre Mon Bao, et s'il/elle ressent deja un peu plus d'energie.`;
    } else if (cureWeek === 2) {
      instruction += `\n\n## FOCUS SEMAINE 2:
Deuxieme semaine de cure. Demande si la digestion s'est amelioree, s'il/elle se sent plus leger(e).`;
    } else if (cureWeek === 3) {
      instruction += `\n\n## FOCUS SEMAINE 3:
Troisieme semaine. Demande comment va le sommeil, s'il/elle se sent moins stresse(e).`;
    } else if (cureWeek === 4) {
      instruction += `\n\n## FOCUS SEMAINE 4:
Quatrieme semaine, fin de cure approche! Demande s'il/elle a remarque des changements sur sa peau ou ses cheveux.`;
    } else {
      instruction += `\n\n## FOCUS APRES 30 JOURS:
La cure de base est terminee. Fais un bilan, demande comment il/elle se sent globalement et si il/elle souhaite continuer avec une nouvelle commande.`;
    }

    // Ajouter l'historique recent pour contexte
    if (recentHistory.length > 0) {
      // Formater les derniers echanges
      const historyText = recentHistory
        .slice(-6) // 6 derniers messages
        .map(m => `${m.role === 'user' ? 'CLIENT' : 'KUMBA'}: ${m.content.slice(0, 150)}`)
        .join('\n');

      instruction += `\n\n## HISTORIQUE RECENT DE CONVERSATION:
${historyText}

IMPORTANT: Tiens compte de cet historique pour personnaliser ton message. Si le client a mentionne un probleme, demande des nouvelles. Si il etait content, encourage-le.`;
    }

    // Generer avec Claude
    const result = await sendMessageWithCustomPrompt(instruction, WELLNESS_SYSTEM_PROMPT, []);

    return result.response.trim();
  } catch (error) {
    console.error('Erreur generation wellness message:', error);

    // Message par defaut selon la semaine
    const week = calculateCureWeek(clientData.deliveredAt);
    const firstName = clientData.customerName?.split(' ')[0] || '';

    const defaultMessages = {
      1: `Coucou${firstName ? ' ' + firstName : ''} ! C'est Kumba de Mon Bao. Ca fait une semaine que tu as recu ta commande, comment tu te sens ? Tu as commence a prendre le baobab ?`,
      2: `Salut${firstName ? ' ' + firstName : ''} ! Comment ca va cette semaine ? Tu ressens des changements au niveau de ta digestion ?`,
      3: `Hello${firstName ? ' ' + firstName : ''} ! On est a la 3eme semaine de ta cure. Comment va ton sommeil ? Tu te sens moins fatigue(e) ?`,
      4: `Coucou${firstName ? ' ' + firstName : ''} ! Bientot la fin de ta premiere cure. As-tu remarque des changements sur ta peau ou tes cheveux ?`,
      5: `Salut${firstName ? ' ' + firstName : ''} ! Ca fait plus d'un mois maintenant. Comment te sens-tu globalement ? Tu voudrais continuer l'aventure Mon Bao ?`
    };

    return defaultMessages[week] || defaultMessages[1];
  }
}

/**
 * Envoyer un wellness check a un client
 * @param {string} customerPhone - Numero du client
 * @param {object} clientData - Donnees du client
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function sendWellnessCheck(customerPhone, clientData) {
  try {
    // Generer le message personnalise
    const wellnessMessage = await generateWellnessMessage(customerPhone, clientData);

    // Envoyer via WhatsApp
    await sendWhatsAppMessage(customerPhone, wellnessMessage);

    // Sauvegarder dans l'historique
    await saveMessage(customerPhone, 'assistant', wellnessMessage);

    // Mettre a jour la date du dernier wellness check
    await prisma.conversion.updateMany({
      where: {
        OR: [
          { customerPhone: customerPhone },
          { customerPhoneRaw: customerPhone }
        ],
        deliveryStatus: 'delivered'
      },
      data: {
        lastWellnessCheckAt: new Date()
      }
    });

    console.log(`Wellness check envoye a ${customerPhone.slice(-4)} (semaine ${calculateCureWeek(clientData.deliveredAt)})`);

    return {
      success: true,
      message: wellnessMessage,
      week: calculateCureWeek(clientData.deliveredAt)
    };
  } catch (error) {
    console.error(`Erreur wellness check ${customerPhone}:`, error);
    throw error;
  }
}

/**
 * Obtenir les clients eligibles pour un wellness check
 * Criteres:
 * - Client livre
 * - A recu un PDF AUJOURD'HUI (entre 6h et maintenant)
 * - Pas encore de wellness check aujourd'hui
 * @returns {Promise<Array>}
 */
export async function getClientsForWellnessCheck() {
  try {
    // Clients qui ont recu un PDF aujourd'hui (depuis 6h du matin)
    const todayStart = new Date();
    todayStart.setHours(6, 0, 0, 0);

    const now = new Date();

    // Recuperer les clients avec leur tracking PDF
    const pdfTrackings = await prisma.pdfTracking.findMany({
      where: {
        status: 'active',
        lastSentAt: {
          gte: todayStart,  // PDF envoyé aujourd'hui
          lte: now
        }
      },
      select: {
        customerPhone: true,
        customerName: true,
        lastSentAt: true,
        lastPdfNumber: true
      }
    });

    // Pour chaque tracking, verifier si le client a deja eu un wellness check aujourd'hui
    const eligibleClients = [];

    for (const tracking of pdfTrackings) {
      // Recuperer la conversion pour avoir les infos completes
      const conversion = await prisma.conversion.findFirst({
        where: {
          OR: [
            { customerPhone: tracking.customerPhone },
            { customerPhoneRaw: tracking.customerPhone }
          ],
          deliveryStatus: 'delivered'
        },
        select: {
          id: true,
          customerPhone: true,
          customerPhoneRaw: true,
          customerName: true,
          deliveredAt: true,
          orderQuantity: true,
          lastWellnessCheckAt: true
        }
      });

      if (!conversion) continue;

      // Verifier si pas de wellness check depuis le PDF d'aujourd'hui
      const lastWellness = conversion.lastWellnessCheckAt;
      const lastPdf = tracking.lastSentAt;

      if (!lastWellness || lastWellness < lastPdf) {
        eligibleClients.push({
          ...conversion,
          phone: conversion.customerPhoneRaw || conversion.customerPhone,
          lastPdfNumber: tracking.lastPdfNumber,
          lastPdfSentAt: tracking.lastSentAt
        });
      }
    }

    return eligibleClients;
  } catch (error) {
    console.error('Erreur recuperation clients wellness:', error);
    return [];
  }
}

/**
 * Obtenir TOUS les clients livres pour affichage dashboard
 * (meme ceux qui ne sont pas eligibles aujourd'hui)
 * @returns {Promise<Array>}
 */
export async function getAllDeliveredClientsForDashboard() {
  try {
    const clients = await prisma.conversion.findMany({
      where: {
        deliveryStatus: 'delivered',
        deliveredAt: { not: null }
      },
      select: {
        id: true,
        customerPhone: true,
        customerPhoneRaw: true,
        customerName: true,
        deliveredAt: true,
        orderQuantity: true,
        lastWellnessCheckAt: true
      },
      orderBy: {
        deliveredAt: 'desc'
      }
    });

    return clients.map(c => ({
      ...c,
      phone: c.customerPhoneRaw || c.customerPhone,
      week: calculateCureWeek(c.deliveredAt)
    }));
  } catch (error) {
    console.error('Erreur recuperation clients dashboard:', error);
    return [];
  }
}

export default {
  generateWellnessMessage,
  sendWellnessCheck,
  getClientsForWellnessCheck,
  calculateCureWeek
};
