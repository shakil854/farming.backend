import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/db.js', () => ({
  checkDbConnection: vi.fn().mockResolvedValue(true),
  pool: { end: vi.fn().mockResolvedValue(undefined) },
}));

const { createApp } = await import('../src/app.js');

describe('Health endpoint', () => {
  const app = createApp();

  it('GET /api/v1/health returns 200 and service + database status', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });

  it('GET /api/v1/unknown returns 404 JSON error', async () => {
    const res = await request(app).get('/api/v1/unknown');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
