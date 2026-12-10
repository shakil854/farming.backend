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

describe('Tractor endpoints', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('POST /api/v1/tractor creates a customer khata with optional payment reminder', async () => {
    mockExecute.mockResolvedValueOnce([{ insertId: 12 }]);

    const res = await request(app)
      .post('/api/v1/tractor')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Maheshbhai',
        mobile: '9876543212',
        notes: 'Arol field',
        reminderDate: '2026-12-15',
        reminderNote: 'Call for payment',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.account).toMatchObject({
      id: 12,
      name: 'Maheshbhai',
      reminderDate: '2026-12-15',
      reminderNote: 'Call for payment',
      totalWork: 0,
      totalPaid: 0,
      balance: 0,
    });
  });

  it('PUT /api/v1/tractor/:tractorId/reminder updates payment reminder', async () => {
    mockExecute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 12,
            name: 'Maheshbhai',
            mobile: '9876543212',
            notes: 'Arol field',
            reminder_date: '2026-12-10',
            reminder_note: 'Baki 1600 levana',
            created_at: '2026-12-01T10:00:00Z',
          },
        ],
      ])
      .mockResolvedValueOnce([[]]);

    const res = await request(app)
      .put('/api/v1/tractor/12/reminder')
      .set('Authorization', `Bearer ${token}`)
      .send({
        reminderDate: '2026-12-10',
        reminderNote: 'Baki 1600 levana',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.account).toMatchObject({
      id: 12,
      reminderDate: '2026-12-10',
      reminderNote: 'Baki 1600 levana',
    });
  });

  it('GET /api/v1/tractor/:tractorId/entries computes exact work, paid and balance', async () => {
    mockExecute
      .mockResolvedValueOnce([
        [
          {
            id: 12,
            name: 'Maheshbhai',
            mobile: '',
            notes: '',
            reminder_date: null,
            reminder_note: '',
          },
        ],
      ])
      .mockResolvedValueOnce([
        [
          {
            id: 2,
            tractor_id: 12,
            type: 'payment',
            amount: '600.00',
            entry_date: '2026-12-05',
            notes: 'Cash jama',
            created_at: '2026-12-05T11:00:00Z',
          },
          {
            id: 1,
            tractor_id: 12,
            type: 'work',
            amount: '1600.00',
            entry_date: '2026-12-01',
            notes: '2-કલાક રાપની આરોળમાં',
            created_at: '2026-12-01T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .get('/api/v1/tractor/12/entries')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({
      totalWork: 1600,
      totalPaid: 600,
      balance: 1000,
      entryCount: 2,
    });
  });
});

