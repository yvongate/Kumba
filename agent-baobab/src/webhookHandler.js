import { sendMessageToClaude } from './claudeClient.js';
import { sendWhatsAppMessage, sendWhatsAppImage, sendWhatsAppVideo, markAsRead } from './whatsappClient.js';
import { getTestimonial } from './config/testimonialVideos.js';
import { detectOrder, shouldCheckForOrder } from './orderDetector.js';
import { forwardOrderToYvon } from './orderForwarder.js';
import { registerPendingOrder } from './purchaseTracker.js';
import { saveInitiateCheckout, hasRecentPendingOrder } from './database/conversionsRepository.js';
import { saveMessage, getConversationHistory as getConversationFromDB, isAiEnabled } from './database/conversationsRepository.js';
import { LRUCache } from 'lru-cache';

// Cache memoire LRU pour les conversations (limite: 500 conversations, TTL: 24h)
// La DB est la source de verite, le cache accelere les requetes
const conversationsCache = new LRUCache({
  max: 500, // Maximum 500 conversations en cache
  ttl: 1000 * 60 * 60 * 24, // 24 heures TTL
});

// Cache pour mémoriser les clients qui ont déjà passé commande (éviter détections multiples)
// TTL 14 jours = aligné sur la fenêtre hasRecentPendingOrder (DB) → un client qui revient
// racheter plus tard redéclenche bien la détection (le Set sans TTL bloquait les rachats)
const ordersDetectedCache = new LRUCache({ max: 5000, ttl: 1000 * 60 * 60 * 24 * 14 });

// Anti-doublon : mémorise les message.id déjà traités (Meta peut renvoyer le même webhook)
const processedMessages = new LRUCache({ max: 2000, ttl: 1000 * 60 * 60 }); // 1h

// Mapping des tags d'images vers les fichiers
const IMAGE_MAP = {
  '1A': '1A.png', // Problèmes → Solution
  '2A': '2A.png', // Comment ça marche (timeline)
  '3A': '3A.png', // Digestion légère / CTA final
};

/**
 * Construire l'URL publique d'une image
 * @param {string} imageName - Nom du fichier image
 * @returns {string}
 */
function getImageUrl(imageName) {
  const baseUrl = process.env.RENDER_EXTERNAL_HOSTNAME
    ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`
    : `http://localhost:${process.env.PORT || 3000}`;
  return `${baseUrl}/images/${imageName}`;
}

/**
 * Envoyer une réponse avec médias éventuels.
 * Détecte :
 *  - [IMAGE:1A] / [IMAGE:2A] / [IMAGE:3A] → images marketing
 *  - [TEMOIGNAGE:<cle>] → UN témoignage ciblé (ex: honte_social, emotion...)
 * Le TEXTE part d'abord (avec l'intro écrite par Kumba), puis les médias.
 * @param {string} to - Numéro du destinataire
 * @param {string} response - Réponse de Claude (peut contenir des tags)
 */
async function sendResponseWithMedia(to, response) {
  const imageMatches = [...response.matchAll(/\[IMAGE:(\w+)\]/g)];
  const videoMatches = [...response.matchAll(/\[TEMOIGNAGE:(\w+)\]/gi)];

  // Retirer tous les tags du texte
  let text = response;
  for (const m of imageMatches) text = text.replace(m[0], '');
  for (const m of videoMatches) text = text.replace(m[0], '');
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  // 1. Envoyer le texte d'abord (contient l'intro "voici des témoignages")
  if (text.length > 0) {
    await sendWhatsAppMessage(to, text);
  }

  // 2. Images marketing
  for (const m of imageMatches) {
    const key = m[1];
    if (IMAGE_MAP[key]) {
      try {
        await sendWhatsAppImage(to, getImageUrl(IMAGE_MAP[key]));
        console.log(`🖼️ Image ${key} envoyée`);
      } catch (imgError) {
        console.error(`⚠️ Erreur envoi image ${key}:`, imgError.message);
      }
    }
  }

  // 3. Témoignage ciblé : drip UNE seule vidéo par message (garde-fou anti-spam).
  // Si Kumba place plusieurs tags par erreur, on n'envoie que le premier valide.
  if (videoMatches.length > 1) {
    console.warn(`⚠️ ${videoMatches.length} tags témoignage dans un seul message — un seul sera envoyé`);
  }
  for (const m of videoMatches) {
    const key = m[1].toLowerCase();
    const t = getTestimonial(key);
    if (!t || !t.id) {
      console.warn(`⚠️ Témoignage "${key}" inconnu ou non configuré (id vide)`);
      continue;
    }
    try {
      await sendWhatsAppVideo(to, { id: t.id });
      console.log(`🎥 Témoignage "${key}" envoyé`);
    } catch (vidError) {
      console.error(`⚠️ Erreur envoi témoignage "${key}":`, vidError.message);
    }
    break; // une seule vidéo par message, point.
  }
}

/**
 * Masquer un numero de telephone pour les logs (RGPD)
 * +2250709876543 -> +225***6543
 */
function maskPhone(phone) {
  if (!phone || phone.length < 8) return '***';
  return phone.slice(0, 4) + '***' + phone.slice(-4);
}

/**
 * Calculer un délai réaliste pour simuler une vraie personne qui tape
 * @param {string} clientMessage - Message du client (pour évaluer le temps de lecture)
 * @param {string} response - Réponse à envoyer (pour évaluer le temps de frappe)
 * @returns {number} - Délai en millisecondes
 */
function calculateRealisticDelay(clientMessage, response) {
  // Temps de lecture du message client (environ 200ms par mot)
  const clientWords = clientMessage.split(/\s+/).length;
  const readingTime = Math.min(clientWords * 200, 2000); // Max 2 sec de lecture

  // Temps de "réflexion" aléatoire (2-4 secondes)
  const thinkingTime = 2000 + Math.random() * 2000;

  // Temps de frappe (environ 50ms par caractère, mais plafonné)
  const responseLength = response.length;
  const typingTime = Math.min(responseLength * 30, 4000); // Max 4 sec de frappe

  // Total avec variation aléatoire (+/- 20%)
  const baseDelay = readingTime + thinkingTime + typingTime;
  const variation = baseDelay * (0.8 + Math.random() * 0.4);

  // Minimum 3 secondes, maximum 10 secondes
  return Math.max(3000, Math.min(Math.round(variation), 10000));
}

/**
 * Attendre un délai donné
 * @param {number} ms - Délai en millisecondes
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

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
  // Variable pour stocker le numero du client (accessible dans catch)
  let customerPhone = null;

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
    customerPhone = from; // Sauvegarder pour le catch
    const messageId = message.id;
    const messageText = message.text?.body;
    const messageType = message.type;

    // On ne traite que les messages texte
    if (messageType !== 'text') {
      console.log(`⏭️  Message non-texte ignoré (type: ${messageType})`);
      return;
    }

    console.log(`📩 Message reçu de ${maskPhone(from)}`);

    // Anti-doublon : ignorer un webhook dupliqué (même message.id)
    if (processedMessages.has(messageId)) {
      console.log('⏭️  Doublon de webhook ignoré (message déjà traité)');
      return;
    }
    processedMessages.set(messageId, true);

    // Marquer comme lu
    await markAsRead(messageId);

    // Recuperer l'historique de conversation (depuis cache ou DB)
    let conversationHistory = conversationsCache.get(from);
    if (!conversationHistory) {
      // Charger depuis DB si pas en cache
      conversationHistory = await getConversationFromDB(from);
      conversationsCache.set(from, conversationHistory);
    }

    // Ajouter le message client a l'historique
    conversationHistory.push({
      role: 'user',
      content: messageText,
    });

    // Sauvegarder le message client en DB (pour le dashboard)
    try {
      await saveMessage(from, 'user', messageText);
    } catch (dbError) {
      console.error('⚠️ Erreur sauvegarde message client (non-bloquant):', dbError.message);
    }

    // Verifier si l'IA est activee pour cette conversation
    const aiEnabled = await isAiEnabled(from);
    if (!aiEnabled) {
      console.log(`⏸️ IA désactivée pour ${maskPhone(from)} - message sauvegardé, pas de réponse auto`);
      return; // Ne pas répondre, laisser l'humain gérer
    }

    // Envoyer a Claude pour obtenir la reponse de Kumba
    console.log('🤖 Envoi à Claude...');
    const claudeResponse = await sendMessageToClaude(messageText, conversationHistory);

    // Ajouter la reponse de Kumba a l'historique
    conversationHistory.push({
      role: 'assistant',
      content: claudeResponse.response,
    });

    // Sauvegarder la reponse Kumba en DB (pour le dashboard)
    try {
      await saveMessage(from, 'assistant', claudeResponse.response);
    } catch (dbError) {
      console.error('⚠️ Erreur sauvegarde réponse Kumba (non-bloquant):', dbError.message);
    }

    // Mettre a jour le cache
    conversationsCache.set(from, conversationHistory);

    // Calculer un délai réaliste pour simuler une vraie personne
    const delay = calculateRealisticDelay(messageText, claudeResponse.response);
    console.log(`⏳ Attente ${(delay / 1000).toFixed(1)}s avant réponse...`);
    await sleep(delay);

    // Envoyer la réponse sur WhatsApp (avec images si détectées)
    await sendResponseWithMedia(from, claudeResponse.response);

    console.log(`✅ Réponse envoyée à ${maskPhone(from)}`);
    console.log(`📊 Tokens utilisés: ${claudeResponse.usage.inputTokens} in / ${claudeResponse.usage.outputTokens} out`);

    // Vérifier si on doit analyser pour une commande complète (analyse intelligente)
    // ET que ce client n'a pas déjà eu une commande détectée
    if (shouldCheckForOrder(conversationHistory) && !ordersDetectedCache.has(from)) {
      console.log('🔍 Analyse de la conversation pour détecter une commande...');

      const { isComplete, orderData } = await detectOrder(conversationHistory);

      if (isComplete && orderData) {
        console.log('📦 COMMANDE DÉTECTÉE !');

        // Dé-dup fiable (survit au redémarrage) : si une commande récente non livrée
        // existe déjà pour ce numéro, on évite le doublon.
        const dejaEnregistree = await hasRecentPendingOrder(from);

        if (dejaEnregistree) {
          ordersDetectedCache.set(from, true);
          console.log('⏭️  Commande récente déjà en base, on évite le doublon');
        } else {
          // 1. SAUVEGARDER EN DB D'ABORD (action critique, ne doit jamais être bloquée)
          let savedConversion = null;
          try {
            savedConversion = await saveInitiateCheckout(orderData, from, null);
            ordersDetectedCache.set(from, true); // marquer SEULEMENT après une sauvegarde réussie
            registerPendingOrder(from, orderData, null);
            console.log(`💾 Conversion sauvegardée en DB (ID: ${savedConversion.id})`);
          } catch (dbError) {
            // On ne marque pas le cache → la détection pourra réessayer au prochain message
            console.error('❌ Erreur sauvegarde commande (réessai au prochain message):', dbError.message);
          }

          // 2. Notifier Telegram en NON-BLOQUANT : une panne Telegram ne doit pas
          //    perdre la commande (déjà sauvegardée en base à ce stade).
          if (savedConversion) {
            try {
              await forwardOrderToYvon(orderData, from);
            } catch (tgError) {
              console.error('⚠️ Notif Telegram échouée (commande bien enregistrée en base):', tgError.message);
            }
            console.log('🎉 Commande traitée avec succès');
          }
        }
      } else {
        console.log('⏭️  Pas de commande complète détectée');
      }
    }

  } catch (error) {
    console.error('❌ Erreur traitement message:', error.message);

    // En cas d'erreur, envoyer un message générique au client (si on a son numero)
    if (customerPhone) {
      try {
        await sendWhatsAppMessage(
          customerPhone,
          "Désolé, je rencontre un problème technique. Je reviens vers toi dans quelques instants."
        );
      } catch (sendError) {
        console.error('❌ Impossible d\'envoyer le message d\'erreur:', sendError.message);
      }
    }
  }
}

/**
 * Recuperer l'historique d'une conversation
 * @param {string} phoneNumber - Numero de telephone
 * @returns {Promise<Array>}
 */
export async function getConversationHistory(phoneNumber) {
  // Verifier le cache d'abord
  if (conversationsCache.has(phoneNumber)) {
    return conversationsCache.get(phoneNumber);
  }
  // Sinon charger depuis DB
  return await getConversationFromDB(phoneNumber);
}

/**
 * Reinitialiser une conversation
 * @param {string} phoneNumber - Numero de telephone
 */
export async function clearConversation(phoneNumber) {
  // Supprimer du cache
  conversationsCache.delete(phoneNumber);
  // Note: On ne supprime pas de la DB pour garder l'historique dans le dashboard
  console.log(`🗑️ Conversation supprimee du cache: ${phoneNumber}`);
}
