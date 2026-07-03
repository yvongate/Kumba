/**
 * Script d'export CSV pour Meta Offline Conversions
 *
 * Usage: npm run export-csv
 *
 * Ce script:
 * 1. Lit toutes les conversions non exportees de la base de donnees
 * 2. Genere un fichier CSV compatible Meta Offline Conversions
 * 3. Marque les conversions comme exportees
 * 4. Sauvegarde le CSV dans le dossier exports/
 *
 * Ensuite tu upload manuellement le CSV dans Meta Events Manager:
 * https://business.facebook.com/events_manager
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

/**
 * Generer le nom du fichier CSV avec la date
 * @returns {string}
 */
function generateFileName() {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
  const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-'); // HH-MM-SS
  return `conversions-${dateStr}_${timeStr}.csv`;
}

/**
 * Convertir les conversions en lignes CSV
 * @param {Array} conversions - Liste des conversions
 * @returns {string} - Contenu CSV
 */
function convertToCSV(conversions) {
  // En-tetes CSV (format Meta Offline Conversions)
  const headers = [
    'event_name',
    'event_time',
    'event_id',
    'ph',           // Phone (hashed)
    'fn',           // First name (hashed)
    'ln',           // Last name (hashed)
    'ct',           // City
    'country',
    'currency',
    'value',
    'content_name',
    'content_type',
    'content_ids',
    'num_items',
    'ctwa_clid',
  ];

  // Lignes de donnees
  const rows = conversions.map(conv => [
    conv.eventName,
    conv.eventTime,
    conv.eventId,
    conv.customerPhoneHash,
    conv.firstNameHash || '',
    conv.lastNameHash || '',
    conv.city || '',
    conv.country,
    conv.currency,
    conv.orderValue,
    conv.productName,
    conv.contentType,
    conv.contentId,
    conv.orderQuantity,
    conv.ctwaClid || '',
  ]);

  // Assembler le CSV
  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(escapeCSV).join(',')),
  ].join('\n');

  return csvContent;
}

/**
 * Echapper les valeurs CSV (guillemets doubles)
 * @param {any} value - Valeur a echapper
 * @returns {string}
 */
function escapeCSV(value) {
  if (value === null || value === undefined) {
    return '';
  }
  let str = String(value);
  // Neutraliser l'injection de formule tableur (=, +, -, @ en début de cellule)
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Fonction principale d'export
 */
async function exportCSV() {
  console.log('');
  console.log('='.repeat(60));
  console.log('  EXPORT CSV - META OFFLINE CONVERSIONS');
  console.log('='.repeat(60));
  console.log('');

  try {
    // 1. Recuperer les conversions non exportees
    const conversions = await prisma.conversion.findMany({
      where: {
        exportedAt: null,
      },
      orderBy: {
        eventTime: 'asc',
      },
    });

    console.log(`📊 Conversions trouvees: ${conversions.length}`);

    if (conversions.length === 0) {
      console.log('');
      console.log('✅ Aucune nouvelle conversion a exporter.');
      console.log('');

      // Afficher stats globales
      const stats = await getStats();
      displayStats(stats);
      return;
    }

    // 2. Generer le CSV
    const csvContent = convertToCSV(conversions);
    const fileName = generateFileName();
    const exportsDir = path.join(__dirname, '..', 'exports');
    const filePath = path.join(exportsDir, fileName);

    // Creer le dossier exports si necessaire
    if (!fs.existsSync(exportsDir)) {
      fs.mkdirSync(exportsDir, { recursive: true });
    }

    // 3. Sauvegarder le fichier
    fs.writeFileSync(filePath, csvContent, 'utf-8');
    console.log(`📁 Fichier CSV cree: exports/${fileName}`);

    // 4. Marquer comme exportees
    const ids = conversions.map(c => c.id);
    await prisma.conversion.updateMany({
      where: {
        id: { in: ids },
      },
      data: {
        exportedAt: new Date(),
      },
    });
    console.log(`✅ ${conversions.length} conversion(s) marquee(s) comme exportee(s)`);

    // 5. Afficher resume
    console.log('');
    console.log('─'.repeat(60));
    console.log('  RESUME DE L\'EXPORT');
    console.log('─'.repeat(60));
    console.log('');

    // Grouper par type d'evenement
    const checkouts = conversions.filter(c => c.eventName === 'InitiateCheckout');
    const purchases = conversions.filter(c => c.eventName === 'Purchase');

    console.log(`  InitiateCheckout: ${checkouts.length}`);
    console.log(`  Purchase:         ${purchases.length}`);
    console.log('');

    // Calculer valeur totale
    const totalValue = conversions.reduce((sum, c) => sum + c.orderValue, 0);
    console.log(`  Valeur totale:    ${totalValue.toLocaleString()} FCFA`);
    console.log('');

    // Afficher stats globales
    const stats = await getStats();
    displayStats(stats);

    // Instructions
    console.log('');
    console.log('─'.repeat(60));
    console.log('  PROCHAINE ETAPE');
    console.log('─'.repeat(60));
    console.log('');
    console.log('  1. Va sur https://business.facebook.com/events_manager');
    console.log('  2. Selectionne ton Dataset');
    console.log('  3. Clique "Upload Offline Events"');
    console.log(`  4. Upload le fichier: exports/${fileName}`);
    console.log('');

  } catch (error) {
    console.error('❌ Erreur export CSV:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Recuperer les statistiques globales
 * @returns {Promise<object>}
 */
async function getStats() {
  const [total, unexported, sentToCapi, checkouts, purchases] = await Promise.all([
    prisma.conversion.count(),
    prisma.conversion.count({ where: { exportedAt: null } }),
    prisma.conversion.count({ where: { sentToCapiAt: { not: null } } }),
    prisma.conversion.count({ where: { eventName: 'InitiateCheckout' } }),
    prisma.conversion.count({ where: { eventName: 'Purchase' } }),
  ]);

  return {
    total,
    unexported,
    exported: total - unexported,
    sentToCapi,
    checkouts,
    purchases,
  };
}

/**
 * Afficher les statistiques
 * @param {object} stats
 */
function displayStats(stats) {
  console.log('');
  console.log('─'.repeat(60));
  console.log('  STATISTIQUES GLOBALES');
  console.log('─'.repeat(60));
  console.log('');
  console.log(`  Total conversions:     ${stats.total}`);
  console.log(`  - InitiateCheckout:    ${stats.checkouts}`);
  console.log(`  - Purchase:            ${stats.purchases}`);
  console.log('');
  console.log(`  Exportees (CSV):       ${stats.exported}`);
  console.log(`  En attente export:     ${stats.unexported}`);
  console.log(`  Envoyees CAPI direct:  ${stats.sentToCapi}`);
  console.log('');
}

// Executer
exportCSV();
