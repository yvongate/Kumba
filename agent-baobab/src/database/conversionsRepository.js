import prisma from './prismaClient.js';
import crypto from 'crypto';
import { config } from '../config.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Prix du pack depuis products.json (source unique de vérité)
const __dirname = dirname(fileURLToPath(import.meta.url));
const productsConfig = JSON.parse(
  readFileSync(join(__dirname, '..', 'config', 'products.json'), 'utf-8')
);
const PACK_PRICE = productsConfig.products[0].price;

/**
 * Hash une valeur pour Meta CAPI (SHA256)
 * @param {string} value - Valeur a hasher
 * @returns {string|null} - Hash SHA256 ou null
 */
function hashValue(value) {
  if (!value) return null;
  return crypto.createHash('sha256').update(value.toLowerCase().trim()).digest('hex');
}

/**
 * Extraire la ville d'une adresse
 * @param {string} address - Adresse complete
 * @returns {string}
 */
function extractCityFromAddress(address) {
  if (!address) return 'abidjan';

  const addressLower = address.toLowerCase();

  const communes = [
    'cocody', 'plateau', 'marcory', 'yopougon', 'abobo',
    'adjame', 'treichville', 'koumassi', 'port-bouet', 'attecoube',
    'songon', 'bingerville', 'anyama',
  ];

  for (const commune of communes) {
    if (addressLower.includes(commune)) {
      return commune;
    }
  }

  return 'abidjan';
}

/**
 * Sauvegarder un evenement de conversion (InitiateCheckout ou Purchase)
 * @param {string} eventName - "InitiateCheckout" ou "Purchase"
 * @param {object} orderData - Donnees de la commande
 * @param {string} customerPhone - Numero du client WhatsApp
 * @param {string|null} ctwaClid - Click-to-WhatsApp ID (si pub Facebook)
 * @returns {Promise<object>} - Conversion sauvegardee
 */
export async function saveConversion(eventName, orderData, customerPhone, ctwaClid = null) {
  const { fullName, address, phone, quantity } = orderData;

  // Nombre de packs commandés (défaut: 1 pack)
  const packs = quantity && quantity > 0 ? quantity : 1;

  // Separer prenom et nom
  const nameParts = fullName.trim().split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  // Numéro CLIENT = son numéro WhatsApp (customerPhone = le "from").
  // C'est LUI qu'on envoie à Meta (CSV) et qui sert aux jointures (conversations, relances).
  // Le numéro de LIVRAISON tapé (phone) peut être celui d'un tiers qui réceptionne → deliveryPhone.
  const clientPhone = customerPhone || phone;

  // Timestamp et event ID
  const eventTime = Math.floor(Date.now() / 1000);
  const eventId = `${eventName}_${clientPhone}_${eventTime}`;

  // Valeur commande = nombre de packs × prix du pack (products.json)
  const orderValue = packs * PACK_PRICE;

  // Extraire ville
  const city = extractCityFromAddress(address);

  // Creer l'enregistrement
  const conversion = await prisma.conversion.create({
    data: {
      eventId,
      eventName,
      eventTime,
      customerPhoneHash: hashValue(clientPhone),
      customerPhoneRaw: clientPhone, // numéro WhatsApp du client (pour Meta + conversations)
      firstNameHash: hashValue(firstName),
      lastNameHash: hashValue(lastName),
      city,
      country: 'ci',
      // Donnees livraison (pour dashboard, livreur)
      customerName: fullName || null,
      deliveryAddress: address || null,
      deliveryPhone: phone || customerPhone || null, // numéro de livraison (peut être un tiers)
      orderValue,
      orderQuantity: packs,
      currency: 'XOF',
      productName: config.product.name,
      contentType: 'product',
      contentId: 'baobab_500g',
      ctwaClid,
    },
  });

  console.log(`💾 Conversion sauvegardee: ${eventName} (ID: ${conversion.id})`);
  return conversion;
}

/**
 * Sauvegarder un evenement InitiateCheckout
 * @param {object} orderData - Donnees de la commande
 * @param {string} customerPhone - Numero du client
 * @param {string|null} ctwaClid - Click-to-WhatsApp ID
 * @returns {Promise<object>}
 */
export async function saveInitiateCheckout(orderData, customerPhone, ctwaClid = null) {
  return saveConversion('InitiateCheckout', orderData, customerPhone, ctwaClid);
}

/**
 * Vérifier s'il existe déjà une commande récente NON livrée pour ce numéro.
 * Sert de dé-duplication fiable (survit au redémarrage du serveur, contrairement
 * à un cache mémoire) : évite de créer un doublon si la commande a déjà été détectée.
 * @param {string} customerPhone - Numéro du client (format raw)
 * @returns {Promise<boolean>}
 */
export async function hasRecentPendingOrder(customerPhone) {
  const since = new Date();
  since.setDate(since.getDate() - 14); // fenêtre de 14 jours

  const existing = await prisma.conversion.findFirst({
    where: {
      customerPhoneRaw: customerPhone,
      eventName: 'InitiateCheckout',
      deliveryStatus: 'pending',
      createdAt: { gte: since },
    },
  });

  return !!existing;
}

/**
 * Sauvegarder un evenement Purchase
 * @param {object} orderData - Donnees de la commande
 * @param {string} customerPhone - Numero du client
 * @param {string|null} ctwaClid - Click-to-WhatsApp ID
 * @returns {Promise<object>}
 */
export async function savePurchase(orderData, customerPhone, ctwaClid = null) {
  return saveConversion('Purchase', orderData, customerPhone, ctwaClid);
}

/**
 * Recuperer toutes les conversions non exportees (pour CSV)
 * @returns {Promise<Array>}
 */
export async function getUnexportedConversions() {
  return prisma.conversion.findMany({
    where: {
      exportedAt: null,
    },
    orderBy: {
      eventTime: 'asc',
    },
  });
}

/**
 * Marquer des conversions comme exportees
 * @param {Array<number>} ids - IDs des conversions
 * @returns {Promise<void>}
 */
export async function markAsExported(ids) {
  await prisma.conversion.updateMany({
    where: {
      id: { in: ids },
    },
    data: {
      exportedAt: new Date(),
    },
  });

  console.log(`✅ ${ids.length} conversion(s) marquee(s) comme exportee(s)`);
}

/**
 * Recuperer toutes les conversions (pour debug/stats)
 * @param {number} limit - Nombre max
 * @returns {Promise<Array>}
 */
export async function getAllConversions(limit = 100) {
  return prisma.conversion.findMany({
    take: limit,
    orderBy: {
      createdAt: 'desc',
    },
  });
}

/**
 * Trouver une commande en attente de Purchase (par numero de telephone)
 * @param {string} customerPhone - Numero du client
 * @returns {Promise<object|null>}
 */
export async function findPendingCheckout(customerPhone) {
  return prisma.conversion.findFirst({
    where: {
      customerPhoneRaw: customerPhone,
      eventName: 'InitiateCheckout',
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
}
