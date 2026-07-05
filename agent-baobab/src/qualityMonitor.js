import axios from 'axios';
import { config } from './config.js';
import { sendTelegramMessage } from './telegramClient.js';

/**
 * Surveillance de la note de qualité WhatsApp (l'alarme incendie du numéro).
 * La note se dégrade AVANT toute restriction/bannissement : GREEN → YELLOW → RED.
 * On vérifie 2x/jour et on alerte sur Telegram dès que ce n'est plus GREEN
 * (une seule alerte par changement d'état, pas de spam).
 */

const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000; // 12h
let lastKnownRating = null;

const RATING_LABELS = {
  GREEN: '🟢 GREEN (bonne)',
  YELLOW: '🟡 YELLOW (moyenne — attention)',
  RED: '🔴 RED (mauvaise — danger de restriction)',
  UNKNOWN: '⚪ UNKNOWN (pas encore évaluée)',
};

/**
 * Lire la note de qualité actuelle du numéro
 * @returns {Promise<string|null>} - GREEN | YELLOW | RED | UNKNOWN | null si erreur
 */
export async function getQualityRating() {
  try {
    const url = `https://graph.facebook.com/v21.0/${config.whatsapp.phoneNumberId}`;
    const res = await axios.get(url, {
      params: {
        fields: 'quality_rating,display_phone_number',
        access_token: config.whatsapp.accessToken,
      },
      timeout: 30000,
    });
    return res.data?.quality_rating || 'UNKNOWN';
  } catch (error) {
    console.error('⚠️ Impossible de lire la note qualité WhatsApp:', error.response?.data?.error?.message || error.message);
    return null;
  }
}

/**
 * Vérifier la note et alerter Telegram si dégradée ou changée
 */
async function checkQuality() {
  const rating = await getQualityRating();
  if (!rating) return; // erreur API, on réessaiera au prochain cycle

  const label = RATING_LABELS[rating] || rating;
  console.log(`📶 Qualité WhatsApp : ${label}`);

  // Alerte uniquement quand l'état CHANGE (évite le spam Telegram)
  if (rating !== lastKnownRating) {
    if (rating !== 'GREEN') {
      try {
        await sendTelegramMessage(
          `⚠️ *ALERTE QUALITÉ WHATSAPP*\n\n` +
          `La note du numéro est passée à : ${label}\n\n` +
          `Actions recommandées :\n` +
          `- Suspendre les relances marketing quelques jours\n` +
          `- Vérifier les derniers messages envoyés (spam ? contenu sensible ?)\n` +
          `- Ne relancer AUCUN client marqué inactif\n\n` +
          `Si la note passe RED, le numéro risque une restriction. Voir PLAN-CONTINUITE.md`
        );
      } catch (tgError) {
        console.error('⚠️ Alerte qualité non envoyée sur Telegram:', tgError.message);
      }
    } else if (lastKnownRating && lastKnownRating !== 'GREEN') {
      // Retour au vert après une dégradation → bonne nouvelle
      try {
        await sendTelegramMessage(`✅ Qualité WhatsApp revenue à ${label}. Tout va bien.`);
      } catch { /* non bloquant */ }
    }
    lastKnownRating = rating;
  }
}

/**
 * Démarrer la surveillance (appelé au démarrage du serveur)
 */
export function startQualityMonitoring() {
  if (!config.whatsapp.phoneNumberId || !config.whatsapp.accessToken) {
    console.log('📶 Surveillance qualité désactivée (config WhatsApp incomplète)');
    return;
  }
  // Premier contrôle 1 min après le démarrage (laisser le serveur se stabiliser)
  setTimeout(checkQuality, 60 * 1000);
  setInterval(checkQuality, CHECK_INTERVAL_MS);
  console.log('📶 Surveillance qualité WhatsApp activée (contrôle toutes les 12h)');
}
