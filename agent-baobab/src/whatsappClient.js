import axios from 'axios';
import { config } from './config.js';

const WHATSAPP_API_URL = `https://graph.facebook.com/v21.0/${config.whatsapp.phoneNumberId}/messages`;

// Timeout pour les appels API WhatsApp (30 secondes)
const API_TIMEOUT = 30000;

/**
 * Envoyer un message texte WhatsApp
 * @param {string} to - Numéro du destinataire (format: +225XXXXXXXXX)
 * @param {string} message - Texte du message
 * @returns {Promise<object>}
 */
export async function sendWhatsAppMessage(to, message) {
  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: 'text',
        text: {
          body: message,
        },
      },
      {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: API_TIMEOUT,
      }
    );

    console.log(`✅ Message WhatsApp envoyé`);
    return response.data;
  } catch (error) {
    console.error('❌ Erreur envoi WhatsApp:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Envoyer un message template WhatsApp (pour initier conversation)
 * @param {string} to - Numéro du destinataire
 * @param {string} templateName - Nom du template approuvé Meta
 * @param {string} languageCode - Code langue (ex: 'fr')
 * @returns {Promise<object>}
 */
export async function sendWhatsAppTemplate(to, templateName, languageCode = 'fr') {
  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: languageCode,
          },
        },
      },
      {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: API_TIMEOUT,
      }
    );

    console.log(`✅ Template WhatsApp "${templateName}" envoyé`);
    return response.data;
  } catch (error) {
    console.error('❌ Erreur envoi template WhatsApp:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Envoyer une image WhatsApp via URL
 * @param {string} to - Numéro du destinataire
 * @param {string} imageUrl - URL publique de l'image
 * @param {string} caption - Légende optionnelle
 * @returns {Promise<object>}
 */
export async function sendWhatsAppImage(to, imageUrl, caption = '') {
  try {
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to,
      type: 'image',
      image: {
        link: imageUrl,
      },
    };

    // Ajouter la légende si fournie
    if (caption) {
      payload.image.caption = caption;
    }

    const response = await axios.post(
      WHATSAPP_API_URL,
      payload,
      {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: API_TIMEOUT,
      }
    );

    console.log(`🖼️ Image WhatsApp envoyée`);
    return response.data;
  } catch (error) {
    console.error('❌ Erreur envoi image WhatsApp:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Envoyer un document (PDF) WhatsApp via URL
 * @param {string} to - Numéro du destinataire
 * @param {string} documentUrl - URL publique du document
 * @param {string} filename - Nom du fichier affiché
 * @param {string} caption - Légende optionnelle
 * @returns {Promise<object>}
 */
export async function sendWhatsAppDocument(to, documentUrl, filename, caption = '') {
  try {
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to,
      type: 'document',
      document: {
        link: documentUrl,
        filename: filename,
      },
    };

    // Ajouter la légende si fournie
    if (caption) {
      payload.document.caption = caption;
    }

    const response = await axios.post(
      WHATSAPP_API_URL,
      payload,
      {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: API_TIMEOUT,
      }
    );

    console.log(`📄 Document WhatsApp envoyé: ${filename}`);
    return response.data;
  } catch (error) {
    console.error('❌ Erreur envoi document WhatsApp:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Envoyer une vidéo WhatsApp via URL
 * @param {string} to - Numéro du destinataire
 * @param {string} videoUrl - URL publique de la vidéo
 * @param {string} caption - Légende optionnelle
 * @returns {Promise<object>}
 */
export async function sendWhatsAppVideo(to, videoUrl, caption = '') {
  try {
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to,
      type: 'video',
      video: { link: videoUrl },
    };
    if (caption) payload.video.caption = caption;

    const response = await axios.post(WHATSAPP_API_URL, payload, {
      headers: {
        'Authorization': `Bearer ${config.whatsapp.accessToken}`,
        'Content-Type': 'application/json',
      },
      timeout: API_TIMEOUT,
    });

    console.log(`🎥 Vidéo WhatsApp envoyée`);
    return response.data;
  } catch (error) {
    console.error('❌ Erreur envoi vidéo WhatsApp:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Envoyer un template WhatsApp avec un en-tête média (document ou vidéo)
 * @param {string} to - Numéro du destinataire
 * @param {string} templateName - Nom du template approuvé
 * @param {string} mediaType - 'document' | 'video' | 'image'
 * @param {string} mediaUrl - URL publique du fichier
 * @param {string} languageCode - Code langue (défaut 'fr')
 * @returns {Promise<object>}
 */
export async function sendWhatsAppTemplateMedia(to, templateName, mediaType, mediaUrl, languageCode = 'fr') {
  try {
    const mediaParam = { type: mediaType };
    mediaParam[mediaType] = { link: mediaUrl };

    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: languageCode },
          components: [
            {
              type: 'header',
              parameters: [mediaParam],
            },
          ],
        },
      },
      {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: API_TIMEOUT,
      }
    );

    console.log(`✅ Template média "${templateName}" envoyé`);
    return response.data;
  } catch (error) {
    console.error('❌ Erreur envoi template média WhatsApp:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Marquer un message WhatsApp comme lu
 * @param {string} messageId - ID du message WhatsApp
 * @returns {Promise<object>}
 */
export async function markAsRead(messageId) {
  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      },
      {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: API_TIMEOUT,
      }
    );

    return response.data;
  } catch (error) {
    console.error('❌ Erreur mark as read:', error.response?.data || error.message);
    // Non-bloquant, on ne throw pas
  }
}
