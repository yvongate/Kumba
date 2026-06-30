/**
 * Upload des vidéos de témoignages vers WhatsApp → récupère les media IDs.
 *
 * Usage (paires cle=fichier) :
 *   node scripts/upload-testimonials.js <cle>=<fichier> [<cle>=<fichier> ...]
 * Exemple :
 *   node scripts/upload-testimonials.js honte_social=../videos-compressees/V3.mp4 emotion=../videos-compressees/V2.mp4
 *
 * Puis colle les `id` obtenus dans src/config/testimonialVideos.json
 * (nécessite un .env valide avec WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID)
 */
import { readFileSync } from 'fs';
import { uploadWhatsAppMedia } from '../src/whatsappClient.js';

const pairs = process.argv.slice(2);

if (pairs.length === 0 || !pairs.every((p) => p.includes('='))) {
  console.log('Usage : node scripts/upload-testimonials.js <cle>=<fichier> [<cle>=<fichier> ...]');
  process.exit(1);
}

const result = {};
for (const pair of pairs) {
  const idx = pair.indexOf('=');
  const key = pair.slice(0, idx);
  const file = pair.slice(idx + 1);
  try {
    const buffer = readFileSync(file);
    const mime = file.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4';
    const filename = file.split(/[\\/]/).pop();
    const id = await uploadWhatsAppMedia(buffer, mime, filename);
    console.log(`✅ ${key}  (${file})  ->  ${id}`);
    result[key] = id;
  } catch (e) {
    console.error(`❌ Échec ${key} (${file}) :`, e.message);
  }
}

console.log('\n--- IDs à coller dans testimonialVideos.json (champ "id" de chaque clé) ---');
console.log(JSON.stringify(result, null, 2));
