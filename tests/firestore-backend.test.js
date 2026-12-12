// Tests the Firestore backend against a small in-memory fake of the
// Firestore client, so it runs in CI without a real database.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createFirestoreBackend } = require('../src/store/firestore');

function fakeFirestore() {
  const data = new Map(); // "collection/doc" -> object

  const docRef = (col, id) => ({
    key: `${col}/${id}`,
    async get() {
      const value = data.get(this.key);
      return { exists: value !== undefined, data: () => structuredClone(value) };
    },
    async set(value, opts = {}) {
      const prev = opts.merge ? data.get(this.key) || {} : {};
      data.set(this.key, structuredClone({ ...prev, ...value }));
    },
    async delete() {
      data.delete(this.key);
    },
  });

  const collection = (col) => ({
    doc: (id) => docRef(col, id),
    async get() {
      const docs = [...data.entries()]
        .filter(([k]) => k.startsWith(`${col}/`))
        .map(([, v]) => ({ data: () => structuredClone(v) }));
      return { docs };
    },
    count: () => ({
      async get() {
        const n = [...data.keys()].filter((k) => k.startsWith(`${col}/`)).length;
        return { data: () => ({ count: n }) };
      },
    }),
  });

  return {
    collection,
    async runTransaction(fn) {
      return fn({ get: (ref) => ref.get(), set: (ref, v, o) => ref.set(v, o) });
    },
  };
}

test('firestore backend saves, reads, counts and deletes tickets', async () => {
  const backend = createFirestoreBackend(fakeFirestore());
  assert.equal(await backend.count(), 0);

  const id = await backend.nextId();
  await backend.save({ id, title: 'Printer offline' });

  assert.equal((await backend.get(id)).title, 'Printer offline');
  assert.equal((await backend.all()).length, 1);
  assert.equal(await backend.count(), 1);

  assert.equal(await backend.delete(id), true);
  assert.equal(await backend.delete(id), false);
  assert.equal(await backend.get(id), null);
});

test('firestore backend hands out sequential ticket numbers', async () => {
  const backend = createFirestoreBackend(fakeFirestore());
  assert.equal(await backend.nextId(), 1);
  assert.equal(await backend.nextId(), 2);
  assert.equal(await backend.nextId(), 3);
});

test('firestore backend refuses to wipe production data', async () => {
  const backend = createFirestoreBackend(fakeFirestore());
  await assert.rejects(() => backend.clear());
});
