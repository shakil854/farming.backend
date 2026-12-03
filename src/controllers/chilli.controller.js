import { z } from 'zod';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const createChilliSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  rate: z.coerce.number().positive('Rate (Bhav) must be greater than 0'),
  bags: z.coerce.number().int().positive('Bags (Thaili) must be at least 1'),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
  notes: z.string().trim().max(255).optional().default(''),
});

function formatChilliEntry(row) {
  return {
    id: row.id,
    amount: Number(row.amount),
    rate: Number(row.rate),
    bags: Number(row.bags),
    entryDate:
      row.entry_date instanceof Date
        ? row.entry_date.toISOString().slice(0, 10)
        : String(row.entry_date).slice(0, 10),
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

export async function listChilliEntries(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT id, amount, rate, bags, entry_date, notes, created_at
       FROM chilli_entries
       WHERE user_id = ?
       ORDER BY entry_date DESC, id DESC`,
      [req.user.id],
    );

    const entries = rows.map(formatChilliEntry);
    let totalAmount = 0;
    let totalBags = 0;
    let rateSum = 0;

    for (const entry of entries) {
      totalAmount += entry.amount;
      totalBags += entry.bags;
      rateSum += entry.rate;
    }

    const avgRate = entries.length > 0 ? rateSum / entries.length : 0;

    res.status(200).json(
      sendSuccess(
        {
          summary: {
            totalAmount: Number(totalAmount.toFixed(2)),
            totalBags,
            avgRate: Number(avgRate.toFixed(2)),
            totalEntries: entries.length,
          },
          entries,
        },
        'Chilli entries fetched',
      ),
    );
  } catch (err) {
    next(err);
  }
}

export async function createChilliEntry(req, res, next) {
  try {
    const parsed = createChilliSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid chilli entry payload');
    }

    const { amount, rate, bags, notes } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `INSERT INTO chilli_entries (user_id, amount, rate, bags, entry_date, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, amount, rate, bags, entryDate, notes],
    );

    const [rows] = await pool.execute(
      `SELECT id, amount, rate, bags, entry_date, notes, created_at
       FROM chilli_entries
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, req.user.id],
    );

    res.status(201).json(sendSuccess({ entry: formatChilliEntry(rows[0]) }, 'Chilli entry added'));
  } catch (err) {
    next(err);
  }
}

export async function updateChilliEntry(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, 'Invalid chilli entry ID');
    }

    const parsed = createChilliSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid chilli entry payload');
    }

    const { amount, rate, bags, notes } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `UPDATE chilli_entries
       SET amount = ?, rate = ?, bags = ?, entry_date = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [amount, rate, bags, entryDate, notes, id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Chilli entry not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, amount, rate, bags, entry_date, notes, created_at
       FROM chilli_entries
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [id, req.user.id],
    );

    res.status(200).json(sendSuccess({ entry: formatChilliEntry(rows[0]) }, 'Chilli entry updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteChilliEntry(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, 'Invalid chilli entry ID');
    }

    const [result] = await pool.execute(
      'DELETE FROM chilli_entries WHERE id = ? AND user_id = ?',
      [id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Chilli entry not found');
    }

    res.status(200).json(sendSuccess({ id }, 'Chilli entry deleted'));
  } catch (err) {
    next(err);
  }
}
