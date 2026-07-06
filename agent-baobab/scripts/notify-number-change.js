/**
 * Envoi en masse du template "changement_numero" (catégorie Marketing, déjà
 * approuvé par Meta) à tous les clients qui ont déjà écrit à Kumba.
 *
 * À utiliser UNIQUEMENT le jour où le numéro principal doit être remplacé
 * (voir PLAN-CONTINUITE.md, étape 3.5). Le script lit WHATSAPP_PHONE_NUMBER_ID
 * + WHATSAPP_ACCESS_TOKEN depuis .env → assure-toi que .env pointe déjà vers
 * le NOUVEAU numéro avant de lancer (même règle que upload-testimonials.js).
 *
 * Sécurité : exclut les opt-out (isActive=false en base, + relecture du
 * dernier message au cas où le flag n'existe pas encore pour ce numéro).
 *
 * Usage :
 *   node scripts/notify-number-change.js --dry-run   (liste sans envoyer)
 *   node scripts/notify-number-change.js --send       (envoie réellement)
 */
import { PrismaClient } from '@prisma/client';
import { sendWhatsAppTemplate } from '../src/whatsappClient.js';

const prisma = new PrismaClient();

const TEMPLATE_NAME = 'changement_numero';
const LANGUAGE = 'fr';
const DELAY_MS = 400; // petite pause entre chaque envoi (éviter le throttling API)

// Mêmes patterns que webhookHandler.js / autoRelance.js
function isOptOut(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  if (/^stop$/.test(t)) return true;
  if (/arr[êe]te.*(m'?)?[ée]cri/.test(t)) return true;
  if (/ne (me|nous) (relancez|contactez|[ée]crivez) plus/.test(t)) return true;
  if (/laissez?[- ]moi tranquille/.test(t)) return true;
  return false;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes('--send');

  // 1) Tous les numéros ayant déjà écrit à Kumba, avec leur dernier message
  const lasts = await prisma.$queryRaw`
    SELECT DISTINCT ON ("customerPhone") "customerPhone", content
    FROM "Conversation"
    WHERE role = 'user'
    ORDER BY "customerPhone", "createdAt" DESC
  `;

  // 2) Numéros marqués opt-out en base (isActive=false)
  const inactiveRows = await prisma.conversion.findMany({
    where: { isActive: false, customerPhoneRaw: { not: null } },
    select: { customerPhoneRaw: true },
    distinct: ['customerPhoneRaw'],
  });
  const inactiveSet = new Set(inactiveRows.map((r) => r.customerPhoneRaw));

  const toNotify = [];
  const skipped = [];
  for (const row of lasts) {
    const phone = row.customerPhone;
    if (inactiveSet.has(phone) || isOptOut(row.content)) {
      skipped.push(phone);
    } else {
      toNotify.push(phone);
    }
  }

  console.log(`📋 Clients trouvés      : ${lasts.length}`);
  console.log(`🚫 Exclus (opt-out)     : ${skipped.length}`);
  console.log(`📨 À notifier           : ${toNotify.length}`);
  console.log(`📄 Template             : ${TEMPLATE_NAME} (${LANGUAGE})`);

  if (dryRun) {
    console.log('\n--- DRY-RUN : aucun envoi. Numéros qui seraient notifiés : ---');
    console.log(toNotify.map((p) => p.slice(0, -4) + '****').join('\n'));
    console.log('\nRelance avec --send pour envoyer réellement.');
    return;
  }

  let sent = 0;
  let failed = 0;
  for (const phone of toNotify) {
    try {
      await sendWhatsAppTemplate(phone, TEMPLATE_NAME, LANGUAGE);
      sent++;
    } catch (e) {
      failed++;
      console.error(`❌ Échec envoi ${phone.slice(-4)} :`, e.response?.data || e.message);
    }
    await sleep(DELAY_MS);
  }

  console.log(`\n✅ Terminé : ${sent} envoyés, ${failed} échecs, ${skipped.length} exclus (opt-out).`);
}

main()
  .catch((e) => {
    console.error('❌ Erreur script:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
