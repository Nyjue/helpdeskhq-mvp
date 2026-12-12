const app = require('./app');
const store = require('./store');

// Cloud Run injects PORT (defaults to 8080)
const PORT = process.env.PORT || 8080;

async function start() {
  // Load a few sample tickets so the demo isn't empty (only if there are no tickets yet)
  if (process.env.SEED_DATA !== 'false') {
    try {
      await store.seed();
    } catch (err) {
      console.error('Could not seed sample data:', err.message);
    }
  }

  app.listen(PORT, () => {
    console.log(`HelpDeskHQ running on port ${PORT} (storage: ${store.backendName})`);
  });
}

start();
