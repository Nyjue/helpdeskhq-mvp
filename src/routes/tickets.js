const express = require('express');
const store = require('../store');

const router = express.Router();

function validate(body, { partial = false } = {}) {
  const errors = [];
  if (!partial || body.title !== undefined) {
    if (body.title !== undefined && typeof body.title !== 'string') {
      errors.push('title must be text');
    } else if (typeof body.title !== 'string' || body.title.trim() === '') {
      errors.push('title is required');
    } else if (body.title.length > 120) {
      errors.push('title must be 120 characters or less');
    }
  }
  if (body.priority !== undefined && !store.PRIORITIES.includes(body.priority)) {
    errors.push(`priority must be one of: ${store.PRIORITIES.join(', ')}`);
  }
  if (body.status !== undefined && !store.STATUSES.includes(body.status)) {
    errors.push(`status must be one of: ${store.STATUSES.join(', ')}`);
  }
  if (body.category !== undefined && !store.CATEGORIES.includes(body.category)) {
    errors.push(`category must be one of: ${store.CATEGORIES.join(', ')}`);
  }
  for (const field of ['description', 'requester', 'assignee', 'updatedBy']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      errors.push(`${field} must be a string`);
    }
  }
  return errors;
}

// Express 4 doesn't catch errors from async handlers, so pass them to next()
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// GET /api/tickets?status=open&priority=high&category=network&assignee=nbennett&q=vpn&sort=priority
router.get('/', wrap(async (req, res) => {
  // ?q=a&q=b turns into an array in Express; only accept plain strings
  const pick = (v) => (Array.isArray(v) ? v[0] : v);
  const [status, priority, category, assignee, q, sort] = ['status', 'priority', 'category', 'assignee', 'q', 'sort'].map(
    (k) => (typeof pick(req.query[k]) === 'string' ? pick(req.query[k]) : undefined)
  );
  const checks = [
    ['status', status, store.STATUSES],
    ['priority', priority, store.PRIORITIES],
    ['category', category, store.CATEGORIES],
    ['sort', sort, store.SORTS],
  ];
  const errors = checks
    .filter(([, value, allowed]) => value && !allowed.includes(value))
    .map(([name, , allowed]) => `${name} must be one of: ${allowed.join(', ')}`);
  if (errors.length) return res.status(400).json({ errors });
  res.json(await store.list({ status, priority, category, assignee, q, sort }));
}));

// GET /api/tickets/stats  (must come before /:id)
router.get('/stats', wrap(async (req, res) => {
  res.json(await store.stats());
}));

// GET /api/tickets/:id
router.get('/:id', wrap(async (req, res) => {
  const ticket = await store.get(req.params.id);
  if (!ticket) return res.status(404).json({ errors: ['ticket not found'] });
  res.json(ticket);
}));

// POST /api/tickets
router.post('/', wrap(async (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ errors });
  res.status(201).json(await store.create(req.body));
}));

// PATCH /api/tickets/:id
router.patch('/:id', wrap(async (req, res) => {
  if (!(await store.get(req.params.id))) return res.status(404).json({ errors: ['ticket not found'] });
  const errors = validate(req.body || {}, { partial: true });
  if (errors.length) return res.status(400).json({ errors });
  res.json(await store.update(req.params.id, req.body));
}));

// POST /api/tickets/:id/notes
router.post('/:id/notes', wrap(async (req, res) => {
  const { text, author } = req.body || {};
  if (typeof text !== 'string' || text.trim() === '') {
    return res.status(400).json({ errors: ['text is required'] });
  }
  if (text.length > 1000) return res.status(400).json({ errors: ['text must be 1000 characters or less'] });
  if (author !== undefined && typeof author !== 'string') {
    return res.status(400).json({ errors: ['author must be a string'] });
  }
  const ticket = await store.addNote(req.params.id, { text, author });
  if (!ticket) return res.status(404).json({ errors: ['ticket not found'] });
  res.status(201).json(ticket);
}));

// DELETE /api/tickets/:id
router.delete('/:id', wrap(async (req, res) => {
  if (!(await store.remove(req.params.id))) return res.status(404).json({ errors: ['ticket not found'] });
  res.status(204).end();
}));

module.exports = router;
