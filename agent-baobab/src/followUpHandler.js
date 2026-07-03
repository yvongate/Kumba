import { sendMessageWithCustomPrompt } from './claudeClient.js';
import { sendWhatsAppMessage } from './whatsappClient.js';
import { getConversationHistory, saveMessage } from './database/conversationsRepository.js';
import prisma from './database/prismaClient.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Charger le prompt systeme de relance
const followUpPromptPath = join(__dirname, 'prompts', 'follow-up-prompt.md');
const FOLLOW_UP_SYSTEM_PROMPT = readFileSync(followUpPromptPath, 'utf-8');

/**
 * Generer un message de relance personnalise pour un client
 * @param {string} customerPhone - Numero du client
 * @returns {Promise<string>} - Message de relance
 */
export async function generateFollowUpMessage(customerPhone) {
  try {
    // Recuperer l'historique de conversation
    const history = await getConversationHistory(customerPhone);

    // Recuperer la derniere commande (Purchase) pour les donnees structurees
    const lastPurchase = await prisma.conversion.findFirst({
      where: {
        customerPhoneRaw: customerPhone,
        eventName: 'Purchase',
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Construire l'instruction avec les donnees structurees + historique
    let instruction = 'Genere UN message de relance pour ce client. Reponds UNIQUEMENT avec le message a envoyer, rien d\'autre.';

    // Ajouter les donnees structurees si disponibles
    if (lastPurchase) {
      instruction += `\n\n## DONNEES DU DERNIER ACHAT:`;
      if (lastPurchase.customerName) instruction += `\n- Nom: ${lastPurchase.customerName}`;
      if (lastPurchase.deliveryAddress) instruction += `\n- Adresse: ${lastPurchase.deliveryAddress}`;
      instruction += `\n- Quantite commandee: ${lastPurchase.orderQuantity} sachet(s)`;
      instruction += `\n- Date achat: ${new Date(lastPurchase.createdAt).toLocaleDateString('fr-FR')}`;
    }

    // Ajouter l'historique conversationnel pour le contexte emotionnel
    if (history && history.length > 0) {
      const recentHistory = history.slice(-15);
      const historyText = recentHistory
        .map(m => `${m.role === 'user' ? 'Client' : 'Kumba'}: ${m.content}`)
        .join('\n');

      instruction += `\n\n## HISTORIQUE DE CONVERSATION (pour le contexte):\n${historyText}`;
    } else {
      instruction += '\n\nPas d\'historique disponible, fais un message generique mais chaleureux.';
    }

    // Generer le message avec le prompt systeme de relance
    const result = await sendMessageWithCustomPrompt(instruction, FOLLOW_UP_SYSTEM_PROMPT, []);

    return result.response.trim();
  } catch (error) {
    console.error('Erreur generation message relance:', error);
    // Message par defaut en cas d'erreur
    return "Salut ! C'est Kumba 😊 Ca fait un moment ! Comment vous allez ? Le baobab vous a fait du bien ?";
  }
}

/**
 * Envoyer une relance a un client
 * @param {string} customerPhone - Numero du client
 * @param {number} conversionId - ID de la conversion (Purchase)
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function sendFollowUp(customerPhone, conversionId) {
  try {
    // Pre-verifier que la conversion existe AVANT d'envoyer : un id inexistant
    // faisait echouer l'ecriture DB apres l'envoi -> 500 + double envoi au retry
    const id = Number(conversionId);
    const conversion = await prisma.conversion.findUnique({ where: { id } });
    if (!conversion) {
      throw new Error(`Conversion ${conversionId} introuvable`);
    }

    // Generer le message personnalise
    const followUpMessage = await generateFollowUpMessage(customerPhone);

    // Envoyer via WhatsApp
    await sendWhatsAppMessage(customerPhone, followUpMessage);

    // Sauvegarder dans l'historique de conversation
    await saveMessage(customerPhone, 'assistant', followUpMessage);

    // Mettre a jour la date de relance dans la conversion
    await prisma.conversion.update({
      where: { id },
      data: { followUpSentAt: new Date() },
    });

    console.log(`Relance envoyee a ${customerPhone}`);

    return {
      success: true,
      message: followUpMessage,
    };
  } catch (error) {
    console.error(`Erreur relance ${customerPhone}:`, error);
    throw error;
  }
}

/**
 * Envoyer des relances a plusieurs clients
 * @param {Array<{phone: string, conversionId: number}>} clients - Liste des clients
 * @param {number} delayMs - Delai entre chaque envoi (eviter rate limiting)
 * @returns {Promise<{success: number, failed: number, results: Array}>}
 */
export async function sendBulkFollowUp(clients, delayMs = 2000) {
  const results = [];
  let success = 0;
  let failed = 0;

  for (let i = 0; i < clients.length; i++) {
    const client = clients[i];
    try {
      const result = await sendFollowUp(client.phone, client.conversionId);
      results.push({ phone: client.phone, ...result });
      success++;
    } catch (error) {
      results.push({
        phone: client.phone,
        success: false,
        error: error.message
      });
      failed++;
    }

    // Attendre entre chaque envoi pour eviter rate limiting WhatsApp
    if (i < clients.length - 1) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  return { success, failed, results };
}
