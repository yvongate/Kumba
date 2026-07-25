import { sendMessageToClaude } from './claudeClient.js';
import { sendWhatsAppMessage, sendWhatsAppImage, sendWhatsAppVideo, markAsRead } from './whatsappClient.js';
import { getTestimonial } from './config/testimonialVideos.js';
import { detectOrder, shouldCheckForOrder } from './orderDetector.js';
import { forwardOrderToYvon } from './orderForwarder.js';
import { registerPendingOrder } from './purchaseTracker.js';
import { saveInitiateCheckout, hasRecentPendingOrder, hasVeryRecentOrder, markClientInactive, isPostSaleActiveClient } from './database/conversionsRepository.js';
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
  'OFFRE': 'offre.jpg', // Le pack (3 sachets) + prix promo + livraison gratuite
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
// Transforme la réponse du modèle en texte WhatsApp naturel :
// - retire les tags média ([IMAGE:x]/[TEMOIGNAGE:x]) et backticks autour ;
// - retire le markdown (**gras**, titres #, puces) que WhatsApp n'affiche pas
//   (sinon les astérisques restent visibles → look "IA").
// Sert à l'envoi ET à la sauvegarde → jamais de tag ni de markdown côté client/historique.
function toWhatsAppText(text) {
  return text
    .replace(/`*\[IMAGE:\w+\]`*/g, '')
    .replace(/`*\[TEMOIGNAGE:\w+\]`*/gi, '')
    .replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, '') // ligne de séparation markdown (--- *** ___)
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')     // titres markdown "# Titre"
    .replace(/\*\*/g, '')                    // **gras** -> gras (retire les doubles astérisques)
    .replace(/__/g, '')                      // __gras__ underscore
    .replace(/^\s{0,3}[-*]\s+/gm, '• ')      // puces "- "/"* " -> "• "
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Version pour l'historique/dashboard : texte nettoyé + marqueur de ce qui a été envoyé.
function cleanResponseForHistory(response) {
  const imgs = [...response.matchAll(/\[IMAGE:(\w+)\]/g)].map((m) => m[1]);
  const vids = [...response.matchAll(/\[TEMOIGNAGE:(\w+)\]/gi)].map((m) => m[1]);
  const text = toWhatsAppText(response);
  const marks = [
    ...imgs.map((k) => `🖼️ image envoyée (${k})`),
    ...vids.map((k) => `🎥 vidéo envoyée (${k})`),
  ];
  return marks.length ? `${text}\n${marks.join(' ')}`.trim() : text;
}

// Découpe un texte en PLUSIEURS messages (sur les paragraphes) — plus humain
// qu'un seul gros pavé. Plafonné pour ne pas spammer.
function splitIntoMessages(text) {
  const parts = text.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const MAX = 4;
  if (parts.length <= MAX) return parts;
  const head = parts.slice(0, MAX - 1);
  head.push(parts.slice(MAX - 1).join('\n\n'));
  return head;
}

// Délai de "frappe" pour UN message, proportionnel à sa longueur.
function typingDelay(text, isCollecting = false) {
  const base = text.length * (isCollecting ? 40 : 70);
  const withVar = base * (0.85 + Math.random() * 0.3);
  const min = isCollecting ? 1500 : 4000;
  const max = isCollecting ? 6000 : 15000;
  return Math.max(min, Math.min(Math.round(withVar), max));
}

async function sendResponseWithMedia(to, response, isCollecting = false) {
  const imageMatches = [...response.matchAll(/\[IMAGE:(\w+)\]/g)];
  const videoMatches = [...response.matchAll(/\[TEMOIGNAGE:(\w+)\]/gi)];

  // Texte WhatsApp propre (sans tags ni markdown), découpé en plusieurs messages
  const parts = splitIntoMessages(toWhatsAppText(response));

  // 1. Envoyer chaque message, avec un délai de frappe entre eux (trickle humain).
  //    Le 1er message a déjà eu le délai de "réflexion" en amont (webhookHandler).
  for (let i = 0; i < parts.length; i++) {
    if (i > 0) await sleep(typingDelay(parts[i], isCollecting));
    if (parts[i].length > 0) await sendWhatsAppMessage(to, parts[i]);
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
 * Délai de RÉFLEXION avant le 1er message (lecture + « elle réfléchit »).
 * Le temps de FRAPPE est désormais ajouté message par message (voir typingDelay),
 * puisqu'une réponse est découpée en plusieurs messages qui arrivent en cascade.
 * @param {string} clientMessage - Message du client (pour le temps de lecture)
 * @param {string} _response - (non utilisé — la frappe est gérée par message)
 * @returns {number} - Délai en millisecondes
 */
function calculateRealisticDelay(clientMessage, _response, context = {}) {
  const { isFirstContact = false, isCollecting = false } = context;

  // Temps de lecture du message client
  const clientWords = clientMessage.split(/\s+/).length;
  const readingTime = Math.min(clientWords * 300, 3000); // Max 3 sec de lecture

  // Temps de "réflexion" selon l'étape :
  let thinkingTime;
  if (isCollecting) {
    thinkingTime = 500 + Math.random() * 1000;   // vif pendant la collecte
  } else if (isFirstContact) {
    thinkingTime = 5000 + Math.random() * 4000;  // elle découvre le message
  } else {
    thinkingTime = 8000 + Math.random() * 5000;  // posé
  }

  const variation = (readingTime + thinkingTime) * (0.9 + Math.random() * 0.2);

  // Bornes (réflexion seule — la frappe s'ajoute ensuite par message)
  if (isCollecting) return Math.max(1000, Math.min(Math.round(variation), 4000));
  if (isFirstContact) return Math.max(4000, Math.min(Math.round(variation), 12000));
  return Math.max(6000, Math.min(Math.round(variation), 14000));
}

/**
 * Détecter une demande d'OPT-OUT (le client ne veut plus être contacté).
 * Patterns volontairement stricts pour éviter les faux positifs :
 * un opt-out raté se rattrape, un client actif désactivé par erreur se réactive
 * dans le dashboard — mais relancer un opposant = signalement probable.
 * @param {string} message - Message du client
 * @returns {boolean}
 */
function isOptOutMessage(message) {
  const text = (message || '').trim().toLowerCase();
  if (/^stop$/.test(text)) return true;
  return /(ne\s+m['e ]\s*[ée]cri(s|vez)\s+plus|arr[êe]te?z?\s+de\s+m['e ]\s*[ée]crire|ne\s+me\s+(contacte|relance)z?\s+plus|laissez?[- ]moi\s+tranquille|me\s+d[ée]sabonner|plus\s+de\s+messages?\s+svp)/i.test(text);
}

/**
 * Détecter si la conversation est en phase de COLLECTE de commande
 * (Kumba demande nom/adresse/téléphone/packs ou récapitule)
 * @param {string} response - Réponse de Kumba sur le point d'être envoyée
 * @param {Array} history - Historique de la conversation
 * @returns {boolean}
 */
function isCollectingOrder(response, history) {
  const collectPattern = /nom complet|o[uù] est-ce qu'on vous livre|quelle? commune|quel num[eé]ro|num[eé]ro le livreur|combien de packs?|je r[eé]capitule|r[eé]capitulons/i;
  if (collectPattern.test(response)) return true;
  // Le dernier message de Kumba posait une question de collecte → le client
  // vient de répondre, on est toujours dans la prise de commande
  const lastAssistant = [...history].reverse().find((m) => m.role === 'assistant');
  return lastAssistant ? collectPattern.test(lastAssistant.content) : false;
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
    // Premier contact = aucun historique avant ce message (pour le délai humain)
    const isFirstContact = conversationHistory.length === 0;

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

    // OPT-OUT : le client ne veut plus être contacté → marquer INACTIF
    // immédiatement (plus aucune relance) pour protéger la note qualité.
    // Kumba répond quand même une dernière fois (le prompt lui dit de
    // confirmer poliment l'arrêt), puis silence.
    if (isOptOutMessage(messageText)) {
      try {
        const updated = await markClientInactive(from);
        console.log(`🚫 OPT-OUT détecté pour ${maskPhone(from)} → client marqué inactif (${updated} ligne(s))`);
      } catch (dbError) {
        console.error('⚠️ Erreur marquage opt-out (non-bloquant):', dbError.message);
      }
    }

    // Verifier si l'IA est activee pour cette conversation
    const aiEnabled = await isAiEnabled(from);
    if (!aiEnabled) {
      console.log(`⏸️ IA désactivée pour ${maskPhone(from)} - message sauvegardé, pas de réponse auto`);
      return; // Ne pas répondre, laisser l'humain gérer
    }

    // Choisir le persona : conseiller bien-être (client livré + actif) ou Kumba (vendeuse).
    // Les deux partagent la MÊME mémoire (l'historique ne change pas, seul le personnage change).
    const persona = (await isPostSaleActiveClient(from)) ? 'conseiller' : 'kumba';

    // Envoyer a Claude pour obtenir la reponse
    console.log(`🤖 Envoi à Claude (persona: ${persona})...`);
    const claudeResponse = await sendMessageToClaude(messageText, conversationHistory, persona);

    // Version nettoyée (sans tags média ni backticks) pour l'historique + le dashboard.
    // La version BRUTE part à sendResponseWithMedia (qui gère l'envoi des médias),
    // mais on ne STOCKE jamais les tags — sinon ils réapparaissent côté Claude et dashboard.
    const cleanResponse = cleanResponseForHistory(claudeResponse.response);

    // Ajouter la reponse de Kumba a l'historique
    conversationHistory.push({
      role: 'assistant',
      content: cleanResponse,
    });

    // Sauvegarder la reponse Kumba en DB (pour le dashboard)
    try {
      await saveMessage(from, 'assistant', cleanResponse);
    } catch (dbError) {
      console.error('⚠️ Erreur sauvegarde réponse Kumba (non-bloquant):', dbError.message);
    }

    // Mettre a jour le cache
    conversationsCache.set(from, conversationHistory);

    // Calculer un délai réaliste pour simuler une vraie personne,
    // adapté à l'étape : collecte de commande = vif, premier contact = plus lent
    const isCollecting = isCollectingOrder(claudeResponse.response, conversationHistory);
    const delay = calculateRealisticDelay(messageText, claudeResponse.response, {
      isFirstContact,
      isCollecting,
    });
    console.log(`⏳ Réflexion ${(delay / 1000).toFixed(1)}s${isCollecting ? ' (collecte: rapide)' : isFirstContact ? ' (1er contact)' : ''} + frappe par message...`);
    await sleep(delay);

    // Envoyer la réponse en plusieurs messages (avec délai de frappe entre chacun)
    await sendResponseWithMedia(from, claudeResponse.response, isCollecting);

    console.log(`✅ Réponse envoyée à ${maskPhone(from)}`);
    const u = claudeResponse.usage;
    const cacheInfo = (u.cacheReadTokens || u.cacheWriteTokens)
      ? ` | cache: ${u.cacheReadTokens || 0} lus (x0,1) / ${u.cacheWriteTokens || 0} écrits (x1,25)`
      : '';
    console.log(`📊 Tokens: ${u.inputTokens} in / ${u.outputTokens} out${cacheInfo}`);

    // Vérifier si on doit analyser pour une commande complète (analyse intelligente)
    // ET que ce client n'a pas déjà eu une commande détectée
    if (shouldCheckForOrder(conversationHistory) && !ordersDetectedCache.has(from)) {
      console.log('🔍 Analyse de la conversation pour détecter une commande...');

      const { isComplete, orderData } = await detectOrder(conversationHistory);

      if (isComplete && orderData) {
        console.log('📦 COMMANDE DÉTECTÉE !');

        // Dé-dup fiable (survit au redémarrage) : si une commande récente non livrée
        // existe déjà pour ce numéro, on évite le doublon. On bloque AUSSI toute
        // commande enregistrée dans les dernières 48h quel que soit son statut :
        // une commande marquée livrée/annulée le jour même + un simple "ok merci"
        // du client re-déclenchait la MÊME commande depuis l'historique (faux doublon
        // + fausse notif Telegram).
        const dejaEnregistree = (await hasRecentPendingOrder(from)) || (await hasVeryRecentOrder(from));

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
 * Invalider le cache mémoire de l'historique pour un numéro.
 * À appeler quand un message est écrit en base HORS du flux webhook
 * (relance auto, passation Konan) : sans ça, le prochain message entrant
 * lirait un historique périmé et l'agent pourrait répéter ce qu'il vient
 * de dire (ex : Konan qui se re-présente).
 * @param {string} phoneNumber - Numero de telephone
 */
export function invalidateConversationCache(phoneNumber) {
  conversationsCache.delete(phoneNumber);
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
