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

describe('Labour endpoints', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('POST /api/v1/labour creates a new labour account', async () => {
    mockExecute.mockResolvedValueOnce([{ insertId: 10 }]);

    const res = await request(app)
      .post('/api/v1/labour')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Sureshbhai', mobile: '9876543211', notes: 'Seasonal helper' });

    expect(res.status).toBe(201);
    expect(res.body.data.account).toMatchObject({
      id: 10,
      name: 'Sureshbhai',
      totalAvak: 0,
      totalUpad: 0,
      balance: 0,
    });
  });

  it('GET /api/v1/labour/:labourId/entries computes exact avak, upad and balance', async () => {
    mockExecute
      .mockResolvedValueOnce([[{ id: 10, name: 'Sureshbhai', mobile: '', notes: '' }]])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            labour_id: 10,
            type: 'upad',
            amount: '500.25',
            entry_date: '2026-12-01',
            notes: 'Advance cash',
            created_at: '2026-12-01T12:00:00Z',
          },
          {
            id: 2,
            labour_id: 10,
            type: 'upad',
            amount: '1200.50',
            entry_date: '2026-12-01',
            notes: 'Weekly payment',
            created_at: '2026-12-01T11:00:00Z',
          },
          {
            id: 1,
            labour_id: 10,
            type: 'avak',
            amount: '3000.75',
            entry_date: '2026-12-01',
            notes: '6 days work',
            created_at: '2026-12-01T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .get('/api/v1/labour/10/entries')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    // 3000.75 - (1200.50 + 500.25) = 1300.00
    expect(res.body.data.summary).toEqual({
      totalAvak: 3000.75,
      totalUpad: 1700.75,
      balance: 1300,
      entryCount: 3,
    });
    expect(res.body.data.entries).toHaveLength(3);
  });

  it('POST /api/v1/labour/:labourId/entries adds an upad entry', async () => {
    mockExecute
      .mockResolvedValueOnce([[{ id: 10 }]])
      .mockResolvedValueOnce([{ insertId: 4 }])
      .mockResolvedValueOnce([
        [
          {
            id: 4,
            labour_id: 10,
            type: 'upad',
            amount: '250.00',
            entry_date: '2026-12-01',
            notes: 'Tea & snacks advance',
            created_at: '2026-12-01T13:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .post('/api/v1/labour/10/entries')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'upad',
        amount: 250,
        entryDate: '2026-12-01',
        notes: 'Tea & snacks advance',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.entry.type).toBe('upad');
    expect(res.body.data.entry.amount).toBe(250);
  });

  it('DELETE /api/v1/labour/:labourId/entries/:entryId deletes an entry', async () => {
    mockExecute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .delete('/api/v1/labour/10/entries/4')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(4);
  });

  it('PUT /api/v1/labour/:labourId/entries/:entryId updates an entry', async () => {
    mockExecute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 4,
            labour_id: 10,
            type: 'upad',
            amount: '400.00',
            entry_date: '2026-12-01',
            notes: 'Updated advance',
            created_at: '2026-12-01T13:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .put('/api/v1/labour/10/entries/4')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'upad',
        amount: 400,
        entryDate: '2026-12-01',
        notes: 'Updated advance',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.entry.amount).toBe(400);
    expect(res.body.data.entry.notes).toBe('Updated advance');
  });
});
