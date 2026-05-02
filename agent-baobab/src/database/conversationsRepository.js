import prisma from './prismaClient.js';

/**
 * Sauvegarder un message de conversation
 * @param {string} customerPhone - Numero du client
 * @param {string} role - "user" ou "assistant"
 * @param {string} content - Contenu du message
 * @returns {Promise<object>}
 */
export async function saveMessage(customerPhone, role, content) {
  const message = await prisma.conversation.create({
    data: {
      customerPhone,
      role,
      content,
    },
  });
  return message;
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
