import { sendTelegramMessage } from './telegramClient.js';
import { config } from './config.js';

/**
 * Formater et envoyer une commande sur Telegram
 * @param {object} orderData - Données de la commande
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
export async function forwardOrderToYvon(orderData, customerPhone) {
  const { fullName, address, phone, quantity } = orderData;

  // Calculer le prix total
  const totalPrice = quantity * config.product.price500g;

  // Formater le message pour Telegram (Markdown)
  const message = `🆕 *NOUVELLE COMMANDE BAOBAB*

👤 *Client:* ${fullName}
📞 *Téléphone:* ${phone}
💬 *WhatsApp:* ${customerPhone}

📍 *Adresse de livraison:*
${address}

📦 *Commande:*
${quantity} sachet(s) de 500g = *${totalPrice.toLocaleString()} ${config.product.currency}*

💰 *Paiement:* À la livraison (cash)

───────────────────
🤖 Agent: Kumba (IA)`;

  try {
    // Envoyer sur Telegram
    await sendTelegramMessage(message);

    console.log(`✅ Commande envoyée sur Telegram`);
    console.log(`📦 Client: ${fullName} | ${quantity} sachet(s) | ${totalPrice} FCFA`);
  } catch (error) {
    console.error('❌ Erreur envoi commande Telegram:', error.message);
    throw error;
  }
}

/**
 * Confirmer au client que sa commande est bien enregistrée
 * NOTE: Cette fonction n'est plus utilisée - Kumba confirme directement via la conversation
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
// export async function confirmOrderToCustomer(customerPhone) {
//   const confirmationMessage = `Votre commande est bien enregistrée. Nous vous appellerons demain pour confirmer l'heure de livraison. Merci !`;
//   // Fonction désactivée - confirmation gérée par Kumba dans la conversation
// }
