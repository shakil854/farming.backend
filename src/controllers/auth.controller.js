import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const mobileSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{10,15}$/, 'Mobile number must be 10 to 15 digits');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  mobile: mobileSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

const loginSchema = z.object({
  mobile: mobileSchema,
  password: z.string().min(1, 'Password is required'),
});

function signToken(user) {
  return jwt.sign(
    { sub: user.id, name: user.name, mobile: user.mobile },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN },
  );
}

function parseBody(schema, body) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    throw new ApiError(400, firstError || 'Invalid request payload');
  }
  return parsed.data;
}

export async function register(req, res, next) {
  try {
    const { name, mobile, password } = parseBody(registerSchema, req.body);

    const [existingRows] = await pool.execute(
      'SELECT id FROM users WHERE mobile = ? LIMIT 1',
      [mobile],
    );

    if (existingRows.length > 0) {
      throw new ApiError(409, 'Mobile number is already registered');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.execute(
      'INSERT INTO users (name, mobile, password_hash) VALUES (?, ?, ?)',
      [name, mobile, passwordHash],
    );

    const user = { id: result.insertId, name, mobile };
    const token = signToken(user);

    res.status(201).json(sendSuccess({ user, token }, 'Registration successful'));
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { mobile, password } = parseBody(loginSchema, req.body);

    const [rows] = await pool.execute(
      'SELECT id, name, mobile, password_hash FROM users WHERE mobile = ? LIMIT 1',
      [mobile],
    );

    const record = rows[0];
    if (!record) {
      throw new ApiError(401, 'Invalid mobile number or password');
    }

    const isMatch = await bcrypt.compare(password, record.password_hash);
    if (!isMatch) {
      throw new ApiError(401, 'Invalid mobile number or password');
    }

    const user = { id: record.id, name: record.name, mobile: record.mobile };
    const token = signToken(user);

    res.status(200).json(sendSuccess({ user, token }, 'Login successful'));
  } catch (err) {
    next(err);
  }
}

export function getMe(req, res) {
  res.status(200).json(sendSuccess({ user: req.user }, 'Authenticated user'));
}
