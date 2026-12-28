import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanImagePath, computeNewPrice, copyId, isShowable, mergeOrderLines, orderTotal, parseCsv, parseCsvBool, saleEndIso, saleEndText, saleEnded, saleInfo, stockAction, toCsv, waLink } from './pure';

test('stock: se descuenta una sola vez y se devuelve al cancelar', () => {
  assert.equal(stockAction(false, 'confirmado'), 'apply');
  assert.equal(stockAction(true, 'entregado'), null);
  assert.equal(stockAction(true, 'cancelado'), 'restore');
  assert.equal(stockAction(true, 'pendiente'), 'restore');
  assert.equal(stockAction(false, 'cancelado'), null);
});

test('precios: porcentaje, monto y redondeo', () => {
  assert.equal(computeNewPrice(1000, 'percent', 15, 0), 1150);
  assert.equal(computeNewPrice(1000, 'percent', -10, 0), 900);
  assert.equal(computeNewPrice(12345, 'percent', 10, 100), 13600);
  assert.equal(computeNewPrice(1000, 'amount', 250, 0), 1250);
  assert.equal(computeNewPrice(0.1, 'amount', 0.2, 0), 0.3);
});

test('pedido: total sin errores de decimales y líneas repetidas unidas', () => {
  assert.equal(orderTotal([{ price: 0.1, quantity: 3 }, { price: 1000, quantity: 2 }]), 2000.3);
  assert.deepEqual(mergeOrderLines([{ id: 'a', quantity: 60 }, { id: 'b', quantity: 1 }, { id: 'a', quantity: 60, price: 5 }]), [
    { id: 'a', quantity: 99, price: 5 },
    { id: 'b', quantity: 1 },
  ]);
});

test('CSV: ida y vuelta con comas, comillas y saltos de línea', () => {
  const filas = [['id', 'name'], ['a', 'Mate "imperial", grande'], ['b', 'dos\nlíneas']];
  assert.deepEqual(parseCsv('\ufeff' + toCsv(filas)).map((r) => r.cells), filas);
  assert.equal(parseCsv('a,b\n\n1,2\n')[1].line, 3);
  assert.equal(parseCsvBool('Sí'), true);
  assert.equal(parseCsvBool(''), false);
  assert.equal(parseCsvBool('quizás'), null);
});

test('WhatsApp: todas las formas de escribir un celular dan el mismo link', () => {
  for (const t of ['351 555-1234', '0351 15 555 1234', '+54 9 351 555 1234', '54 351 555 1234']) {
    assert.equal(waLink(t), 'https://wa.me/5493515551234', t);
  }
});

test('productos: copia, imagen de Windows y visibilidad en la home', () => {
  assert.equal(copyId('mate', 1), 'mate-copia');
  assert.ok(copyId('x'.repeat(80), 12).length <= 80);
  assert.equal(cleanImagePath('C:\\Users\\f\\public\\images\\mates\\a.png'), '/images/mates/a.png');
  assert.equal(cleanImagePath('https://x.com/a.png'), 'https://x.com/a.png');
  assert.equal(isShowable({ stock: 0 }), false);
  assert.equal(isShowable({ stock: 2, hidden: true }), false);
});

test('oferta: descuento y fin del día en hora argentina', () => {
  assert.equal(saleInfo({ price: 100 }), null);
  assert.equal(saleInfo({ price: 100, compareAtPrice: 90 }), null);
  assert.equal(saleInfo({ price: 75, compareAtPrice: 100 })?.pct, 25);
  const fin = saleEndIso('2026-12-06');
  assert.equal(saleEndText(fin), 'Hasta el dom 6/12');
  assert.equal(saleEnded(fin, Date.parse('2026-12-07T02:00:00Z')), false); // 23:00 del 6 en Argentina
  assert.equal(saleEnded(fin, Date.parse('2026-12-07T03:00:00Z')), true);
});
