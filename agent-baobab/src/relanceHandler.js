/**
 * Relance Handler
 * Envoie une relance à un client (texte / PDF / vidéo).
 * - Client actif (<24h) : envoi libre = GRATUIT
 * - Client dormant (>24h) : envoi via template approuvé Meta
 * Trace chaque relance par type (pour l'historique "il y a X jours").
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import prisma from './database/prismaClient.js';
import { sendMessageWithCustomPrompt } from './claudeClient.js';
import { getConversationHistory } from './database/conversationsRepository.js';
import {
  sendWhatsAppMessage,
  sendWhatsAppDocument,
  sendWhatsAppVideo,
  sendWhatsAppTemplate,
  sendWhatsAppTemplateMedia,
} from './whatsappClient.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Définition des 4 types de relance
// promptFile = prompt Claude utilisé pour personnaliser le texte (client actif uniquement)
export const RELANCE_TYPES = {
  nouvelles: {
    label: 'Prise de nouvelles',
    template: 'relance_nouvelles',
    media: null,
    promptFile: 'relance-nouvelles-prompt.md', // prend des nouvelles, sans vendre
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
    promptFile: 'follow-up-prompt.md', // relance vers le rachat (ancien follow-up)
    text: "Coucou 😊 C'est Kumba. Ça fait presque un mois ! Vous avez fini votre baobab ? Dites-moi comment vous allez, et si vous voulez reprendre je m'occupe de tout 💚",
  },
};

/**
 * Générer un texte de relance personnalisé par Claude (selon le prompt du type).
 * Utilisé uniquement pour les clients actifs (messages libres).
 * @param {string} phone
 * @param {string} promptFile - fichier prompt dans /prompts
 * @param {string} fallback - texte par défaut si la génération échoue
 * @returns {Promise<string>}
 */
async function generateRelanceText(phone, promptFile, fallback) {
  try {
    const systemPrompt = readFileSync(join(__dirname, 'prompts', promptFile), 'utf-8');

    // Contexte: dernière commande (nom, quantité) + historique récent
    const lastOrder = await prisma.conversion.findFirst({
      where: { customerPhoneRaw: phone },
      orderBy: { createdAt: 'desc' },
    });
    const history = await getConversationHistory(phone);

    let instruction = "Génère UN message de relance pour ce client. Réponds UNIQUEMENT avec le message à envoyer.";
    if (lastOrder) {
      if (lastOrder.customerName) instruction += `\n\nNom du client: ${lastOrder.customerName}`;
      if (lastOrder.orderQuantity) instruction += `\nA déjà commandé: ${lastOrder.orderQuantity} pack(s)`;
    }
    if (history && history.length > 0) {
      const recent = history.slice(-12)
        .map((m) => `${m.role === 'user' ? 'Client' : 'Kumba'}: ${m.content}`)
        .join('\n');
      instruction += `\n\nHistorique de la conversation:\n${recent}`;
    } else {
      instruction += "\n\nPas d'historique disponible, fais un message chaleureux mais générique.";
    }

    const result = await sendMessageWithCustomPrompt(instruction, systemPrompt, []);
    return result.response.trim() || fallback;
  } catch (error) {
    console.error('Erreur génération relance personnalisée:', error.message);
    return fallback;
  }
}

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

  // Texte à envoyer : personnalisé par Claude pour les types texte si le client est actif
  let textToSend = def.text;
  if (def.promptFile && active) {
    textToSend = await generateRelanceText(phone, def.promptFile, def.text);
  }

  if (active) {
    // Fenêtre 24h ouverte → envoi libre (gratuit)
    if (def.media === 'document') {
      await sendWhatsAppDocument(phone, media, 'Guide-Mon-Bao.pdf', textToSend);
    } else if (def.media === 'video') {
      await sendWhatsAppVideo(phone, media, textToSend);
    } else {
      await sendWhatsAppMessage(phone, textToSend);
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
      content: def.media ? `${textToSend}\n[${def.media === 'video' ? 'Vidéo' : 'PDF'} envoyé]` : textToSend,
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
