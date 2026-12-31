'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const search = require('./search.js');
const { rank, delivered } = require('./recommendations.js');

test('handles accents, numbers in product names, and compact units', () => {
  assert.deepEqual(search.parse('  Árbol  7   100ML '), { name: 'Árbol 7', ml: 100 });
  assert.equal(search.parse('Lago 75 ml').ml, 75);
});

test('keeps ambiguous searches intact', () => {
  for (const q of ['Kit Lago 50 ml', 'Lago tester 50 ml', 'Ámbar 50ml + 75 ml',
    'Ámbar 50ml 75 ml', 'Lago', '100 50 ml', 'Lago 077 ml', 'Lago 99 ml',
    'Lago original 50ml', 'Lago 1.1 100 ml', 'Lago 3 x 50 ml', 'Lago 100 ml set', null]) {
    assert.equal(search.parse(q), null, q);
  }
});

test('encodes ampersands and quotes multiword names in a relative path', async () => {
  const hit = await search.suggest('Flor & Sal 50ml', () => ({ hasProducts: true, size: '50 ml' }));
  const url = new URL(hit.path, 'https://example.com');
  assert.equal(url.pathname, '/search');
  assert.equal(url.searchParams.get('q'), '"Flor & Sal"');
  assert.equal(url.searchParams.get('filter.v.option.tamaño'), '50 ml');
  assert.equal(url.searchParams.get('type'), 'product');
});

test('keeps the original search if the grid is empty, the size was ignored or the request failed', async () => {
  for (const probe of [() => ({ hasProducts: false, size: '50 ml' }),
    () => ({ hasProducts: true, size: '90 ml' }), () => Promise.reject(new Error('offline'))]) {
    assert.equal(await search.suggest('Lago 50 ml', probe), null);
  }
});

test('a late response cannot resurrect a suggestion after the input was cleared', async () => {
  let resolve;
  const renders = [];
  const update = search.latest(() => new Promise(done => { resolve = done; }), r => renders.push(r));
  const old = update('Flor 50 ml');
  await update('');
  resolve({ hasProducts: true, size: '50 ml' });
  await old;
  assert.deepEqual(renders, [null]);
});

const policy = { freeAt: 250000, fee: 15000 };
const base = { id: 'alba', family: 'Floral', notes: ['Ámbar', 'Rosa'], audience: 'unisex',
  price: 250000, kind: 'retail', available: true };
const candidate = (changes = {}) => ({ ...base, id: 'lago', price: 210000, ...changes });
const matches = row => rank([row], [base], policy);

test('checks the delivered cost even when the product itself is cheaper', () => {
  assert.equal(delivered(250000, policy), 250000);
  assert.equal(delivered(249999, policy), 264999);
  assert.equal(matches(candidate({ price: 240000 })).length, 0);
  assert.equal(matches(candidate({ price: 235000 }))[0].saving, 0);
  assert.throws(() => delivered(125, { freeAt: 100, fee: -1 }), RangeError);
});

test('excludes the cart, testers, unavailable items, invalid prices and unrelated scents', () => {
  for (const changes of [{ id: 'alba' }, { kind: 'tester' }, { price: 0 }, { price: 260000 },
    { available: false }, { price: '15' }, { notes: ['N/A', 'cedro'], family: '' }]) {
    assert.deepEqual(matches(candidate(changes)), []);
  }
  assert.deepEqual(rank([candidate()], [], policy), []);
});

test('repeated notes and accents do not inflate the score', () => {
  const [hit] = matches(candidate({ notes: ['AMBAR', 'ámbar', 'sin datos'] }));
  assert.deepEqual(hit.shared, ['ambar']);
  assert.equal(hit.score, matches(candidate({ notes: ['ámbar'] }))[0].score);
});

test('chooses the strongest reference once, even for a repeated product', () => {
  const second = { ...base, id: 'rio', family: 'Woody', notes: ['Rosa'] };
  const hits = rank([candidate(), candidate()], [second, base], policy);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].reference, 'alba');
  assert.equal(hits[0].saving, 25000);
});

test('a saved item breaks a tie but cannot override a budget', () => {
  const rows = [candidate({ id: 'a' }), candidate({ id: 'b' }), candidate({ id: 'c', price: 290000 })];
  assert.deepEqual(rank(rows, [base], policy, ['b', 'c']).map(h => h.product.id), ['b', 'a']);
});

test('keeps numeric IDs stable in ties and recognizes mixed representations', () => {
  const ids = rows => rows.map(h => h.product.id);
  const products = [candidate({ id: 102 }), candidate({ id: 101 })];
  assert.deepEqual(ids(rank(products, [base], policy)), ['101', '102']);
  assert.deepEqual(ids(rank(products, [{ ...base, id: '101' }], policy)), ['102']);
  assert.deepEqual(ids(rank(products, [base], policy, [102])), ['102', '101']);
  assert.equal(rank([null, candidate({ id: '  ' })], [base], policy).length, 0);
});

test('normalizes delimited notes and never awards a match for missing values', () => {
  assert.deepEqual(matches(candidate({ notes: 'ámbar, Rosa;Ambar' }))[0].shared, ['ambar','rosa']);
  const missing = { ...base, family: 'n/a' };
  for (const notes of [null, 3, ['Cedar'], { invalid: true }]) {
    assert.deepEqual(rank([candidate({ notes, family: 'N/A' })], [missing], policy), []);
  }
  assert.deepEqual(matches(candidate({ notes: ['Cedar'] }))[0].shared, []);
});

test('accepts compact size and final punctuation, rejects packs and ranges', async () => {
  for (const q of ['Ámbar Norte100ml', 'Ámbar Norte 100 ml.', 'Ámbar Norte 100ml']) {
    assert.deepEqual(search.parse(q), { name: 'Ámbar Norte', ml: 100 });
  }
  for (const q of ['Alba 2x 50 ml', 'Alba 2x50 ml', 'Alba 50 - 100 ml', 'Alba 3×50 ml',
    'Alba 50-100 ml', 'Lago 0075ml', 'Alba 2 x 50 ml']) assert.equal(search.parse(q), null);
  assert.equal(await search.suggest('Alba100ml', () => ({hasProducts:false})), null);
});

test('1,736 combinations respect both budgets, including the free shipping boundary', () => {
  for (const price of [169000,219000,235000,240000,249999,250000,250001,260000]) {
    for (const ref of [190000,229999,249999,250000,250001,255000,275000]) {
      for (let fee = 0; fee <= 30000; fee += 1000) {
        const results = rank([candidate({price})], [{...base, price:ref}], {...policy, fee});
        const net = n => n + (n < policy.freeAt ? fee : 0);
        assert.equal(results.length === 1, price <= ref && net(price) <= net(ref));
      }
    }
  }
});
