import { test } from 'node:test';
import assert from 'node:assert';
import { packPrice, packName, currency, product, delivery } from '../src/config/productConfig.js';

test('productConfig — prix du pack valide', () => {
  assert.strictEqual(typeof packPrice, 'number');
  assert.ok(packPrice > 0, 'le prix doit être positif');
});

test('productConfig — champs essentiels présents', () => {
  assert.ok(packName, 'nom du pack requis');
  assert.ok(currency, 'devise requise');
  assert.ok(product.quantity >= 1, 'quantité >= 1');
  assert.ok(delivery.zone, 'zone de livraison requise');
});

test('productConfig — prix fidèle <= prix promo <= prix barré', () => {
  const promo = product.price;
  const fidele = product.recurringPrice || promo;
  const barre = product.originalPrice || promo;
  assert.ok(fidele <= promo, 'le prix fidèle doit être <= prix promo');
  assert.ok(promo <= barre, 'le prix promo doit être <= prix barré');
});
