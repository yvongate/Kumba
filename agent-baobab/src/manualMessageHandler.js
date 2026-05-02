import { sendWhatsAppMessage } from './whatsappClient.js';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Envoyer un message manuel (intervention du superviseur)
 * @param {string} customerPhone - Numéro du client
 * @param {string} messageText - Contenu du message
 */
export async function sendManualMessage(customerPhone, messageText) {
  try {
    console.log(`📤 Envoi message manuel vers ${customerPhone.slice(0, 4)}***`);

    // 1. Envoyer le message via WhatsApp
    await sendWhatsAppMessage(customerPhone, messageText);

    // 2. Sauvegarder dans la base de données avec isManual=true
    await prisma.conversation.create({
      data: {
        customerPhone,
        role: 'assistant', // Le message vient de Kumba (côté client)
        content: messageText,
        isManual: true, // Marqueur pour indiquer intervention manuelle
      },
    });

    console.log(`✅ Message manuel envoyé et enregistré`);
  } catch (error) {
    console.error('❌ Erreur envoi message manuel:', error);
    throw error;
  }
}
