import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpError, imageUrl, int, orderCustomer, productFields, slugId } from './validate';

const falla = (fn: () => unknown) => assert.throws(fn, (e) => e instanceof HttpError && e.status === 400);

test('producto: exige los obligatorios en el alta y acepta cambios parciales', () => {
  falla(() => productFields({ name: 'Mate' }, false));
  assert.deepEqual(productFields({ price: 100 }, true).set, { price: 100 });
  falla(() => productFields({ price: -1 }, true));
  falla(() => productFields({ price: '100' }, true));
  falla(() => productFields({ stock: 1.5 }, true));
  falla(() => productFields({ _topKey: 'MATES' }, true));
});

test('ids, cantidades e imágenes: rechaza valores peligrosos', () => {
  for (const id of ['../x', 'A', { $ne: null }, '']) falla(() => slugId(id));
  for (const n of [0, 100, NaN, '3', null]) falla(() => int(n, 'La cantidad', 1, 99));
  for (const u of ['//evil.com/a.png', 'http://x.com/a.png', 'data:image/png;base64,AA']) falla(() => imageUrl(u));
  assert.equal(imageUrl('images/a.png'), '/images/a.png');
});

test('cliente: omite vacíos y valida el teléfono', () => {
  assert.deepEqual(orderCustomer({ name: ' Ana ', phone: '' }), { name: 'Ana' });
  falla(() => orderCustomer({ phone: '<script>' }));
});

test('oferta: el precio anterior tiene que ser mayor y la fecha no puede estar vencida', () => {
  falla(() => productFields({ price: 100, compareAtPrice: 100 }, true));
  falla(() => productFields({ price: 100, compareAtPrice: 150, saleEndsAt: '2020-01-01' }, true));
  falla(() => productFields({ price: 100, compareAtPrice: 150, saleEndsAt: 'mañana' }, true));
  assert.equal(productFields({ compareAtPrice: null }, true).unsetSale, true);
  assert.equal(productFields({ price: 100, compareAtPrice: 150, saleEndsAt: '2999-01-01' }, true).set.saleEndsAt, '2999-01-01T23:59:59-03:00');
});
