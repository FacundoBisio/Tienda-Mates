import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { signToken, verifyToken } from './auth';

process.env.ADMIN_SECRET = 'secreto-de-prueba';
const HORA = 60 * 60 * 1000;

test('sesión: vale recién firmada y vence a las 8 horas', async () => {
  mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const token = await signToken();
  assert.equal(await verifyToken(token), true);
  mock.timers.tick(8 * HORA + 1);
  assert.equal(await verifyToken(token), false);
  mock.timers.reset();
});

test('sesión: rechaza tokens alterados, vacíos o firmados con otro secreto', async () => {
  const token = await signToken();
  const [fecha, firma] = token.split('.');
  assert.equal(await verifyToken(`${Number(fecha) + 1}.${firma}`), false);
  assert.equal(await verifyToken(`${fecha}.${'0'.repeat(firma.length)}`), false);
  for (const t of ['', '.', fecha, `${fecha}.`, 'a.b']) assert.equal(await verifyToken(t), false, t);
  process.env.ADMIN_SECRET = 'otro';
  assert.equal(await verifyToken(token), false);
});
