import { sendWhatsAppMessage } from './whatsappClient.js';
import { config } from './config.js';

/**
 * Formater et envoyer une commande à Yvon sur WhatsApp
 * @param {object} orderData - Données de la commande
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
export async function forwardOrderToYvon(orderData, customerPhone) {
  const { fullName, address, phone, quantity } = orderData;

  // Calculer le prix total
  const totalPrice = quantity * config.product.price500g;

  // Formater le message pour Yvon
  const message = `NOUVELLE COMMANDE BAOBAB

Client: ${fullName}
Telephone: ${phone}
WhatsApp: ${customerPhone}

Adresse de livraison:
${address}

Commande:
${quantity} sachet(s) de 500g = ${totalPrice.toLocaleString()} ${config.product.currency}

Paiement: A la livraison (cash)

---
Agent: Kumba (IA)`;

  try {
    // Envoyer à Yvon
    await sendWhatsAppMessage(config.yvon.phoneNumber, message);

    console.log(`✅ Commande transférée à Yvon (${config.yvon.phoneNumber})`);
    console.log(`📦 Client: ${fullName} | ${quantity} sachet(s) | ${totalPrice} FCFA`);
  } catch (error) {
    console.error('❌ Erreur transfert commande à Yvon:', error.message);
    throw error;
  }
}

/**
 * Confirmer au client que sa commande est bien enregistrée
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
export async function confirmOrderToCustomer(customerPhone) {
  const confirmationMessage = `Votre commande est bien enregistrée. Yvon vous appellera demain pour confirmer l'heure de livraison. Merci !`;

  try {
    await sendWhatsAppMessage(customerPhone, confirmationMessage);
    console.log(`✅ Confirmation envoyée au client ${customerPhone}`);
  } catch (error) {
    console.error('❌ Erreur confirmation client:', error.message);
    // Non-bloquant, on continue
  }
}
