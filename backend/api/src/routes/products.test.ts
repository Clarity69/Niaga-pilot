import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productPatch } from './products.js';

test('mengubah sebagian kolom tidak mengisi kolom lain dengan nilai bawaan', () => {
  assert.deepEqual(productPatch.parse({ is_active: true }), { is_active: true });
  assert.deepEqual(productPatch.parse({ price: 5000 }), { price: 5000 });
});

test('harga yang tidak masuk akal dan kolom stok ditolak', () => {
  assert.equal(productPatch.safeParse({ price: 1e15 }).success, false);
  assert.equal(productPatch.safeParse({ stock: 10 }).success, false);
});
