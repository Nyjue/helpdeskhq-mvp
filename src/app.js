const express = require('express');
const path = require('path');
const ticketRoutes = require('./routes/tickets');
const store = require('./store');

const app = express();

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health check used by Docker / Cloud Run to confirm the service is up
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'helpdeskhq',
    version: (process.env.APP_VERSION || 'dev').slice(0, 7),
    storage: store.backendName,
    time: new Date().toISOString(),
  });
});

app.use('/api/tickets', ticketRoutes);

// Fallback for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ errors: ['route not found'] });
});

// Errors thrown from route handlers (e.g. database down) end up here
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Bad JSON or oversized bodies are the client's fault, not ours
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ errors: ['request body is not valid JSON'] });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ errors: ['request body is too large'] });
  }
  console.error(err);
  res.status(500).json({ errors: ['something went wrong on our end'] });
});

module.exports = app;
