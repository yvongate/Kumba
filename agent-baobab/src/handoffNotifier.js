/**
 * Message de passation proactif : envoyé quand une commande passe à "livrée"
 * ET que la fenêtre WhatsApp 24h est ouverte (le client a écrit récemment).
 * Konan (conseiller bien-être) se présente immédiatement au lieu d'attendre
 * que le client réécrive de lui-même.
 *
 * Si la fenêtre est fermée : on n'envoie RIEN (pas de template payant créé
 * pour ça) — Konan se présentera normalement au prochain message du client,
 * comme avant (comportement passif existant).
 */
import prisma from './database/prismaClient.js';
import { sendWhatsAppMessage } from './whatsappClient.js';
import { sendMessageToClaude } from './claudeClient.js';
import {
  getConversationHistory,
  isAiEnabled,
  isWindowOpen,
} from './database/conversationsRepository.js';
import { isPostSaleActiveClient } from './database/conversionsRepository.js';
import { invalidateConversationCache } from './webhookHandler.js';

const HANDOFF_TYPE = 'handoff';

/**
 * Tenter d'envoyer le message de passation à un client fraîchement livré.
 * @param {string} phone - Numéro WhatsApp du client (format raw)
 * @returns {Promise<{sent: boolean, reason?: string}>}
 */
export async function notifyHandoff(phone) {
  if (!phone) return { sent: false, reason: 'phone_missing' };

  // IA désactivée (humain aux commandes) → ne pas interférer
  if (!(await isAiEnabled(phone))) {
    return { sent: false, reason: 'ai_disabled' };
  }

  // Le client doit vraiment être en phase après-vente active à cet instant
  // (garde de cohérence : appel différé, statut changé entre-temps, etc.)
  if (!(await isPostSaleActiveClient(phone))) {
    return { sent: false, reason: 'not_post_sale_active' };
  }

  // Déjà envoyé récemment (double-clic, retry) → ne pas doubler
  const already = await prisma.relance.findFirst({
    where: { customerPhone: phone, type: HANDOFF_TYPE, sentAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (already) return { sent: false, reason: 'already_sent' };

  // Fenêtre fermée → on n'envoie rien maintenant, Konan se présentera
  // normalement au prochain message du client (comportement passif).
  if (!(await isWindowOpen(phone))) {
    return { sent: false, reason: 'window_closed' };
  }

  const history = await getConversationHistory(phone);
  const instruction =
    "(Message système : la commande du client vient d'être livrée. " +
    "C'est le tout premier message où tu prends le relais en tant que conseiller bien-être. " +
    'Présente-toi une seule fois, chaleureusement, comme prévu dans tes instructions. ' +
    'Réponds UNIQUEMENT avec le message à envoyer au client.)';

  const result = await sendMessageToClaude(instruction, history, 'conseiller');
  const text = (result.response || '').trim();
  if (!text) return { sent: false, reason: 'empty_response' };

  await sendWhatsAppMessage(phone, text);
  await prisma.conversation.create({
    data: { customerPhone: phone, role: 'assistant', content: text, isManual: false },
  });
  await prisma.relance.create({
    data: { customerPhone: phone, type: HANDOFF_TYPE, channel: 'session' },
  });

  // Le message vient d'être ajouté en base : vider le cache du webhook pour que
  // le prochain message du client parte d'un historique à jour (sinon Konan,
  // ne "voyant" pas sa présentation, se re-présenterait).
  invalidateConversationCache(phone);

  console.log(`🤝 Message de passation (Konan) envoyé à ${phone.slice(-4)}`);
  return { sent: true };
}
