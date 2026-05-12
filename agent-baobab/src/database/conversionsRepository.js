import prisma from './prismaClient.js';
import crypto from 'crypto';
import { config } from '../config.js';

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

  // Separer prenom et nom
  const nameParts = fullName.trim().split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  // Timestamp et event ID
  const eventTime = Math.floor(Date.now() / 1000);
  const phoneForId = phone || customerPhone;
  const eventId = `${eventName}_${phoneForId}_${eventTime}`;

  // Calculer valeur commande
  const orderValue = quantity * config.product.price500g;

  // Extraire ville
  const city = extractCityFromAddress(address);

  // Creer l'enregistrement
  const conversion = await prisma.conversion.create({
    data: {
      eventId,
      eventName,
      eventTime,
      customerPhoneHash: hashValue(phone || customerPhone),
      customerPhoneRaw: phone || customerPhone,
      firstNameHash: hashValue(firstName),
      lastNameHash: hashValue(lastName),
      city,
      country: 'ci',
      // Donnees livraison (pour dashboard et relances IA)
      customerName: fullName || null,
      deliveryAddress: address || null,
      deliveryPhone: phone || customerPhone || null,
      orderValue,
      orderQuantity: quantity,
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
 * Marquer une conversion comme envoyee a CAPI (temps reel)
 * @param {number} id - ID de la conversion
 * @returns {Promise<void>}
 */
export async function markAsSentToCapi(id) {
  await prisma.conversion.update({
    where: { id },
    data: { sentToCapiAt: new Date() },
  });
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
 * Compter les conversions par statut
 * @returns {Promise<object>}
 */
export async function getConversionStats() {
  const [total, unexported, sentToCapi] = await Promise.all([
    prisma.conversion.count(),
    prisma.conversion.count({ where: { exportedAt: null } }),
    prisma.conversion.count({ where: { sentToCapiAt: { not: null } } }),
  ]);

  return {
    total,
    unexported,
    exported: total - unexported,
    sentToCapi,
  };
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
