const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const store = require('../src/store');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => server.close());

beforeEach(async () => store.reset());

async function request(path, options = {}) {
  const res = await fetch(baseUrl + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test('GET /api/health returns ok', async () => {
  const res = await request('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('POST /api/tickets creates an open ticket', async () => {
  const res = await request('/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Printer jammed', priority: 'high', requester: 'nbennett' }),
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.id, 1);
  assert.equal(res.body.status, 'open');
  assert.equal(res.body.priority, 'high');
});

test('POST /api/tickets rejects a missing title', async () => {
  const res = await request('/tickets', { method: 'POST', body: JSON.stringify({}) });
  assert.equal(res.status, 400);
  assert.ok(res.body.errors.includes('title is required'));
});

test('POST /api/tickets rejects an invalid priority', async () => {
  const res = await request('/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Test', priority: 'urgent' }),
  });
  assert.equal(res.status, 400);
});

test('GET /api/tickets lists newest first and filters by status', async () => {
  await store.create({ title: 'First' });
  await store.create({ title: 'Second' });
  await store.update(1, { status: 'closed' });

  const all = await request('/tickets');
  assert.deepEqual(all.body.map((t) => t.title), ['Second', 'First']);

  const closed = await request('/tickets?status=closed');
  assert.equal(closed.body.length, 1);
  assert.equal(closed.body[0].title, 'First');
});

test('PATCH /api/tickets/:id updates status', async () => {
  await store.create({ title: 'VPN down' });
  const res = await request('/tickets/1', { method: 'PATCH', body: JSON.stringify({ status: 'in-progress' }) });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'in-progress');
});

test('PATCH /api/tickets/:id rejects an invalid status', async () => {
  await store.create({ title: 'VPN down' });
  const res = await request('/tickets/1', { method: 'PATCH', body: JSON.stringify({ status: 'done' }) });
  assert.equal(res.status, 400);
});

test('DELETE /api/tickets/:id removes the ticket', async () => {
  await store.create({ title: 'Delete me' });
  const del = await request('/tickets/1', { method: 'DELETE' });
  assert.equal(del.status, 204);
  const get = await request('/tickets/1');
  assert.equal(get.status, 404);
});

test('unknown ticket returns 404', async () => {
  const res = await request('/tickets/999');
  assert.equal(res.status, 404);
});

test('POST /api/tickets accepts category and assignee', async () => {
  const res = await request('/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Laptop won\'t boot', category: 'hardware', assignee: 'nbennett' }),
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.category, 'hardware');
  assert.equal(res.body.assignee, 'nbennett');
  assert.equal(res.body.notes[0].text, 'Ticket created');
});

test('POST /api/tickets rejects an invalid category', async () => {
  const res = await request('/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Test', category: 'snacks' }),
  });
  assert.equal(res.status, 400);
});

test('status and assignee changes are recorded in the activity history', async () => {
  await store.create({ title: 'VPN down' });
  const res = await request('/tickets/1', {
    method: 'PATCH',
    body: JSON.stringify({ status: 'closed', assignee: 'mlee', updatedBy: 'mlee' }),
  });
  const texts = res.body.notes.map((n) => n.text);
  assert.ok(texts.includes('Status changed from Open to Closed'));
  assert.ok(texts.includes('Assigned to mlee'));
  assert.ok(res.body.closedAt, 'closedAt is set when closed');

  const reopened = await request('/tickets/1', { method: 'PATCH', body: JSON.stringify({ status: 'open' }) });
  assert.equal(reopened.body.closedAt, null);
});

test('POST /api/tickets/:id/notes adds a note', async () => {
  await store.create({ title: 'Printer jammed' });
  const res = await request('/tickets/1/notes', {
    method: 'POST',
    body: JSON.stringify({ text: 'Cleared the jam, testing now', author: 'nbennett' }),
  });
  assert.equal(res.status, 201);
  const last = res.body.notes.at(-1);
  assert.equal(last.text, 'Cleared the jam, testing now');
  assert.equal(last.author, 'nbennett');
});

test('POST /api/tickets/:id/notes validates input and ticket', async () => {
  await store.create({ title: 'Printer jammed' });
  assert.equal((await request('/tickets/1/notes', { method: 'POST', body: JSON.stringify({ text: '  ' }) })).status, 400);
  assert.equal((await request('/tickets/99/notes', { method: 'POST', body: JSON.stringify({ text: 'hi' }) })).status, 404);
});

test('GET /api/tickets supports search, filters and sorting', async () => {
  await store.create({ title: 'VPN keeps dropping', priority: 'low', category: 'network' });
  await store.create({ title: 'New laptop', priority: 'high', category: 'hardware', assignee: 'mlee' });
  await store.create({ title: 'Wi-Fi slow', description: 'vpn is fine though', priority: 'medium', category: 'network' });

  const search = await request('/tickets?q=VPN');
  assert.deepEqual(search.body.map((t) => t.id), [3, 1], 'searches title and description, case-insensitive');

  const byPriority = await request('/tickets?sort=priority');
  assert.deepEqual(byPriority.body.map((t) => t.priority), ['high', 'medium', 'low']);

  const network = await request('/tickets?category=network&sort=oldest');
  assert.deepEqual(network.body.map((t) => t.id), [1, 3]);

  const mine = await request('/tickets?assignee=mlee');
  assert.equal(mine.body.length, 1);

  const unassigned = await request('/tickets?assignee=');
  assert.equal(unassigned.body.length, 2);

  assert.equal((await request('/tickets?sort=random')).status, 400);
});

test('GET /api/tickets/stats summarizes tickets', async () => {
  await store.create({ title: 'A', priority: 'high' });
  await store.create({ title: 'B', priority: 'low', assignee: 'mlee' });
  await store.update(2, { status: 'closed' });

  const res = await request('/tickets/stats');
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 2);
  assert.equal(res.body.byStatus.closed, 1);
  assert.equal(res.body.openHighPriority, 1);
  assert.equal(res.body.unassigned, 1);
  assert.equal(typeof res.body.avgResolutionHours, 'number');
});

test('notes are typed so the UI can tell people notes from activity events', async () => {
  await store.create({ title: 'Printer jammed' });
  await store.update(1, { status: 'in-progress', updatedBy: 'mlee' });
  const t = await store.addNote(1, { text: 'On my way', author: 'mlee' });
  assert.deepEqual(t.notes.map((n) => n.type), ['event', 'event', 'note']);
});

test('malformed JSON returns 400, not a server error', async () => {
  const res = await fetch(baseUrl + '/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(res.status, 400);
});

test('repeated query params do not crash the list endpoint', async () => {
  await store.create({ title: 'VPN down' });
  const res = await request('/tickets?q=vpn&q=other');
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
});

test('non-string title gets a clear error message', async () => {
  const res = await request('/tickets', { method: 'POST', body: JSON.stringify({ title: 123 }) });
  assert.equal(res.status, 400);
  assert.ok(res.body.errors.includes('title must be text'));
});

test('unknown API routes return JSON 404', async () => {
  const res = await request('/nope');
  assert.equal(res.status, 404);
});
