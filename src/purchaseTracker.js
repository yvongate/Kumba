import { trackPurchase } from './metaCapiClient.js';

/**
 * Script pour tracker manuellement un Purchase après livraison
 * Yvon doit exécuter ce script après avoir livré et reçu le paiement
 *
 * Usage: node src/purchaseTracker.js
 */

// Stocker les commandes en attente de livraison
// TODO: Remplacer par une vraie DB en production
const pendingOrders = new Map();

/**
 * Enregistrer une commande en attente
 * @param {string} customerPhone - Numéro du client
 * @param {object} orderData - Données de la commande
 * @param {string} ctwaClid - Click-to-WhatsApp ID (optionnel)
 */
export function registerPendingOrder(customerPhone, orderData, ctwaClid = null) {
  pendingOrders.set(customerPhone, {
    orderData,
    ctwaClid,
    registeredAt: new Date(),
  });

  console.log(`📋 Commande enregistrée pour suivi: ${customerPhone}`);
}

/**
 * Confirmer un Purchase (après livraison et paiement)
 * @param {string} customerPhone - Numéro du client
 * @returns {Promise<void>}
 */
export async function confirmPurchase(customerPhone) {
  const order = pendingOrders.get(customerPhone);

  if (!order) {
    throw new Error(`Aucune commande trouvée pour ${customerPhone}`);
  }

  const { orderData, ctwaClid } = order;

  // Envoyer événement Purchase à Meta CAPI
  await trackPurchase(orderData, customerPhone, ctwaClid);

  // Supprimer de la liste d'attente
  pendingOrders.delete(customerPhone);

  console.log(`✅ Purchase confirmé pour ${customerPhone}`);
}

/**
 * Lister toutes les commandes en attente
 * @returns {Array}
 */
export function listPendingOrders() {
  const orders = [];

  for (const [phone, data] of pendingOrders) {
    orders.push({
      customerPhone: phone,
      customerName: data.orderData.fullName,
      quantity: data.orderData.quantity,
      registeredAt: data.registeredAt,
    });
  }

  return orders;
}

// Script CLI simple si exécuté directement
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('📊 GESTION DES PURCHASES');
  console.log('='.repeat(50));
  console.log('');
  console.log('Commandes en attente de livraison:');

  const pending = listPendingOrders();

  if (pending.length === 0) {
    console.log('   Aucune commande en attente');
  } else {
    pending.forEach((order, index) => {
      console.log(`${index + 1}. ${order.customerName} (${order.customerPhone})`);
      console.log(`   ${order.quantity} sachet(s) | Enregistré: ${order.registeredAt.toLocaleString('fr-FR')}`);
      console.log('');
    });
  }

  console.log('');
  console.log('Pour confirmer un Purchase après livraison:');
  console.log('   import { confirmPurchase } from "./src/purchaseTracker.js"');
  console.log('   await confirmPurchase("+225XXXXXXXXX")');
}
