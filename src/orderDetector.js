import { sendMessageToClaude } from './claudeClient.js';

/**
 * Analyser la conversation pour détecter si une commande est complète
 * @param {Array} conversationHistory - Historique de la conversation
 * @returns {Promise<{isComplete: boolean, orderData: object|null}>}
 */
export async function detectOrder(conversationHistory) {
  // Préparer le prompt d'analyse pour Claude
  const analysisPrompt = `Analyse cette conversation et détermine si le client a passé une commande COMPLÈTE.

Une commande est complète si TOUTES ces informations sont présentes :
1. Nom complet du client
2. Adresse de livraison (commune, quartier, repères)
3. Numéro de téléphone
4. Quantité de sachets

IMPORTANT :
- Si le client dit "je vais réfléchir", "je reviens", "plus tard" → commande NON complète
- Si une info manque → commande NON complète
- Si le client pose juste des questions → commande NON complète

Réponds UNIQUEMENT avec un JSON dans ce format exact :
{
  "isComplete": true/false,
  "fullName": "nom complet ou null",
  "address": "adresse complète ou null",
  "phone": "numéro ou null",
  "quantity": nombre ou null
}

Historique de la conversation :
${formatConversationForAnalysis(conversationHistory)}`;

  try {
    const response = await sendMessageToClaude(analysisPrompt, []);

    // Extraire le JSON de la réponse
    const jsonMatch = response.response.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      console.log('⚠️  Pas de JSON trouvé dans la réponse d\'analyse');
      return { isComplete: false, orderData: null };
    }

    const orderData = JSON.parse(jsonMatch[0]);

    return {
      isComplete: orderData.isComplete === true,
      orderData: orderData.isComplete ? {
        fullName: orderData.fullName,
        address: orderData.address,
        phone: orderData.phone,
        quantity: orderData.quantity,
      } : null,
    };
  } catch (error) {
    console.error('❌ Erreur détection commande:', error.message);
    return { isComplete: false, orderData: null };
  }
}

/**
 * Formater l'historique de conversation pour l'analyse
 * @param {Array} conversationHistory
 * @returns {string}
 */
function formatConversationForAnalysis(conversationHistory) {
  return conversationHistory
    .map((msg, index) => {
      const role = msg.role === 'user' ? 'CLIENT' : 'KUMBA';
      return `[${index + 1}] ${role}: ${msg.content}`;
    })
    .join('\n\n');
}

/**
 * Vérifier si on doit déclencher une analyse (pour optimiser les appels Claude)
 * @param {object} lastMessage - Dernier message de Kumba
 * @returns {boolean}
 */
export function shouldCheckForOrder(lastMessage) {
  if (!lastMessage || lastMessage.role !== 'assistant') {
    return false;
  }

  const content = lastMessage.content.toLowerCase();

  // Déclencher si Kumba confirme une commande
  const confirmationKeywords = [
    'votre commande est enregistrée',
    'commande enregistrée',
    'yvon vous appellera',
    'parfait ! votre commande',
    'merci de votre commande',
  ];

  return confirmationKeywords.some(keyword => content.includes(keyword));
}
