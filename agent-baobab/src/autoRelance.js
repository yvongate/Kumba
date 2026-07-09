/**
 * Relance automatique des conversations ACTIVES qui se sont arrêtées.
 * - Ne s'applique QUE dans la fenêtre WhatsApp 24h (envoi libre = GRATUIT).
 * - Le client s'est tu depuis ≥ 6h → on reprend la conversation là où elle s'était arrêtée.
 * - Max 3 relances par conversation (depuis le dernier message du client), une toutes les 6h.
 * - Jamais entre 22h et 7h (heure Côte d'Ivoire = UTC).
 * - Jamais un client qui a demandé l'arrêt (opt-out) ou dont l'IA est désactivée.
 * - UNIQUEMENT les prospects sans commande : commande en attente, client livré
 *   actif, ou client marqué inactif → exclu (le suivi post-vente passe par le
 *   module manuel Clients Livrés ; "inactif" = plus jamais relancé auto).
 * - Message personnalisé par Claude (persona Kumba).
 */

import prisma from './database/prismaClient.js';
import { sendWhatsAppMessage } from './whatsappClient.js';
import { sendMessageToClaude } from './claudeClient.js';
import { getConversationHistory, isAiEnabled } from './database/conversationsRepository.js';
import { isPostSaleActiveClient, hasRecentPendingOrder, isMarkedInactive } from './database/conversionsRepository.js';
import { invalidateConversationCache } from './webhookHandler.js';

const CHECK_INTERVAL_MS = 30 * 60 * 1000;      // vérifie toutes les 30 min
const RELANCE_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6h entre deux relances
const MAX_RELANCES = 3;                          // par séquence (depuis le dernier message client)

// Opt-out : ne jamais relancer quelqu'un qui a dit stop (même patterns que le webhook)
function isOptOut(text) {
  const t = (text || '').trim().toLowerCase();
  if (/^stop$/.test(t)) return true;
  return /(ne\s+m['e ]\s*[ée]cri|arr[êe]te?z?\s+de\s+m['e ]\s*[ée]crire|ne\s+me\s+(contacte|relance)|laissez?[- ]moi\s+tranquille|d[ée]sabonn|plus\s+de\s+messages?)/i.test(t);
}

async function runAutoRelanceCheck() {
  // Pas de relance la nuit (22h → 7h, Côte d'Ivoire = UTC)
  const hour = new Date().getUTCHours();
  if (hour >= 22 || hour < 7) return;

  try {
    // Candidats : dernier message CLIENT entre 6h et 24h (silence, fenêtre gratuite ouverte)
    const candidates = await prisma.$queryRaw`
      SELECT "customerPhone", MAX("createdAt") AS last_user
      FROM "Conversation"
      WHERE role = 'user'
      GROUP BY "customerPhone"
      HAVING MAX("createdAt") < now() - interval '6 hours'
         AND MAX("createdAt") > now() - interval '24 hours'
    `;

    for (const c of candidates) {
      const phone = c.customerPhone;
      const lastUser = new Date(c.last_user);
      try {
        // IA désactivée pour ce client (un humain gère) → ne pas toucher
        if (!(await isAiEnabled(phone))) continue;

        // Dernier message client = opt-out → jamais relancer
        const lastMsg = await prisma.conversation.findFirst({
          where: { customerPhone: phone, role: 'user' },
          orderBy: { createdAt: 'desc' },
        });
        if (lastMsg && isOptOut(lastMsg.content)) continue;

        // La relance auto ne concerne QUE les prospects qui n'ont PAS encore commandé.
        // - Commande en attente de livraison → il a commandé, la conversation s'arrête
        //   naturellement, rien à relancer.
        // - Client livré et actif (suivi conseiller) → pas de relance auto non plus,
        //   le suivi se fait via le module manuel Clients Livrés.
        // - Client marqué INACTIF (toggle dashboard ou opt-out) → "plus à suivre",
        //   ne redevient JAMAIS un prospect à relancer juste parce qu'il est aussi
        //   silencieux depuis 6h.
        if (await hasRecentPendingOrder(phone)) continue;
        if (await isPostSaleActiveClient(phone)) continue;
        if (await isMarkedInactive(phone)) continue;

        // Relances auto déjà envoyées DEPUIS le dernier message client
        const autoRelances = await prisma.relance.findMany({
          where: { customerPhone: phone, type: 'auto', sentAt: { gt: lastUser } },
          orderBy: { sentAt: 'desc' },
        });
        if (autoRelances.length >= MAX_RELANCES) continue; // 3 max par séquence
        // Respecter l'intervalle de 6h entre relances
        if (autoRelances[0] && Date.now() - new Date(autoRelances[0].sentAt).getTime() < RELANCE_INTERVAL_MS) {
          continue;
        }

        // Générer un message de reprise, sans forcer. Seuls les prospects arrivent
        // ici (les clients livrés actifs sont exclus plus haut) → toujours Kumba.
        const persona = 'kumba';
        const history = await getConversationHistory(phone);
        const instruction =
          "(Message système : le client n'a pas répondu depuis quelques heures. " +
          "Envoie-lui UN petit message chaleureux et naturel pour reprendre la conversation " +
          "exactement là où vous en étiez, sans le forcer ni le presser. " +
          "Réponds UNIQUEMENT avec le message à envoyer au client.)";
        const result = await sendMessageToClaude(instruction, history, persona);
        const text = (result.response || '').trim();
        if (!text) continue;

        // Envoyer (gratuit, fenêtre 24h ouverte) + tracer
        await sendWhatsAppMessage(phone, text);
        await prisma.conversation.create({
          data: { customerPhone: phone, role: 'assistant', content: text, isManual: false },
        });
        await prisma.relance.create({
          data: { customerPhone: phone, type: 'auto', channel: 'session' },
        });
        // Historique modifié hors webhook → invalider le cache pour la prochaine réponse
        invalidateConversationCache(phone);
        console.log(`🔄 Relance auto envoyée à ${phone.slice(-4)} (${autoRelances.length + 1}/${MAX_RELANCES}, ${persona})`);
      } catch (e) {
        console.error(`⚠️ Relance auto échouée (${phone?.slice(-4)}):`, e.message);
      }
    }
  } catch (error) {
    console.error('⚠️ Erreur du cycle de relance auto:', error.message);
  }
}

export function startAutoRelance() {
  setTimeout(runAutoRelanceCheck, 2 * 60 * 1000); // premier contrôle 2 min après le démarrage
  setInterval(runAutoRelanceCheck, CHECK_INTERVAL_MS);
  console.log('🔄 Relance automatique activée (silence 6h, max 3/conv, une/6h, hors 22h-7h)');
}
