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

describe('Transactions endpoints', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('GET /api/v1/transactions returns summary totals and all entries', async () => {
    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 2,
          type: 'expense',
          title: 'Fertilizer',
          category: 'Fertilizer',
          amount: '1500.00',
          entry_date: '2026-12-01',
          created_at: '2026-12-01T10:00:00Z',
        },
        {
          id: 1,
          type: 'income',
          title: 'Wheat Sale',
          category: 'Crop Sale',
          amount: '5000.00',
          entry_date: '2026-12-01',
          created_at: '2026-12-01T09:00:00Z',
        },
      ],
    ]);

    const res = await request(app)
      .get('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({
      totalIncome: 5000,
      totalExpense: 1500,
      netTotal: 3500,
    });
    expect(res.body.data.entries).toHaveLength(2);
  });

  it('POST /api/v1/transactions creates a new entry', async () => {
    mockExecute
      .mockResolvedValueOnce([{ insertId: 3 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            type: 'expense',
            title: 'Seeds',
            category: 'Seeds',
            amount: '800.00',
            entry_date: '2026-12-01',
            created_at: '2026-12-01T11:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'expense',
        title: 'Seeds',
        category: 'Seeds',
        amount: 800,
        entryDate: '2026-12-01',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.entry.title).toBe('Seeds');
    expect(res.body.data.entry.amount).toBe(800);
  });

  it('DELETE /api/v1/transactions/:id removes an entry', async () => {
    mockExecute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .delete('/api/v1/transactions/3')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(3);
  });

  it('PUT /api/v1/transactions/:id updates an entry', async () => {
    mockExecute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            type: 'expense',
            title: 'Seeds Updated',
            category: 'Seeds',
            amount: '950.00',
            entry_date: '2026-12-01',
            created_at: '2026-12-01T11:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .put('/api/v1/transactions/3')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'expense',
        title: 'Seeds Updated',
        category: 'Seeds',
        amount: 950,
        entryDate: '2026-12-01',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.entry.title).toBe('Seeds Updated');
    expect(res.body.data.entry.amount).toBe(950);
  });
});
