/**
 * Vidéos de témoignages ciblées.
 * Chaque clé = un témoignage avec une "identité" (à quel profil de client il parle).
 * Kumba envoie le BON témoignage selon la situation du client (pas tout d'un coup).
 * Remplir les `id` avec : node scripts/upload-testimonials.js <cle>=<fichier> ...
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(__dirname, 'testimonialVideos.json'), 'utf-8'));

/**
 * Récupérer un témoignage par sa clé (null si inconnu).
 * @param {string} key
 * @returns {{id:string, angle:string, desc:string}|null}
 */
export function getTestimonial(key) {
  return data[(key || '').toLowerCase().trim()] || null;
}

export default data;
