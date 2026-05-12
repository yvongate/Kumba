import { trackPurchase } from './metaCapiClient.js';
import prisma from './database/prismaClient.js';

/**
 * Script pour tracker manuellement un Purchase après livraison
 * Yvon doit exécuter ce script après avoir livré et reçu le paiement
 *
 * Usage: node src/purchaseTracker.js
 */

/**
 * Enregistrer une commande en attente
 * Note: Cette fonction ne fait rien car le InitiateCheckout est déjà sauvegardé en DB
 * avec deliveryStatus="pending" par défaut
 * @param {string} customerPhone - Numéro du client
 * @param {object} orderData - Données de la commande
 * @param {string} ctwaClid - Click-to-WhatsApp ID (optionnel)
 */
export function registerPendingOrder(customerPhone, orderData, ctwaClid = null) {
  // La commande est déjà enregistrée en DB via saveInitiateCheckout()
  // avec deliveryStatus="pending" par défaut
  console.log(`📋 Commande en attente de livraison: ${customerPhone} (déjà en DB)`);
}

/**
 * Confirmer un Purchase (après livraison et paiement)
 * @param {string} customerPhone - Numéro du client
 * @param {number} conversionId - ID de la conversion InitiateCheckout
 * @returns {Promise<void>}
 */
export async function confirmPurchase(customerPhone, conversionId) {
  // Récupérer la commande depuis la DB
  const order = await prisma.conversion.findUnique({
    where: { id: conversionId },
  });

  if (!order) {
    throw new Error(`Aucune commande trouvée avec l'ID ${conversionId}`);
  }

  if (order.eventName !== 'InitiateCheckout') {
    throw new Error(`La conversion ${conversionId} n'est pas un InitiateCheckout`);
  }

  if (order.deliveryStatus === 'delivered') {
    throw new Error(`Cette commande a déjà été livrée`);
  }

  // Préparer les données de commande pour Purchase
  const orderData = {
    fullName: order.customerName,
    address: order.deliveryAddress,
    phone: order.deliveryPhone || order.customerPhoneRaw,
    quantity: order.orderQuantity,
  };

  // Envoyer événement Purchase à Meta CAPI (si activé)
  // await trackPurchase(orderData, customerPhone, order.ctwaClid);

  // Marquer la commande comme livrée dans la DB
  await prisma.conversion.update({
    where: { id: conversionId },
    data: {
      deliveryStatus: 'delivered',
      deliveredAt: new Date(),
    },
  });

  console.log(`✅ Purchase confirmé pour ${customerPhone} (ID: ${conversionId})`);
}

/**
 * Lister toutes les commandes en attente de livraison
 * @returns {Promise<Array>}
 */
export async function listPendingOrders() {
  const orders = await prisma.conversion.findMany({
    where: {
      eventName: 'InitiateCheckout',
      deliveryStatus: 'pending',
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  return orders.map(order => ({
    id: order.id,
    customerPhone: order.customerPhoneRaw,
    customerName: order.customerName,
    quantity: order.orderQuantity,
    address: order.deliveryAddress,
    registeredAt: order.createdAt,
  }));
}

// Script CLI simple si exécuté directement
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('📊 GESTION DES PURCHASES');
  console.log('='.repeat(50));
  console.log('');
  console.log('Commandes en attente de livraison:');

  const pending = await listPendingOrders();

  if (pending.length === 0) {
    console.log('   Aucune commande en attente');
  } else {
    pending.forEach((order, index) => {
      console.log(`${index + 1}. ${order.customerName} (${order.customerPhone})`);
      console.log(`   ${order.quantity} sachet(s) | ID: ${order.id}`);
      console.log(`   ${order.address}`);
      console.log(`   Enregistré: ${order.registeredAt.toLocaleString('fr-FR')}`);
      console.log('');
    });
  }

  console.log('');
  console.log('Pour confirmer un Purchase après livraison:');
  console.log('   import { confirmPurchase } from "./src/purchaseTracker.js"');
  console.log('   await confirmPurchase("+225XXXXXXXXX", conversionId)');
}
