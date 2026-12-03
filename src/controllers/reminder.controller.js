import { z } from 'zod';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const reminderSchema = z.object({
  cropName: z.string().trim().min(1, 'Crop name is required').max(120),
  taskType: z.enum(['sowing', 'watering', 'fertilizer', 'harvesting']),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD'),
  notes: z.string().trim().max(255).optional().default(''),
});

function toDateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function getDaysDiffFromToday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

function formatReminder(row) {
  const dueDate = toDateOnly(row.due_date);
  return {
    id: row.id,
    cropName: row.crop_name,
    taskType: row.task_type,
    dueDate,
    notes: row.notes || '',
    isDone: Boolean(row.is_done),
    daysLeft: getDaysDiffFromToday(dueDate),
    createdAt: row.created_at,
  };
}

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, 'Invalid reminder ID');
  }
  return id;
}

export async function listReminders(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT id, crop_name, task_type, due_date, notes, is_done, created_at
       FROM crop_reminders
       WHERE user_id = ?
       ORDER BY is_done ASC, due_date ASC, id DESC`,
      [req.user.id],
    );

    const reminders = rows.map(formatReminder);
    const upcomingAlerts = reminders.filter(
      (r) => !r.isDone && r.daysLeft >= 0 && r.daysLeft <= 2,
    );

    res.status(200).json(
      sendSuccess(
        {
          summary: {
            total: reminders.length,
            dueSoon: upcomingAlerts.length,
            completed: reminders.filter((r) => r.isDone).length,
          },
          upcomingAlerts,
          reminders,
        },
        'Crop reminders fetched',
      ),
    );
  } catch (err) {
    next(err);
  }
}

export async function createReminder(req, res, next) {
  try {
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid reminder payload');
    }

    const { cropName, taskType, dueDate, notes } = parsed.data;
    const [result] = await pool.execute(
      `INSERT INTO crop_reminders (user_id, crop_name, task_type, due_date, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, cropName, taskType, dueDate, notes],
    );

    const [rows] = await pool.execute(
      `SELECT id, crop_name, task_type, due_date, notes, is_done, created_at
       FROM crop_reminders
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, req.user.id],
    );

    res.status(201).json(sendSuccess({ reminder: formatReminder(rows[0]) }, 'Reminder added'));
  } catch (err) {
    next(err);
  }
}

export async function updateReminder(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid reminder payload');
    }

    const { cropName, taskType, dueDate, notes } = parsed.data;
    const [result] = await pool.execute(
      `UPDATE crop_reminders
       SET crop_name = ?, task_type = ?, due_date = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [cropName, taskType, dueDate, notes, id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Reminder not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, crop_name, task_type, due_date, notes, is_done, created_at
       FROM crop_reminders
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [id, req.user.id],
    );

    res.status(200).json(sendSuccess({ reminder: formatReminder(rows[0]) }, 'Reminder updated'));
  } catch (err) {
    next(err);
  }
}

export async function toggleReminderDone(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const [result] = await pool.execute(
      `UPDATE crop_reminders
       SET is_done = NOT is_done
       WHERE id = ? AND user_id = ?`,
      [id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Reminder not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, crop_name, task_type, due_date, notes, is_done, created_at
       FROM crop_reminders
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [id, req.user.id],
    );

    res.status(200).json(sendSuccess({ reminder: formatReminder(rows[0]) }, 'Reminder status updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteReminder(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const [result] = await pool.execute(
      'DELETE FROM crop_reminders WHERE id = ? AND user_id = ?',
      [id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Reminder not found');
    }

    res.status(200).json(sendSuccess({ id }, 'Reminder deleted'));
  } catch (err) {
    next(err);
  }
}
