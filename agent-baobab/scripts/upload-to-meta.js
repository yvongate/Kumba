/**
 * Script d'upload automatique des conversions vers Meta Offline Events
 *
 * Usage: node scripts/upload-to-meta.js
 *
 * Ce script :
 * 1. Crée un Offline Event Set si n'existe pas
 * 2. Récupère les conversions non envoyées depuis la DB
 * 3. Upload les événements vers Meta
 * 4. Marque comme envoyés en DB
 */

import axios from 'axios';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

// Configuration Meta
const META_API_VERSION = 'v21.0';
const META_BASE_URL = `https://graph.facebook.com/${META_API_VERSION}`;

// Variables d'environnement requises
const BUSINESS_ID = process.env.META_BUSINESS_ID;
const ACCESS_TOKEN = process.env.META_MARKETING_ACCESS_TOKEN || process.env.META_CAPI_ACCESS_TOKEN;
const OFFLINE_EVENT_SET_NAME = 'Kumba_Orders';

// Stocker l'ID de l'Event Set une fois créé
let offlineEventSetId = process.env.META_OFFLINE_EVENT_SET_ID || null;

/**
 * Vérifier la configuration
 */
function checkConfig() {
  const missing = [];

  if (!BUSINESS_ID) missing.push('META_BUSINESS_ID');
  if (!ACCESS_TOKEN) missing.push('META_MARKETING_ACCESS_TOKEN ou META_CAPI_ACCESS_TOKEN');

  if (missing.length > 0) {
    console.error('❌ Configuration manquante :');
    missing.forEach(v => console.error(`   - ${v}`));
    console.log('\n📋 Ajoute ces variables dans ton fichier .env');
    process.exit(1);
  }

  console.log('✅ Configuration OK');
}

/**
 * Créer un Offline Event Set (si n'existe pas)
 */
async function getOrCreateOfflineEventSet() {
  // Si on a déjà l'ID en env, l'utiliser
  if (offlineEventSetId) {
    console.log(`📋 Utilisation de l'Event Set existant (ID: ${offlineEventSetId})`);
    return offlineEventSetId;
  }

  console.log('🔍 Recherche d\'un Event Set existant...');

  try {
    // Chercher si un Event Set existe déjà
    const listUrl = `${META_BASE_URL}/${BUSINESS_ID}/offline_conversion_data_sets`;
    const listResponse = await axios.get(listUrl, {
      params: {
        access_token: ACCESS_TOKEN,
        fields: 'id,name',
      },
      timeout: 30000,
    });

    const existingSet = listResponse.data.data?.find(
      set => set.name === OFFLINE_EVENT_SET_NAME
    );

    if (existingSet) {
      offlineEventSetId = existingSet.id;
      console.log(`✅ Event Set trouvé : "${OFFLINE_EVENT_SET_NAME}" (ID: ${offlineEventSetId})`);
      console.log(`\n💡 Astuce : Ajoute cette ligne dans ton .env pour accélérer :`);
      console.log(`   META_OFFLINE_EVENT_SET_ID=${offlineEventSetId}\n`);
      return offlineEventSetId;
    }

    // Créer un nouvel Event Set
    console.log(`📤 Création de l'Event Set "${OFFLINE_EVENT_SET_NAME}"...`);

    const createUrl = `${META_BASE_URL}/${BUSINESS_ID}/offline_conversion_data_sets`;
    const createResponse = await axios.post(createUrl, null, {
      params: {
        access_token: ACCESS_TOKEN,
        name: OFFLINE_EVENT_SET_NAME,
        description: 'Conversions Kumba Baobab - WhatsApp Sales',
      },
      timeout: 30000,
    });

    offlineEventSetId = createResponse.data.id;
    console.log(`✅ Event Set créé : "${OFFLINE_EVENT_SET_NAME}" (ID: ${offlineEventSetId})`);
    console.log(`\n💡 Astuce : Ajoute cette ligne dans ton .env :`);
    console.log(`   META_OFFLINE_EVENT_SET_ID=${offlineEventSetId}\n`);

    return offlineEventSetId;

  } catch (error) {
    console.error('❌ Erreur création/recherche Event Set:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Récupérer les conversions non envoyées depuis la DB
 */
async function getPendingConversions() {
  console.log('📋 Lecture des conversions en attente...');

  const conversions = await prisma.conversion.findMany({
    where: {
      sentToCapiAt: null, // Pas encore envoyé
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  if (conversions.length === 0) {
    console.log('   ℹ️  Aucune conversion en attente');
    return [];
  }

  const initiateCheckouts = conversions.filter(c => c.eventName === 'InitiateCheckout').length;
  const purchases = conversions.filter(c => c.eventName === 'Purchase').length;

  console.log(`   ✅ ${conversions.length} conversion(s) trouvée(s)`);
  console.log(`      - ${initiateCheckouts} InitiateCheckout`);
  console.log(`      - ${purchases} Purchase`);

  return conversions;
}

/**
 * Formater les conversions pour l'API Meta
 */
function formatEventsForMeta(conversions) {
  return conversions.map(conv => ({
    match_keys: {
      phone: [conv.customerPhoneHash],
      fn: conv.firstNameHash ? [conv.firstNameHash] : undefined,
      ln: conv.lastNameHash ? [conv.lastNameHash] : undefined,
      ct: conv.city ? [conv.city.toLowerCase()] : undefined,
      country: [conv.country || 'ci'],
    },
    event_name: conv.eventName,
    event_time: conv.eventTime,
    event_id: conv.eventId,
    value: conv.orderValue,
    currency: conv.currency || 'XOF',
    custom_data: {
      content_type: conv.contentType || 'product',
      content_ids: [conv.contentId || 'baobab_500g'],
      num_items: conv.orderQuantity,
    },
  }));
}

/**
 * Upload les événements vers Meta
 */
async function uploadEventsToMeta(eventSetId, conversions) {
  const events = formatEventsForMeta(conversions);

  console.log(`\n⬆️  Upload de ${events.length} événement(s) vers Meta...`);

  const uploadTag = `Kumba_${new Date().toISOString().split('T')[0]}`;

  try {
    const url = `${META_BASE_URL}/${eventSetId}/events`;

    const response = await axios.post(url, null, {
      params: {
        access_token: ACCESS_TOKEN,
        upload_tag: uploadTag,
        data: JSON.stringify(events),
      },
      timeout: 60000,
    });

    const result = response.data;

    console.log('\n✅ RÉSULTAT DE L\'UPLOAD :');
    console.log(`   📥 Événements envoyés    : ${events.length}`);
    console.log(`   ✅ Reçus par Meta        : ${result.num_processed_entries || result.events_received || 'N/A'}`);

    if (result.warnings && result.warnings.length > 0) {
      console.log(`   ⚠️  Avertissements       : ${result.warnings.length}`);
      result.warnings.forEach((w, i) => {
        console.log(`      ${i + 1}. ${w.message || w}`);
      });
    }

    return {
      success: true,
      processed: result.num_processed_entries || events.length,
      response: result,
    };

  } catch (error) {
    const errorData = error.response?.data?.error || error.response?.data || error.message;
    console.error('\n❌ ERREUR UPLOAD :', errorData);

    if (error.response?.data?.error?.error_user_msg) {
      console.error('   Message:', error.response.data.error.error_user_msg);
    }

    return {
      success: false,
      error: errorData,
    };
  }
}

/**
 * Marquer les conversions comme envoyées en DB
 */
async function markAsSent(conversionIds) {
  console.log(`\n💾 Mise à jour de la base de données...`);

  await prisma.conversion.updateMany({
    where: {
      id: { in: conversionIds },
    },
    data: {
      sentToCapiAt: new Date(),
    },
  });

  console.log(`   ✅ ${conversionIds.length} conversion(s) marquée(s) comme envoyée(s)`);
}

/**
 * Afficher le lien vers Events Manager
 */
function showEventsManagerLink(eventSetId) {
  console.log('\n🔗 VOIR DANS META EVENTS MANAGER :');
  console.log(`   https://business.facebook.com/events_manager2/list/dataset/${eventSetId}/overview`);
  console.log('\n   Délai d\'apparition : 2-5 minutes');
}

/**
 * Fonction principale
 */
async function main() {
  console.log('');
  console.log('🚀 ═══════════════════════════════════════════════');
  console.log('   UPLOAD META OFFLINE EVENTS - Kumba Baobab');
  console.log('═══════════════════════════════════════════════════');
  console.log('');

  try {
    // 1. Vérifier la configuration
    checkConfig();

    // 2. Créer ou récupérer l'Offline Event Set
    const eventSetId = await getOrCreateOfflineEventSet();

    // 3. Récupérer les conversions en attente
    const conversions = await getPendingConversions();

    if (conversions.length === 0) {
      console.log('\n✅ Rien à uploader. À bientôt !');
      await prisma.$disconnect();
      return;
    }

    // 4. Upload vers Meta
    const result = await uploadEventsToMeta(eventSetId, conversions);

    if (result.success) {
      // 5. Marquer comme envoyées
      const ids = conversions.map(c => c.id);
      await markAsSent(ids);

      // 6. Afficher le lien
      showEventsManagerLink(eventSetId);

      console.log('\n✅ UPLOAD TERMINÉ AVEC SUCCÈS !');
      console.log('═══════════════════════════════════════════════════\n');
    } else {
      console.log('\n❌ UPLOAD ÉCHOUÉ - Vérifie les erreurs ci-dessus');
      console.log('═══════════════════════════════════════════════════\n');
      process.exit(1);
    }

  } catch (error) {
    console.error('\n❌ Erreur fatale:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Lancer le script
main();
