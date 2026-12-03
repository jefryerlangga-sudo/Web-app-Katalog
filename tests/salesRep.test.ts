import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultSalesReps,
  normalizeWaNumber,
  rememberSalesCode,
  salesCodeFromLocation,
  shareLinks,
} from '../src/lib/salesRep.ts';
import { requestedTierFromPath } from '../src/lib/catalogKind.ts';

test('share links and local numbers', () => {
  assert.equal(normalizeWaNumber('081272448312'), '6281272448312');
  assert.equal(normalizeWaNumber('6281272448312'), '6281272448312');
  const reps = defaultSalesReps('0812000000');
  assert.equal(reps[0].code, 'jefry');
  assert.equal(reps[0].name, 'Jefry Erlangga');
  assert.equal(reps[0].waNumber, '62812000000');
  assert.equal(reps[1].code, 'ketut');
  assert.equal(reps[1].waNumber, '6281272448312');
  assert.deepEqual(shareLinks('ketut'), {
    home: 'https://portaltech-katalog.vercel.app/s/ketut',
    grosir: 'https://portaltech-katalog.vercel.app/s/ketut/grosir',
    eceran: 'https://portaltech-katalog.vercel.app/s/ketut/eceran',
  });
});

test('sales links keep the tier hint and the first code sticks', () => {
  assert.equal(salesCodeFromLocation('/s/ketut'), 'ketut');
  assert.equal(salesCodeFromLocation('/s/Ketut/grosir'), 'ketut');
  assert.equal(salesCodeFromLocation('/s/ketut/eceran'), 'ketut');
  assert.equal(salesCodeFromLocation('/', '?sales=ketut'), 'ketut');
  assert.equal(requestedTierFromPath('/s/ketut/grosir'), 'grosir');
  assert.equal(requestedTierFromPath('/s/ketut/eceran'), 'end_user');
  assert.equal(requestedTierFromPath('/s/ketut'), '');
  const store = new Map<string, string>();
  const memory = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: memory, configurable: true });
  assert.equal(rememberSalesCode('/s/ketut', ''), 'ketut');
  assert.equal(rememberSalesCode('/s/jefry', ''), 'ketut');
});
