// In-memory storage backend. Used for local dev and tests.
// Data is lost when the process restarts.

let tickets = new Map();
let counter = 0;

module.exports = {
  name: 'memory',

  async all() {
    return [...tickets.values()].map((t) => structuredClone(t));
  },

  async get(id) {
    const t = tickets.get(Number(id));
    return t ? structuredClone(t) : null;
  },

  async nextId() {
    counter += 1;
    return counter;
  },

  async save(ticket) {
    tickets.set(ticket.id, structuredClone(ticket));
    return ticket;
  },

  async delete(id) {
    return tickets.delete(Number(id));
  },

  async count() {
    return tickets.size;
  },

  async clear() {
    tickets = new Map();
    counter = 0;
  },
};
