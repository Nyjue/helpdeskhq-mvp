// Ticket store: business logic on top of a storage backend.
// STORAGE=firestore uses Firestore, anything else uses memory.

const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES = ['open', 'in-progress', 'closed'];
const CATEGORIES = ['hardware', 'software', 'network', 'account', 'other'];
const STATUS_LABELS = { open: 'Open', 'in-progress': 'In progress', closed: 'Closed' };

const backend =
  process.env.STORAGE === 'firestore'
    ? require('./firestore').createFirestoreBackend()
    : require('./memory');

function now() {
  return new Date().toISOString();
}

const SORTS = ['newest', 'oldest', 'priority', 'updated'];
const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };

const sorters = {
  newest: (a, b) => b.id - a.id,
  oldest: (a, b) => a.id - b.id,
  priority: (a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || b.id - a.id,
  updated: (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''),
};

async function list({ status, priority, category, assignee, q, sort = 'newest' } = {}) {
  let result = await backend.all();
  if (status) result = result.filter((t) => t.status === status);
  if (priority) result = result.filter((t) => t.priority === priority);
  if (category) result = result.filter((t) => (t.category || 'other') === category);
  if (assignee !== undefined) {
    // assignee= (empty) means unassigned
    result = result.filter((t) => (t.assignee || '') === assignee);
  }
  if (q) {
    const needle = q.toLowerCase();
    result = result.filter((t) =>
      [t.title, t.description, t.requester, t.assignee, `#${t.id}`]
        .filter(Boolean)
        .some((field) => field.toLowerCase().includes(needle))
    );
  }
  return result.sort(sorters[sort] || sorters.newest);
}

async function stats() {
  const all = await backend.all();
  const count = (key, values) =>
    Object.fromEntries(values.map((v) => [v, all.filter((t) => (t[key] || 'other') === v).length]));

  const closed = all.filter((t) => t.status === 'closed' && t.closedAt);
  const avgHours = closed.length
    ? closed.reduce((sum, t) => sum + (new Date(t.closedAt) - new Date(t.createdAt)), 0) / closed.length / 36e5
    : null;

  return {
    total: all.length,
    byStatus: count('status', STATUSES),
    byPriority: count('priority', PRIORITIES),
    byCategory: count('category', CATEGORIES),
    openHighPriority: all.filter((t) => t.status !== 'closed' && t.priority === 'high').length,
    unassigned: all.filter((t) => t.status !== 'closed' && !t.assignee).length,
    avgResolutionHours: avgHours === null ? null : Math.round(avgHours * 10) / 10,
  };
}

async function get(id) {
  if (!Number.isInteger(Number(id))) return null;
  return backend.get(id);
}

// type 'event' = automatic activity entry, 'note' = something a person wrote
function note(text, author = 'system', type = 'event') {
  return { type, text, author, createdAt: now() };
}

async function create({
  title,
  description = '',
  priority = 'medium',
  category = 'other',
  requester = '',
  assignee = '',
}) {
  const ticket = {
    id: await backend.nextId(),
    title: title.trim(),
    description: description.trim(),
    priority,
    category,
    status: 'open',
    requester: requester.trim(),
    assignee: assignee.trim(),
    notes: [note('Ticket created')],
    createdAt: now(),
    updatedAt: now(),
    closedAt: null,
  };
  return backend.save(ticket);
}

async function update(id, changes) {
  const ticket = await get(id);
  if (!ticket) return null;
  const before = { ...ticket };
  const allowed = ['title', 'description', 'priority', 'category', 'status', 'requester', 'assignee'];
  for (const key of allowed) {
    if (changes[key] !== undefined) {
      ticket[key] = typeof changes[key] === 'string' ? changes[key].trim() : changes[key];
    }
  }

  // Keep an activity history of the changes help desk staff care about
  ticket.notes = ticket.notes || [];
  const actor = (changes.updatedBy || '').trim() || 'system';
  if (ticket.status !== before.status) {
    ticket.notes.push(note(`Status changed from ${STATUS_LABELS[before.status]} to ${STATUS_LABELS[ticket.status]}`, actor));
    ticket.closedAt = ticket.status === 'closed' ? now() : null;
  }
  if (ticket.assignee !== (before.assignee || '')) {
    ticket.notes.push(note(ticket.assignee ? `Assigned to ${ticket.assignee}` : 'Unassigned', actor));
  }
  if (ticket.priority !== before.priority) {
    ticket.notes.push(note(`Priority changed from ${before.priority} to ${ticket.priority}`, actor));
  }

  ticket.updatedAt = now();
  return backend.save(ticket);
}

async function addNote(id, { text, author = '' }) {
  const ticket = await get(id);
  if (!ticket) return null;
  ticket.notes = ticket.notes || [];
  ticket.notes.push(note(text.trim(), author.trim() || 'anonymous', 'note'));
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
  await create({ title: 'Cannot connect to VPN', description: 'GlobalProtect hangs on "connecting" since this morning.', priority: 'high', category: 'network', requester: 'jsmith' });
  await create({ title: 'Password reset request', description: 'Locked out after too many attempts.', priority: 'medium', category: 'account', requester: 'mlee' });
  await create({ title: 'Need second monitor', description: 'Requesting a second monitor for my desk.', priority: 'low', category: 'hardware', requester: 'tgarcia' });
  await create({ title: 'Outlook crashes on startup', description: 'Started after the latest Office update.', priority: 'medium', category: 'software', requester: 'akim' });
  await update(2, { status: 'in-progress', assignee: 'nbennett', updatedBy: 'nbennett' });
  await addNote(2, { text: 'Unlocked account in AD, waiting on user to confirm.', author: 'nbennett' });
}

module.exports = {
  PRIORITIES,
  STATUSES,
  CATEGORIES,
  SORTS,
  backendName: backend.name,
  list,
  stats,
  get,
  create,
  update,
  addNote,
  remove,
  reset,
  seed,
};
