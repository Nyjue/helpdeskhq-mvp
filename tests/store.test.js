const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/store');

beforeEach(async () => store.reset());

test('uses the memory backend in tests', () => {
  assert.equal(store.backendName, 'memory');
});

test('create assigns incrementing ids and defaults', async () => {
  const a = await store.create({ title: '  First  ' });
  const b = await store.create({ title: 'Second', priority: 'high' });
  assert.equal(a.id, 1);
  assert.equal(b.id, 2);
  assert.equal(a.title, 'First', 'title is trimmed');
  assert.equal(a.priority, 'medium');
  assert.equal(a.status, 'open');
});

test('update only changes allowed fields', async () => {
  await store.create({ title: 'Ticket' });
  const updated = await store.update(1, { status: 'closed', id: 99, createdAt: 'hacked' });
  assert.equal(updated.status, 'closed');
  assert.equal(updated.id, 1);
  assert.notEqual(updated.createdAt, 'hacked');
});

test('returned tickets are copies, not live references', async () => {
  const t = await store.create({ title: 'Original' });
  t.title = 'Changed outside the store';
  assert.equal((await store.get(1)).title, 'Original');
});

test('update and remove return null/false for missing or invalid ids', async () => {
  assert.equal(await store.update(42, { status: 'closed' }), null);
  assert.equal(await store.remove(42), false);
  assert.equal(await store.get('abc'), null);
});

test('reset clears tickets and restarts ids', async () => {
  await store.create({ title: 'One' });
  await store.reset();
  assert.equal((await store.list()).length, 0);
  assert.equal((await store.create({ title: 'Two' })).id, 1);
});

test('seed loads sample tickets only when the store is empty', async () => {
  await store.seed();
  const count = (await store.list()).length;
  assert.ok(count >= 3);
  await store.seed();
  assert.equal((await store.list()).length, count, 'seeding twice does not duplicate');
});
