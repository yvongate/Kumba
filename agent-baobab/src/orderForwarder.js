import { sendTelegramMessage } from './telegramClient.js';
import { config } from './config.js';
import { packPrice as PACK_PRICE, packName as PACK_NAME } from './config/productConfig.js';

/**
 * Échapper les caractères spéciaux Markdown (Telegram) dans les champs client.
 * Un nom/adresse contenant _ * [ ` casserait le parse Telegram (400) → notif perdue.
 * @param {string} value
 * @returns {string}
 */
function escapeMarkdown(value) {
  return String(value ?? '').replace(/([_*[\]`])/g, '\\$1');
}

/**
 * Formater et envoyer une commande sur Telegram
 * @param {object} orderData - Données de la commande
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
export async function forwardOrderToYvon(orderData, customerPhone) {
  const { fullName, address, phone, quantity, deliveryZone, deliveryFee } = orderData;

  // Nombre de packs : toujours un entier >= 1 (même normalisation que saveConversion)
  const packs = Math.max(1, Math.trunc(Number(quantity)) || 1);
  const productPrice = packs * PACK_PRICE;

  // Frais de livraison : number|null déjà normalisé par orderDetector. Garder null tel
  // quel (expédition hors Abidjan) — PAS Number(null)=0 qui afficherait "GRATUITE".
  const fee = (typeof deliveryFee === 'number' && Number.isFinite(deliveryFee) && deliveryFee >= 0)
    ? Math.trunc(deliveryFee)
    : null;
  const cur = config.product.currency;
  const zoneLabel = (typeof deliveryZone === 'string' && deliveryZone.trim()) ? deliveryZone.trim() : '—';

  // Ligne livraison + total à encaisser
  let livraisonLine;
  let totalLine;
  if (fee === null) {
    // Hors Abidjan : expédition à la charge du client (montant non fixé ici)
    livraisonLine = `${escapeMarkdown(zoneLabel)} — expédition à la charge du client`;
    totalLine = `${productPrice.toLocaleString()} ${cur} + frais d'expédition`;
  } else if (fee === 0) {
    livraisonLine = `${escapeMarkdown(zoneLabel)} — GRATUITE`;
    totalLine = `*${productPrice.toLocaleString()} ${cur}*`;
  } else {
    livraisonLine = `${escapeMarkdown(zoneLabel)} — ${fee.toLocaleString()} ${cur}`;
    totalLine = `*${(productPrice + fee).toLocaleString()} ${cur}*`;
  }

  // Formater le message pour Telegram (Markdown) — champs client échappés
  const message = `🆕 *NOUVELLE COMMANDE BAOBAB*

👤 *Client:* ${escapeMarkdown(fullName)}
📞 *Téléphone:* ${escapeMarkdown(phone)}
💬 *WhatsApp:* ${escapeMarkdown(customerPhone)}

📍 *Adresse de livraison:*
${escapeMarkdown(address)}

📦 *Commande:*
${packs} × ${PACK_NAME} = ${productPrice.toLocaleString()} ${cur}

🚚 *Livraison:* ${livraisonLine}
💵 *Total à encaisser:* ${totalLine}

💰 *Paiement:* À la livraison (cash)

───────────────────
🤖 Agent: Kumba (IA)`;

  try {
    // Envoyer sur Telegram
    await sendTelegramMessage(message);

    console.log(`✅ Commande envoyée sur Telegram`);
    console.log(`📦 Client: ${fullName} | ${packs} pack(s) | produit ${productPrice} + livraison ${fee === null ? 'expédition' : fee} FCFA`);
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
