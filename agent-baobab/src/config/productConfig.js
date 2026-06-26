/**
 * Source unique pour la config produit (products.json).
 * Évite de relire/parser le fichier dans plusieurs modules.
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const productsConfig = JSON.parse(
  readFileSync(join(__dirname, 'products.json'), 'utf-8')
);

export const product = productsConfig.products[0];
export const packPrice = product.price;
export const packName = product.name;
export const currency = productsConfig.currency;
export const promotion = productsConfig.promotion || {};
export const accompaniment = productsConfig.accompaniment || {};
export const delivery = productsConfig.delivery || {};

export default productsConfig;
