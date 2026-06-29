/**
 * Vidéos de témoignages par ANGLE de vente.
 * Chaque angle pointe vers une liste de media IDs WhatsApp (vidéos uploadées).
 * Remplir avec : node scripts/upload-testimonials.js <angle> <fichier1> <fichier2> ...
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(__dirname, 'testimonialVideos.json'), 'utf-8'));

/**
 * Récupérer les IDs vidéo d'un angle (tableau vide si angle inconnu/non rempli)
 * @param {string} angle
 * @returns {string[]}
 */
export function getAngleVideos(angle) {
  return data[(angle || '').toLowerCase().trim()] || [];
}

export default data;
