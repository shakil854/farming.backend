import { checkDbConnection } from '../config/db.js';
import { sendSuccess } from '../utils/ApiResponse.js';

export async function getHealth(_req, res) {
  let database = 'connected';
  try {
    await checkDbConnection();
  } catch {
    database = 'disconnected';
  }

  res.status(200).json(
    sendSuccess(
      {
        status: 'ok',
        database,
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
      'Service is healthy',
    ),
  );
}
