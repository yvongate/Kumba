import prisma from './prismaClient.js';
import crypto from 'crypto';
import { config } from '../config.js';
import { packPrice as PACK_PRICE } from '../config/productConfig.js';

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
  const { fullName, address, phone, quantity, deliveryZone, deliveryFee } = orderData;

  // Frais de livraison : orderData.deliveryFee est déjà normalisé (number|null) par
  // orderDetector. On garde null tel quel (expédition hors Abidjan) — surtout PAS Number(null)=0.
  const normalizedFee = (typeof deliveryFee === 'number' && Number.isFinite(deliveryFee) && deliveryFee >= 0)
    ? Math.trunc(deliveryFee)
    : null;

  // Nombre de packs commandés : toujours un entier >= 1 (Prisma exige un Int)
  const packs = Math.max(1, Math.trunc(Number(quantity)) || 1);

  // Separer prenom et nom (garde : le nom peut manquer si l'appelant n'a pas validé)
  const nameParts = (fullName || '').trim().split(' ');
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
      deliveryZone: (typeof deliveryZone === 'string' && deliveryZone.trim()) ? deliveryZone.trim() : null,
      deliveryFee: normalizedFee,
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
 * Une commande (quel que soit son statut) a-t-elle été enregistrée très récemment ?
 * Garde anti-doublon complémentaire de hasRecentPendingOrder : si la commande vient
 * d'être marquée livrée/annulée (test, livraison express), une simple réponse du
 * client ("ok", "merci") ne doit PAS re-déclencher la même commande depuis l'historique.
 * @param {string} customerPhone - Numéro WhatsApp du client
 * @returns {Promise<boolean>}
 */
export async function hasVeryRecentOrder(customerPhone) {
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000); // 48h

  const existing = await prisma.conversion.findFirst({
    where: {
      customerPhoneRaw: customerPhone,
      eventName: 'InitiateCheckout',
      createdAt: { gte: since },
    },
    select: { id: true },
  });

  return !!existing;
}

/**
 * Le client a-t-il été explicitement marqué INACTIF (toggle dashboard Clients
 * Livrés, ou opt-out) ? "Inactif" = "plus à suivre" : ni relance de prospection,
 * ni suivi conseiller. On regarde la commande la PLUS RÉCEMMENT mise à jour :
 * si le client recommande après avoir été marqué inactif, la nouvelle commande
 * est active par défaut et redevient prioritaire (il s'est réengagé).
 * @param {string} customerPhone - Numéro WhatsApp du client
 * @returns {Promise<boolean>}
 */
export async function isMarkedInactive(customerPhone) {
  const latest = await prisma.conversion.findFirst({
    where: { customerPhoneRaw: customerPhone },
    orderBy: { updatedAt: 'desc' },
    select: { isActive: true },
  });
  return latest ? !latest.isActive : false;
}

/**
 * Le client est-il en phase APRÈS-VENTE active ? (→ persona conseiller bien-être)
 * Vrai si le client a une commande LIVRÉE et est marqué ACTIF (toggle dashboard).
 * Sinon (prospect, ou repassé inactif) → persona Kumba (vendeuse).
 * @param {string} phone - Numéro WhatsApp du client
 * @returns {Promise<boolean>}
 */
export async function isPostSaleActiveClient(phone) {
  const row = await prisma.conversion.findFirst({
    where: { customerPhoneRaw: phone, deliveryStatus: 'delivered', isActive: true },
    select: { id: true },
  });
  return !!row;
}

/**
 * Marquer un client INACTIF (opt-out) : il ne veut plus être contacté.
 * Le retire de la liste des clients actifs du dashboard → plus AUCUNE relance
 * (manuelle ou template). Protège la note de qualité WhatsApp.
 * @param {string} customerPhone - Numéro WhatsApp du client
 * @returns {Promise<number>} - Nombre de lignes mises à jour
 */
export async function markClientInactive(customerPhone) {
  const result = await prisma.conversion.updateMany({
    where: { customerPhoneRaw: customerPhone },
    data: { isActive: false },
  });
  return result.count;
}

// (Fonctions retirées car inutilisées : savePurchase, getUnexportedConversions,
//  markAsExported, getAllConversions, findPendingCheckout)
