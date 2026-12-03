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

describe('Crops endpoints', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('GET /api/v1/crops returns crop summary and list', async () => {
    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 1,
          crop_name: 'Wheat (Lokwan)',
          variety: 'Lokwan',
          area: '4 Vigha',
          planted_date: '2026-11-15',
          expected_harvest_date: '2027-03-10',
          status: 'growing',
          notes: 'First irrigation done',
          created_at: '2026-11-15T08:00:00Z',
        },
      ],
    ]);

    const res = await request(app)
      .get('/api/v1/crops')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({
      totalCrops: 1,
      activeCrops: 1,
      harvestedCrops: 0,
    });
    expect(res.body.data.crops[0].cropName).toBe('Wheat (Lokwan)');
    expect(res.body.data.crops[0].plantedDate).toBe('2026-11-15');
  });

  it('POST /api/v1/crops creates a crop record', async () => {
    mockExecute
      .mockResolvedValueOnce([{ insertId: 2 }])
      .mockResolvedValueOnce([
        [
          {
            id: 2,
            crop_name: 'Cotton',
            variety: 'BT',
            area: '3 Acre',
            planted_date: '2026-12-01',
            expected_harvest_date: null,
            status: 'planted',
            notes: '',
            created_at: '2026-12-01T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .post('/api/v1/crops')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Cotton',
        variety: 'BT',
        area: '3 Acre',
        plantedDate: '2026-12-01',
        status: 'planted',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.crop.cropName).toBe('Cotton');
    expect(res.body.data.crop.plantedDate).toBe('2026-12-01');
  });

  it('PATCH /api/v1/crops/:id/status updates crop status', async () => {
    mockExecute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .patch('/api/v1/crops/2/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'harvested' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('harvested');
  });

  it('DELETE /api/v1/crops/:id deletes a crop', async () => {
    mockExecute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .delete('/api/v1/crops/2')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(2);
  });
});
