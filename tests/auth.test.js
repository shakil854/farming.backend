import bcrypt from 'bcryptjs';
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

describe('Auth endpoints', () => {
  const app = createApp();

  beforeEach(() => {
    mockExecute.mockReset();
  });

  it('POST /api/v1/auth/register creates a user and returns a token', async () => {
    mockExecute
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 1 }]);

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Ramesh Patel',
      mobile: '9876543210',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: 1,
      name: 'Ramesh Patel',
      mobile: '9876543210',
    });
    expect(res.body.data.token).toBeTruthy();
  });

  it('POST /api/v1/auth/register rejects duplicate mobile numbers', async () => {
    mockExecute.mockResolvedValueOnce([[{ id: 1 }]]);

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Ramesh Patel',
      mobile: '9876543210',
      password: 'password123',
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/v1/auth/login authenticates with mobile and password', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 1,
          name: 'Ramesh Patel',
          mobile: '9876543210',
          password_hash: passwordHash,
        },
      ],
    ]);

    const res = await request(app).post('/api/v1/auth/login').send({
      mobile: '9876543210',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.mobile).toBe('9876543210');
    expect(res.body.data.token).toBeTruthy();
  });

  it('POST /api/v1/auth/login rejects invalid password', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 1,
          name: 'Ramesh Patel',
          mobile: '9876543210',
          password_hash: passwordHash,
        },
      ],
    ]);

    const res = await request(app).post('/api/v1/auth/login').send({
      mobile: '9876543210',
      password: 'wrongpassword',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('GET /api/v1/auth/me returns current user with valid Bearer token', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    mockExecute.mockResolvedValueOnce([
      [
        {
          id: 1,
          name: 'Ramesh Patel',
          mobile: '9876543210',
          password_hash: passwordHash,
        },
      ],
    ]);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      mobile: '9876543210',
      password: 'password123',
    });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.mobile).toBe('9876543210');
  });
});
