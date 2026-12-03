import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/db.js', () => ({
  checkDbConnection: vi.fn().mockResolvedValue(true),
  pool: {
    execute: vi.fn(),
    end: vi.fn().mockResolvedValue(undefined),
  },
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

describe('Mandi prices endpoint', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('GET /api/v1/mandi/prices returns normalized daily mandi prices', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        updated_date: '2026-12-02T06:00:56Z',
        total: 7543,
        records: [
          {
            state: 'Gujarat',
            district: 'Rajkot',
            market: 'Rajkot APMC',
            commodity: 'Cotton',
            variety: 'Shankar-6',
            grade: 'FAQ',
            arrival_date: '02/12/2026',
            min_price: '6800',
            max_price: '7400',
            modal_price: '7150',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const res = await request(app)
      .get('/api/v1/mandi/prices?state=Gujarat')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.total).toBe(7543);
    expect(res.body.data.records[0]).toEqual({
      state: 'Gujarat',
      district: 'Rajkot',
      market: 'Rajkot APMC',
      commodity: 'Cotton',
      variety: 'Shankar-6',
      grade: 'FAQ',
      arrivalDate: '02/12/2026',
      minPrice: 6800,
      maxPrice: 7400,
      modalPrice: 7150,
    });
  });
});
