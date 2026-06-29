/**
 * Upload des vidéos de témoignages vers WhatsApp → récupère les media IDs.
 *
 * Usage :
 *   node scripts/upload-testimonials.js <angle> <video1.mp4> [video2.mp4 ...]
 * Exemple :
 *   node scripts/upload-testimonials.js digestion ./temoin1.mp4 ./temoin2.mp4 ./temoin3.mp4 ./temoin4.mp4
 *
 * Puis colle le résultat dans src/config/testimonialVideos.json
 * (nécessite un .env valide avec WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID)
 */
import { readFileSync } from 'fs';
import { uploadWhatsAppMedia } from '../src/whatsappClient.js';

const [, , angle, ...files] = process.argv;

if (!angle || files.length === 0) {
  console.log('Usage : node scripts/upload-testimonials.js <angle> <video1> [video2 ...]');
  process.exit(1);
}

const ids = [];
for (const file of files) {
  try {
    const buffer = readFileSync(file);
    const mime = file.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4';
    const filename = file.split(/[\\/]/).pop();
    const id = await uploadWhatsAppMedia(buffer, mime, filename);
    console.log(`✅ ${file}  ->  ${id}`);
    ids.push(id);
  } catch (e) {
    console.error(`❌ Échec ${file} :`, e.message);
  }
}

console.log('\n--- Colle ceci dans src/config/testimonialVideos.json ---');
console.log(JSON.stringify({ [angle]: ids }, null, 2));
