import { sendTelegramMessage } from './telegramClient.js';
import { config } from './config.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Prix du pack depuis products.json (source unique de vérité)
const __dirname = dirname(fileURLToPath(import.meta.url));
const productsConfig = JSON.parse(
  readFileSync(join(__dirname, 'config', 'products.json'), 'utf-8')
);
const PACK_PRICE = productsConfig.products[0].price;
const PACK_NAME = productsConfig.products[0].name;

/**
 * Formater et envoyer une commande sur Telegram
 * @param {object} orderData - Données de la commande
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
export async function forwardOrderToYvon(orderData, customerPhone) {
  const { fullName, address, phone, quantity } = orderData;

  // Nombre de packs (défaut 1) et prix total
  const packs = quantity && quantity > 0 ? quantity : 1;
  const totalPrice = packs * PACK_PRICE;

  // Formater le message pour Telegram (Markdown)
  const message = `🆕 *NOUVELLE COMMANDE BAOBAB*

👤 *Client:* ${fullName}
📞 *Téléphone:* ${phone}
💬 *WhatsApp:* ${customerPhone}

📍 *Adresse de livraison:*
${address}

📦 *Commande:*
${packs} × ${PACK_NAME} = *${totalPrice.toLocaleString()} ${config.product.currency}*

💰 *Paiement:* À la livraison (cash)

───────────────────
🤖 Agent: Kumba (IA)`;

  try {
    // Envoyer sur Telegram
    await sendTelegramMessage(message);

    console.log(`✅ Commande envoyée sur Telegram`);
    console.log(`📦 Client: ${fullName} | ${packs} pack(s) | ${totalPrice} FCFA`);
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
