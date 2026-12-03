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

function formatOffsetDate(daysFromToday) {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromToday);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

describe('Crop Reminders endpoints', () => {
  const app = createApp();
  const token = jwt.sign({ sub: 1, name: 'Ramesh', mobile: '9876543210' }, env.JWT_SECRET);

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('GET /api/v1/reminders returns upcomingAlerts for reminders due within 2 days', async () => {
    const dueIn2Days = formatOffsetDate(2);
    const dueIn5Days = formatOffsetDate(5);

    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 1,
          crop_name: 'Chilli',
          task_type: 'watering',
          due_date: dueIn2Days,
          notes: 'Drip watering',
          is_done: 0,
          created_at: '2026-12-02T10:00:00Z',
        },
        {
          id: 2,
          crop_name: 'Wheat',
          task_type: 'fertilizer',
          due_date: dueIn5Days,
          notes: 'Urea dose',
          is_done: 0,
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
    ]);

    const res = await request(app)
      .get('/api/v1/reminders')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.reminders).toHaveLength(2);
    expect(res.body.data.upcomingAlerts).toHaveLength(1);
    expect(res.body.data.upcomingAlerts[0].cropName).toBe('Chilli');
    expect(res.body.data.upcomingAlerts[0].daysLeft).toBe(2);
  });

  it('POST /api/v1/reminders creates a reminder', async () => {
    const dueDate = formatOffsetDate(1);
    mockExecute
      .mockResolvedValueOnce([{ insertId: 3 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            crop_name: 'Cotton',
            task_type: 'sowing',
            due_date: dueDate,
            notes: 'Morning sowing',
            is_done: 0,
            created_at: '2026-12-02T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .post('/api/v1/reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Cotton',
        taskType: 'sowing',
        dueDate,
        notes: 'Morning sowing',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.reminder.cropName).toBe('Cotton');
    expect(res.body.data.reminder.taskType).toBe('sowing');
  });

  it('PUT /api/v1/reminders/:id updates a reminder', async () => {
    const dueDate = formatOffsetDate(2);
    mockExecute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            crop_name: 'Cotton',
            task_type: 'harvesting',
            due_date: dueDate,
            notes: 'Updated',
            is_done: 0,
            created_at: '2026-12-02T10:00:00Z',
          },
        ],
      ]);

    const res = await request(app)
      .put('/api/v1/reminders/3')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cropName: 'Cotton',
        taskType: 'harvesting',
        dueDate,
        notes: 'Updated',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.reminder.taskType).toBe('harvesting');
  });

  it('DELETE /api/v1/reminders/:id removes a reminder', async () => {
    mockExecute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .delete('/api/v1/reminders/3')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(3);
  });
});
