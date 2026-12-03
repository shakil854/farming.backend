import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockExecute = vi.fn();

vi.mock('../src/config/db.js', () => ({
  checkDbConnection: vi.fn().mockResolvedValue(true),
  pool: {
    execute: mockExecute,
    end: vi.fn().mockResolvedValue(undefined),
  },
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

describe('Chilli endpoints', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('GET /api/v1/chilli returns summary totals and entries', async () => {
    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 2,
          amount: '36000.00',
          rate: '25.50',
          bags: 140,
          entry_date: '2026-10-10',
          notes: '',
          created_at: '2026-10-10T10:00:00Z',
        },
        {
          id: 1,
          amount: '1400.00',
          rate: '50.00',
          bags: 3,
          entry_date: '2026-07-29',
          notes: '',
          created_at: '2026-07-29T10:00:00Z',
        },
      ],
    ]);

    const res = await request(app)
      .get('/api/v1/chilli')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({
      totalAmount: 37400,
      totalBags: 143,
      avgRate: 37.75,
      totalEntries: 2,
    });
    expect(res.body.data.entries).toHaveLength(2);
  });

  it('POST /api/v1/chilli creates a chilli entry', async () => {
    mockExecute
      .mockResolvedValueOnce([{ insertId: 3 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            amount: '30000.00',
            rate: '22.00',
            bags: 144,
            entry_date: '2026-11-24',
            notes: 'Lot 1',
            created_at: '2026-11-24T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .post('/api/v1/chilli')
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 30000,
        rate: 22,
        bags: 144,
        entryDate: '2026-11-24',
        notes: 'Lot 1',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.entry.amount).toBe(30000);
    expect(res.body.data.entry.rate).toBe(22);
    expect(res.body.data.entry.bags).toBe(144);
  });

  it('DELETE /api/v1/chilli/:id deletes a chilli entry', async () => {
    mockExecute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .delete('/api/v1/chilli/3')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(3);
  });

  it('PUT /api/v1/chilli/:id updates a chilli entry', async () => {
    mockExecute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            amount: '32000.00',
            rate: '24.00',
            bags: 150,
            entry_date: '2026-11-24',
            notes: 'Updated',
            created_at: '2026-11-24T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .put('/api/v1/chilli/3')
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 32000,
        rate: 24,
        bags: 150,
        entryDate: '2026-11-24',
        notes: 'Updated',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.entry.amount).toBe(32000);
    expect(res.body.data.entry.bags).toBe(150);
  });
});
