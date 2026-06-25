/**
 * Relance Handler
 * Envoie une relance à un client (texte / PDF / vidéo).
 * - Client actif (<24h) : envoi libre = GRATUIT
 * - Client dormant (>24h) : envoi via template approuvé Meta
 * Trace chaque relance par type (pour l'historique "il y a X jours").
 */

import prisma from './database/prismaClient.js';
import {
  sendWhatsAppMessage,
  sendWhatsAppDocument,
  sendWhatsAppVideo,
  sendWhatsAppTemplate,
  sendWhatsAppTemplateMedia,
} from './whatsappClient.js';

// Définition des 4 types de relance
export const RELANCE_TYPES = {
  nouvelles: {
    label: 'Prise de nouvelles',
    template: 'relance_nouvelles',
    media: null,
    text: "Coucou 😊 C'est Kumba de Mon Bao. Ça fait un moment ! Comment vous sentez-vous depuis votre cure de baobab ?",
  },
  guide_pdf: {
    label: 'Guide PDF',
    template: 'relance_guide_pdf',
    media: 'document',
    text: "Bonjour 😊 C'est Kumba de Mon Bao. Voici un petit guide pour vous accompagner. Bonne lecture !",
  },
  temoignage_video: {
    label: 'Vidéo témoignage',
    template: 'relance_temoignage_video',
    media: 'video',
    text: "Coucou 😊 C'est Kumba de Mon Bao. Je vous partage un témoignage qui va vous motiver à continuer 💪",
  },
  rachat: {
    label: 'Fin de cure / rachat',
    template: 'relance_rachat',
    media: null,
    text: "Coucou 😊 C'est Kumba. Ça fait presque un mois ! Vous avez fini votre baobab ? Dites-moi comment vous allez, et si vous voulez reprendre je m'occupe de tout 💚",
  },
};

/**
 * Le client a-t-il écrit dans les dernières 24h ? (fenêtre WhatsApp gratuite)
 * @param {string} phone
 * @returns {Promise<boolean>}
 */
async function isWithin24h(phone) {
  const last = await prisma.conversation.findFirst({
    where: { customerPhone: phone, role: 'user' },
    orderBy: { createdAt: 'desc' },
  });
  if (!last) return false;
  return Date.now() - new Date(last.createdAt).getTime() < 24 * 60 * 60 * 1000;
}

/**
 * Envoyer une relance à un client
 * @param {string} phone - Numéro du client
 * @param {string} type - 'nouvelles' | 'guide_pdf' | 'temoignage_video' | 'rachat'
 * @param {object|null} media - { id: mediaId } (fichier uploadé) OU { link: url }, requis pour guide_pdf/temoignage_video
 * @returns {Promise<{success: boolean, channel: string, active: boolean}>}
 */
export async function sendRelance(phone, type, media = null) {
  const def = RELANCE_TYPES[type];
  if (!def) {
    throw new Error(`Type de relance inconnu: ${type}`);
  }

  // Les relances média ont besoin d'un fichier
  if (def.media && !media) {
    throw new Error(`Un fichier ${def.media === 'video' ? 'vidéo' : 'PDF'} est requis pour ce type de relance`);
  }

  const active = await isWithin24h(phone);
  let channel;

  if (active) {
    // Fenêtre 24h ouverte → envoi libre (gratuit)
    if (def.media === 'document') {
      await sendWhatsAppDocument(phone, media, 'Guide-Mon-Bao.pdf', def.text);
    } else if (def.media === 'video') {
      await sendWhatsAppVideo(phone, media, def.text);
    } else {
      await sendWhatsAppMessage(phone, def.text);
    }
    channel = 'session';
  } else {
    // Client dormant → template approuvé (payant)
    if (def.media) {
      await sendWhatsAppTemplateMedia(phone, def.template, def.media, media);
    } else {
      await sendWhatsAppTemplate(phone, def.template, 'fr');
    }
    channel = 'template';
  }

  // Tracer la relance (pour l'historique par type)
  const mediaRef = media?.link || (media?.id ? `wa-id:${media.id}` : null);
  await prisma.relance.create({
    data: { customerPhone: phone, type, channel, mediaUrl: mediaRef },
  });

  // Ajouter au fil de conversation (visible dans le dashboard)
  await prisma.conversation.create({
    data: {
      customerPhone: phone,
      role: 'assistant',
      content: def.media ? `${def.text}\n[${def.media === 'video' ? 'Vidéo' : 'PDF'} envoyé]` : def.text,
      isManual: true,
    },
  });

  console.log(`📨 Relance "${type}" envoyée à ${phone.slice(-4)} (${channel}${active ? ', gratuit' : ', template'})`);

  return { success: true, channel, active };
}

/**
 * Historique des relances d'un client : dernière date d'envoi par type
 * @param {string} phone
 * @returns {Promise<Object>} ex: { nouvelles: '2026-06-20T...', guide_pdf: null, ... }
 */
export async function getRelanceHistory(phone) {
  const relances = await prisma.relance.findMany({
    where: { customerPhone: phone },
    orderBy: { sentAt: 'desc' },
  });

  const history = {};
  for (const type of Object.keys(RELANCE_TYPES)) {
    const last = relances.find((r) => r.type === type);
    history[type] = last ? last.sentAt : null;
  }
  return history;
}

export default { sendRelance, getRelanceHistory, RELANCE_TYPES };
