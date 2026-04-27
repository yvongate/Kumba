import { sendMessageToClaude } from './claudeClient.js';
import { sendWhatsAppMessage, markAsRead } from './whatsappClient.js';
import { detectOrder, shouldCheckForOrder } from './orderDetector.js';
import { forwardOrderToYvon } from './orderForwarder.js';
import { trackInitiateCheckout } from './metaCapiClient.js';
import { registerPendingOrder } from './purchaseTracker.js';
import { saveInitiateCheckout, markAsSentToCapi } from './database/conversionsRepository.js';

// Stocker les conversations en mémoire (à remplacer par une DB plus tard)
const conversations = new Map();

/**
 * Vérification webhook Meta (GET)
 * @param {object} query - Query params de la requête
 * @returns {string|number} - Challenge token ou 403
 */
export function verifyWebhook(query) {
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];

  // Token de vérification (tu peux le changer dans .env si tu veux)
  const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN || 'baobab_webhook_secret_2025';

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Webhook vérifié avec succès');
    return challenge;
  } else {
    console.error('❌ Vérification webhook échouée');
    return 403;
  }
}

/**
 * Traiter un message WhatsApp entrant (POST)
 * @param {object} body - Payload du webhook Meta
 */
export async function handleIncomingMessage(body) {
  try {
    // Extraire les données du message
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;

    // Vérifier qu'il y a bien un message
    if (!value?.messages) {
      console.log('⏭️  Pas de message dans ce webhook (peut-être un statut)');
      return;
    }

    const message = value.messages[0];
    const from = message.from; // Numéro du client
    const messageId = message.id;
    const messageText = message.text?.body;
    const messageType = message.type;

    // On ne traite que les messages texte
    if (messageType !== 'text') {
      console.log(`⏭️  Message non-texte ignoré (type: ${messageType})`);
      return;
    }

    console.log(`📩 Message reçu de ${from}: "${messageText}"`);

    // Marquer comme lu
    await markAsRead(messageId);

    // Récupérer l'historique de conversation
    let conversationHistory = conversations.get(from) || [];

    // Ajouter le message client à l'historique
    conversationHistory.push({
      role: 'user',
      content: messageText,
    });

    // Envoyer à Claude pour obtenir la réponse de Kumba
    console.log('🤖 Envoi à Claude...');
    const claudeResponse = await sendMessageToClaude(messageText, conversationHistory);

    // Ajouter la réponse de Kumba à l'historique
    conversationHistory.push({
      role: 'assistant',
      content: claudeResponse.response,
    });

    // Sauvegarder l'historique mis à jour
    conversations.set(from, conversationHistory);

    // Envoyer la réponse sur WhatsApp
    await sendWhatsAppMessage(from, claudeResponse.response);

    console.log(`✅ Réponse envoyée à ${from}`);
    console.log(`📊 Tokens utilisés: ${claudeResponse.usage.inputTokens} in / ${claudeResponse.usage.outputTokens} out`);

    // Vérifier si on doit analyser pour une commande complète (analyse intelligente)
    if (shouldCheckForOrder(conversationHistory)) {
      console.log('🔍 Analyse de la conversation pour détecter une commande...');

      const { isComplete, orderData } = await detectOrder(conversationHistory);

      if (isComplete && orderData) {
        console.log('📦 COMMANDE DÉTECTÉE !');

        // Transférer sur Telegram (modifications autorisées)
        await forwardOrderToYvon(orderData, from);

        // TODO: Extraire ctwa_clid du webhook WhatsApp si disponible (Click-to-WhatsApp Ads)
        const ctwaClid = null;

        // 1. TOUJOURS sauvegarder en base de données (pour export CSV Offline Conversions)
        let savedConversion = null;
        try {
          savedConversion = await saveInitiateCheckout(orderData, from, ctwaClid);
          console.log(`💾 Conversion sauvegardee en DB (ID: ${savedConversion.id})`);
        } catch (dbError) {
          console.error('⚠️ Erreur sauvegarde DB (non-bloquant):', dbError.message);
        }

        // 2. ESSAYER envoi Meta CAPI temps reel (peut echouer si business non valide)
        try {
          await trackInitiateCheckout(orderData, from, ctwaClid);
          console.log('✅ Meta CAPI temps reel: succes');

          // Marquer comme envoye a CAPI si sauvegarde DB a reussi
          if (savedConversion) {
            await markAsSentToCapi(savedConversion.id);
          }
        } catch (capiError) {
          console.log('⏭️ Meta CAPI temps reel: indisponible (sera dans CSV)');
          // Non-bloquant - la conversion est deja en DB pour export CSV
        }

        // 3. Enregistrer pour suivi Purchase apres livraison
        registerPendingOrder(from, orderData, ctwaClid);

        console.log('🎉 Commande traitée avec succès');
      } else {
        console.log('⏭️  Pas de commande complète détectée');
      }
    }

  } catch (error) {
    console.error('❌ Erreur traitement message:', error.message);

    // En cas d'erreur, envoyer un message générique au client
    try {
      await sendWhatsAppMessage(
        message.from,
        "Désolé, je rencontre un problème technique. Je reviens vers toi dans quelques instants."
      );
    } catch (sendError) {
      console.error('❌ Impossible d\'envoyer le message d\'erreur:', sendError.message);
    }
  }
}

/**
 * Récupérer l'historique d'une conversation
 * @param {string} phoneNumber - Numéro de téléphone
 * @returns {Array}
 */
export function getConversationHistory(phoneNumber) {
  return conversations.get(phoneNumber) || [];
}

/**
 * Réinitialiser une conversation
 * @param {string} phoneNumber - Numéro de téléphone
 */
export function clearConversation(phoneNumber) {
  conversations.delete(phoneNumber);
  console.log(`🗑️  Conversation supprimée: ${phoneNumber}`);
}
