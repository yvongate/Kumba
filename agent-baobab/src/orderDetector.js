import { sendMessageToClaude } from './claudeClient.js';

/**
 * Analyser la conversation pour détecter si une commande est complète
 * @param {Array} conversationHistory - Historique de la conversation
 * @returns {Promise<{isComplete: boolean, orderData: object|null}>}
 */
export async function detectOrder(conversationHistory) {
  // Préparer le prompt d'analyse pour Claude
  const analysisPrompt = `Analyse cette conversation et détermine si le client a passé une commande COMPLÈTE.

Une commande est complète si CES 3 informations sont présentes :
1. Nom complet du client
2. Adresse de livraison (commune, quartier, repères)
3. Numéro de téléphone

Le produit est vendu en "Pack 4 Sachets" (1 pack = 4 sachets). Le client peut commander plusieurs packs.
- "quantity" = NOMBRE DE PACKS commandés (PAS le nombre de sachets)
- Si le client a parlé en sachets, convertis : 4 sachets = 1 pack, 8 sachets = 2 packs, etc.
- ⚠️ Si le nombre est AMBIGU (on ne sait pas s'il parle de packs ou de sachets) et que ce n'a PAS été clarifié/confirmé dans la conversation, mets quantity = 1 (ne jamais surestimer)
- Si le client ne précise pas du tout, mets quantity = 1

IMPORTANT :
- Si le client dit "je vais réfléchir", "je reviens", "plus tard" → commande NON complète
- Si une des 3 infos (nom, adresse, téléphone) manque → commande NON complète
- Si le client pose juste des questions → commande NON complète
- ⚠️ RÈGLE DE CONFIRMATION : même si les 3 infos sont présentes, la commande n'est complète QUE SI le client a EXPLICITEMENT CONFIRMÉ après le récapitulatif de Kumba (il a répondu "oui", "c'est bon", "je confirme", "d'accord" APRÈS que Kumba ait récapitulé la commande). Si les infos sont là mais que le client n'a PAS encore validé le récap → isComplete = FALSE. Ne jamais valider une commande juste parce que le client vient de donner son numéro.

Réponds UNIQUEMENT avec un JSON dans ce format exact :
{
  "isComplete": true/false,
  "fullName": "nom complet ou null",
  "address": "adresse complète ou null",
  "phone": "numéro ou null",
  "quantity": nombre de packs (1 par défaut)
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

    // Une info est valide si c'est une chaîne non vide (le modèle peut renvoyer null/"null")
    const isFilled = (v) => typeof v === 'string' && v.trim().length > 0 && v.trim().toLowerCase() !== 'null';
    const complete = orderData.isComplete === true
      && isFilled(orderData.fullName)
      && isFilled(orderData.address)
      && isFilled(orderData.phone);

    // Quantité : toujours un entier >= 1 (le modèle peut renvoyer une chaîne ou un décimal)
    const quantity = Math.max(1, Math.trunc(Number(orderData.quantity)) || 1);

    return {
      isComplete: complete,
      orderData: complete ? {
        fullName: orderData.fullName.trim(),
        address: orderData.address.trim(),
        phone: orderData.phone.trim(),
        quantity,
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
 * Vérifier si on doit déclencher une analyse intelligente
 * @param {Array} conversationHistory - Historique complet de la conversation
 * @returns {boolean}
 */
export function shouldCheckForOrder(conversationHistory) {
  // Au moins 6 messages (3 échanges pour collecter nom, adresse, tél)
  if (conversationHistory.length < 6) {
    return false;
  }

  // Optimisation coût/latence : l'analyse de commande (appel Claude) ne se
  // déclenche QUE si le dernier message du client contient un indice de
  // finalisation — un numéro de téléphone (≥ 8 chiffres, info indispensable
  // à une commande) OU un mot de confirmation. Évite d'analyser le bavardage.
  const lastUser = [...conversationHistory].reverse().find((m) => m.role === 'user');
  if (!lastUser || !lastUser.content) return false;

  const text = lastUser.content.toLowerCase();
  const hasPhone = (text.match(/\d/g) || []).length >= 8;
  const hasConfirm = /\b(oui|ok|d'accord|daccord|je prends|c'est bon|c'est ça|c'est ca|parfait|je confirme|valide)\b/.test(text);

  return hasPhone || hasConfirm;
}
