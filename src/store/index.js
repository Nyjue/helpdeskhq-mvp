// Ticket store: business logic on top of a storage backend.
// STORAGE=firestore uses Firestore, anything else uses memory.

const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES = ['open', 'in-progress', 'closed'];

const backend =
  process.env.STORAGE === 'firestore'
    ? require('./firestore').createFirestoreBackend()
    : require('./memory');

function now() {
  return new Date().toISOString();
}

async function list({ status } = {}) {
  let result = await backend.all();
  if (status) result = result.filter((t) => t.status === status);
  return result.sort((a, b) => b.id - a.id); // newest first
}

async function get(id) {
  if (!Number.isInteger(Number(id))) return null;
  return backend.get(id);
}

async function create({ title, description = '', priority = 'medium', requester = '' }) {
  const ticket = {
    id: await backend.nextId(),
    title: title.trim(),
    description: description.trim(),
    priority,
    status: 'open',
    requester: requester.trim(),
    createdAt: now(),
    updatedAt: now(),
  };
  return backend.save(ticket);
}

async function update(id, changes) {
  const ticket = await get(id);
  if (!ticket) return null;
  const allowed = ['title', 'description', 'priority', 'status', 'requester'];
  for (const key of allowed) {
    if (changes[key] !== undefined) {
      ticket[key] = typeof changes[key] === 'string' ? changes[key].trim() : changes[key];
    }
  }
  ticket.updatedAt = now();
  return backend.save(ticket);
}

async function remove(id) {
  if (!Number.isInteger(Number(id))) return false;
  return backend.delete(id);
}

async function reset() {
  return backend.clear();
}

async function seed() {
  if ((await backend.count()) > 0) return; // never overwrite real data
  await create({ title: 'Cannot connect to VPN', description: 'GlobalProtect hangs on "connecting" since this morning.', priority: 'high', requester: 'jsmith' });
  await create({ title: 'Password reset request', description: 'Locked out after too many attempts.', priority: 'medium', requester: 'mlee' });
  await create({ title: 'Need second monitor', description: 'Requesting a second monitor for my desk.', priority: 'low', requester: 'tgarcia' });
}

module.exports = {
  PRIORITIES,
  STATUSES,
  backendName: backend.name,
  list,
  get,
  create,
  update,
  remove,
  reset,
  seed,
};
