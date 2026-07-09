import { sendWhatsAppMessage } from './whatsappClient.js';
import prisma from './database/prismaClient.js';
import { isWindowOpen } from './database/conversationsRepository.js';

/**
 * Envoyer un message manuel (intervention du superviseur)
 * @param {string} customerPhone - Numéro du client
 * @param {string} messageText - Contenu du message
 */
export async function sendManualMessage(customerPhone, messageText) {
  try {
    console.log(`📤 Envoi message manuel vers ${customerPhone.slice(0, 4)}***`);

    // 0. Vérifier la fenêtre 24h AVANT d'envoyer : hors fenêtre, WhatsApp rejette
    //    tout message libre → on prévient clairement au lieu de laisser croire
    //    que c'est parti. Pour joindre un client dormant, il faut une relance
    //    modèle (template approuvé) via le module Clients Livrés.
    if (!(await isWindowOpen(customerPhone))) {
      const err = new Error(
        "Fenêtre 24h fermée : le client n'a pas écrit depuis plus de 24h. " +
        'Utilisez une relance modèle (Clients Livrés) pour le joindre.'
      );
      err.code = 'WINDOW_CLOSED';
      throw err;
    }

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
