import { createApp } from './app.js';
import { checkDbConnection, pool } from './config/db.js';
import { env } from './config/env.js';
import { ensureSchema } from './config/schema.js';

const app = createApp();

const server = app.listen(env.PORT, async () => {
  console.log(`Server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  try {
    await checkDbConnection();
    await ensureSchema();
    console.log(`MySQL connected (${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME})`);
  } catch (err) {
    console.warn(`MySQL not reachable yet: ${err.message}`);
  }
});

async function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    try {
      await pool.end();
    } finally {
      process.exit(0);
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
