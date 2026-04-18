import axios from 'axios';
import { config } from './config.js';
import crypto from 'crypto';

const META_CAPI_URL = `https://graph.facebook.com/v21.0/${config.meta.datasetId}/events`;

/**
 * Hasher une valeur pour Meta CAPI (SHA256)
 * @param {string} value - Valeur à hasher
 * @returns {string} - Hash SHA256
 */
function hashValue(value) {
  if (!value) return null;
  return crypto.createHash('sha256').update(value.toLowerCase().trim()).digest('hex');
}

/**
 * Envoyer un événement à Meta Conversions API
 * @param {string} eventName - Nom de l'événement (InitiateCheckout, Purchase)
 * @param {object} userData - Données utilisateur
 * @param {object} customData - Données personnalisées
 * @param {string} ctwaClid - Click-to-WhatsApp ID (optionnel)
 * @returns {Promise<object>}
 */
export async function sendMetaEvent(eventName, userData, customData = {}, ctwaClid = null) {
  const eventTime = Math.floor(Date.now() / 1000);
  const eventId = `${eventName}_${userData.phone}_${eventTime}`;

  // Construire les données utilisateur hashées (requises par Meta)
  const userDataHashed = {
    ph: hashValue(userData.phone), // Phone
    fn: hashValue(userData.firstName), // First name
    ln: hashValue(userData.lastName), // Last name
    ct: hashValue(userData.city), // City
    country: hashValue('ci'), // Côte d'Ivoire
  };

  // Construire l'événement
  const event = {
    event_name: eventName,
    event_time: eventTime,
    event_id: eventId,
    event_source_url: 'whatsapp://send', // Source WhatsApp
    action_source: 'chat', // WhatsApp = chat
    user_data: userDataHashed,
    custom_data: customData,
  };

  // Ajouter ctwa_clid si disponible (pour lier à la pub Facebook)
  if (ctwaClid) {
    event.user_data.ctwa_clid = ctwaClid;
  }

  const payload = {
    data: [event],
  };

  // Ajouter test_event_code si en développement
  if (config.app.env === 'development' && config.meta.testEventCode) {
    payload.test_event_code = config.meta.testEventCode;
  }

  try {
    const response = await axios.post(
      META_CAPI_URL,
      payload,
      {
        headers: {
          'Authorization': `Bearer ${config.meta.capiAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`✅ Événement Meta CAPI envoyé: ${eventName}`);
    console.log(`   Event ID: ${eventId}`);
    console.log(`   Reçu par Meta: ${response.data.events_received || 0} événement(s)`);

    return response.data;
  } catch (error) {
    console.error(`❌ Erreur envoi Meta CAPI (${eventName}):`, error.response?.data || error.message);
    throw error;
  }
}

/**
 * Envoyer un événement InitiateCheckout (client confirme commande)
 * @param {object} orderData - Données de la commande
 * @param {string} customerPhone - Numéro du client
 * @param {string} ctwaClid - Click-to-WhatsApp ID (optionnel)
 * @returns {Promise<object>}
 */
export async function trackInitiateCheckout(orderData, customerPhone, ctwaClid = null) {
  const { fullName, address, phone, quantity } = orderData;

  // Séparer prénom et nom (approximation)
  const nameParts = fullName.trim().split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  // Extraire la ville de l'adresse (approximation)
  const city = extractCityFromAddress(address);

  // Calculer la valeur
  const value = quantity * config.product.price500g;

  const userData = {
    phone: phone || customerPhone,
    firstName,
    lastName,
    city,
  };

  const customData = {
    currency: config.product.currency,
    value: value,
    content_name: config.product.name,
    content_type: 'product',
    content_ids: ['baobab_500g'],
    contents: [
      {
        id: 'baobab_500g',
        quantity: quantity,
        item_price: config.product.price500g,
      },
    ],
    num_items: quantity,
  };

  return await sendMetaEvent('InitiateCheckout', userData, customData, ctwaClid);
}

/**
 * Envoyer un événement Purchase (commande livrée et payée)
 * @param {object} orderData - Données de la commande
 * @param {string} customerPhone - Numéro du client
 * @param {string} ctwaClid - Click-to-WhatsApp ID (optionnel)
 * @returns {Promise<object>}
 */
export async function trackPurchase(orderData, customerPhone, ctwaClid = null) {
  const { fullName, address, phone, quantity } = orderData;

  const nameParts = fullName.trim().split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  const city = extractCityFromAddress(address);
  const value = quantity * config.product.price500g;

  const userData = {
    phone: phone || customerPhone,
    firstName,
    lastName,
    city,
  };

  const customData = {
    currency: config.product.currency,
    value: value,
    content_name: config.product.name,
    content_type: 'product',
    content_ids: ['baobab_500g'],
    contents: [
      {
        id: 'baobab_500g',
        quantity: quantity,
        item_price: config.product.price500g,
      },
    ],
    num_items: quantity,
  };

  return await sendMetaEvent('Purchase', userData, customData, ctwaClid);
}

/**
 * Extraire la ville d'une adresse (approximation simple)
 * @param {string} address - Adresse complète
 * @returns {string}
 */
function extractCityFromAddress(address) {
  if (!address) return 'Abidjan';

  const addressLower = address.toLowerCase();

  // Communes d'Abidjan
  const communes = [
    'cocody', 'plateau', 'marcory', 'yopougon', 'abobo',
    'adjamé', 'treichville', 'koumassi', 'port-bouët', 'attécoubé',
    'songon', 'bingerville', 'anyama',
  ];

  for (const commune of communes) {
    if (addressLower.includes(commune)) {
      return commune;
    }
  }

  // Par défaut
  return 'Abidjan';
}
