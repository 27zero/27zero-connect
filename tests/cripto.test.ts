import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
process.env.TOKEN_KEY = randomBytes(32).toString('base64');
const { cifrar, descifrar } = await import('../lib/cripto.js');

test('cifra y descifra tokens', () => {
  const c = cifrar('token-secreto')!;
  assert.notEqual(c, 'token-secreto');
  assert.equal(descifrar(c), 'token-secreto');
  assert.equal(cifrar(null), null);
});
test('un token alterado no se acepta', () => {
  const c = cifrar('abc')!.split('.');
  c[3] = Buffer.from('xyz').toString('base64');
  assert.throws(() => descifrar(c.join('.')));
});
