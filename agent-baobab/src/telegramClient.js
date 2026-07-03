import axios from 'axios';
import { config } from './config.js';

// Timeout pour les appels API Telegram (30 secondes)
const API_TIMEOUT = 30000;

/**
 * Envoyer un message sur Telegram
 * @param {string} message - Texte du message (supporte Markdown)
 * @returns {Promise<void>}
 */
export async function sendTelegramMessage(message) {
  const url = `https://api.telegram.org/bot${config.telegram.botToken}/sendMessage`;

  try {
    const response = await axios.post(url, {
      chat_id: config.telegram.chatId,
      text: message,
      parse_mode: 'Markdown',
    }, {
      timeout: API_TIMEOUT,
    });

    console.log('✅ Message Telegram envoyé');
    return response.data;
  } catch (error) {
    // Si le Markdown ne parse pas (entités non fermées dans un champ client),
    // renvoyer SANS formatage plutôt que de perdre la notification
    const description = error.response?.data?.description || '';
    if (error.response?.status === 400 && description.includes("can't parse entities")) {
      console.warn('⚠️ Markdown Telegram invalide, renvoi en texte brut');
      const response = await axios.post(url, {
        chat_id: config.telegram.chatId,
        text: message,
      }, {
        timeout: API_TIMEOUT,
      });
      console.log('✅ Message Telegram envoyé (texte brut)');
      return response.data;
    }
    console.error('❌ Erreur envoi Telegram:', error.response?.data || error.message);
    throw error;
  }
}
