const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/store');

beforeEach(() => store.reset());

test('create assigns incrementing ids and defaults', () => {
  const a = store.create({ title: '  First  ' });
  const b = store.create({ title: 'Second', priority: 'high' });
  assert.equal(a.id, 1);
  assert.equal(b.id, 2);
  assert.equal(a.title, 'First', 'title is trimmed');
  assert.equal(a.priority, 'medium');
  assert.equal(a.status, 'open');
});

test('update only changes allowed fields', () => {
  store.create({ title: 'Ticket' });
  const updated = store.update(1, { status: 'closed', id: 99, createdAt: 'hacked' });
  assert.equal(updated.status, 'closed');
  assert.equal(updated.id, 1);
  assert.notEqual(updated.createdAt, 'hacked');
});

test('update and remove return null/false for missing tickets', () => {
  assert.equal(store.update(42, { status: 'closed' }), null);
  assert.equal(store.remove(42), false);
});

test('reset clears tickets and restarts ids', () => {
  store.create({ title: 'One' });
  store.reset();
  assert.equal(store.list().length, 0);
  assert.equal(store.create({ title: 'Two' }).id, 1);
});

test('seed loads sample tickets', () => {
  store.seed();
  assert.ok(store.list().length >= 3);
});
