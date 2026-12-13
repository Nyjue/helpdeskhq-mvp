// Firestore storage backend. Used in production on Cloud Run so tickets
// survive restarts and redeploys. Credentials come from the Cloud Run
// service account automatically, so no keys are needed.

function createFirestoreBackend(db) {
  if (!db) {
    const { Firestore } = require('@google-cloud/firestore');
    db = new Firestore({ ignoreUndefinedProperties: true });
  }
  const tickets = db.collection('tickets');
  const counters = db.collection('meta').doc('counters');

  return {
    name: 'firestore',

    async all() {
      const snap = await tickets.get();
      return snap.docs.map((d) => d.data());
    },

    async get(id) {
      const doc = await tickets.doc(String(id)).get();
      return doc.exists ? doc.data() : null;
    },

    // Keeps ticket numbers short and readable (#1, #2, ...) instead of random ids
    async nextId() {
      return db.runTransaction(async (tx) => {
        const doc = await tx.get(counters);
        const next = (doc.exists ? doc.data().ticket || 0 : 0) + 1;
        tx.set(counters, { ticket: next }, { merge: true });
        return next;
      });
    },

    async save(ticket) {
      await tickets.doc(String(ticket.id)).set(ticket);
      return ticket;
    },

    async delete(id) {
      const ref = tickets.doc(String(id));
      const doc = await ref.get();
      if (!doc.exists) return false;
      await ref.delete();
      return true;
    },

    async count() {
      const snap = await tickets.count().get();
      return snap.data().count;
    },

    async clear() {
      throw new Error('clear() is disabled for Firestore');
    },
  };
}

module.exports = { createFirestoreBackend };
