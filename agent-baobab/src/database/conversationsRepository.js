import prisma from './prismaClient.js';

/**
 * Sauvegarder un message de conversation
 * @param {string} customerPhone - Numero du client
 * @param {string} role - "user" ou "assistant"
 * @param {string} content - Contenu du message
 * @returns {Promise<object>}
 */
export async function saveMessage(customerPhone, role, content) {
  try {
    console.log(`💾 Tentative sauvegarde message: ${role} pour ${customerPhone.slice(-4)}`);
    const message = await prisma.conversation.create({
      data: {
        customerPhone,
        role,
        content,
      },
    });
    console.log(`✅ Message sauvegardé en DB (ID: ${message.id})`);
    return message;
  } catch (error) {
    console.error('❌ Erreur sauvegarde message en DB:', error.message);
    console.error('Stack:', error.stack);
    throw error;
  }
}

/**
 * Recuperer l'historique d'une conversation
 * @param {string} customerPhone - Numero du client
 * @returns {Promise<Array>}
 */
export async function getConversationHistory(customerPhone) {
  const messages = await prisma.conversation.findMany({
    where: {
      customerPhone,
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  // Transformer en format Claude
  return messages.map(msg => ({
    role: msg.role,
    content: msg.content,
  }));
}

/**
 * Supprimer l'historique d'une conversation
 * @param {string} customerPhone - Numero du client
 * @returns {Promise<void>}
 */
export async function clearConversationHistory(customerPhone) {
  await prisma.conversation.deleteMany({
    where: {
      customerPhone,
    },
  });
}

/**
 * La fenêtre de service WhatsApp (24h, envoi libre gratuit) est-elle ouverte ?
 * Vraie si le CLIENT a écrit dans les dernières 24h.
 * @param {string} customerPhone - Numero du client
 * @returns {Promise<boolean>}
 */
export async function isWindowOpen(customerPhone) {
  const lastUser = await prisma.conversation.findFirst({
    where: { customerPhone, role: 'user' },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  if (!lastUser) return false;
  return Date.now() - lastUser.createdAt.getTime() < 24 * 60 * 60 * 1000;
}

/**
 * Verifier si l'IA est activee pour une conversation
 * @param {string} customerPhone - Numero du client
 * @returns {Promise<boolean>} - true si IA activee (defaut), false sinon
 */
export async function isAiEnabled(customerPhone) {
  try {
    const settings = await prisma.conversationSettings.findUnique({
      where: { customerPhone },
    });
    // Si pas de settings, IA activee par defaut
    return settings?.aiEnabled ?? true;
  } catch (error) {
    console.error('⚠️ Erreur verification AI status:', error.message);
    // En cas d'erreur, activer l'IA par defaut
    return true;
  }
}
