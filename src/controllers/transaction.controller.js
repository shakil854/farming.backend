import { z } from 'zod';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const createTransactionSchema = z.object({
  type: z.enum(['income', 'expense']),
  title: z.string().trim().min(1, 'Title is required').max(150),
  category: z.string().trim().min(1).max(60).default('General'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
});

function formatEntry(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    category: row.category,
    amount: Number(row.amount),
    entryDate:
      row.entry_date instanceof Date
        ? row.entry_date.toISOString().slice(0, 10)
        : String(row.entry_date).slice(0, 10),
    createdAt: row.created_at,
  };
}

export async function listTransactions(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT id, type, title, category, amount, entry_date, created_at
       FROM transactions
       WHERE user_id = ?
       ORDER BY entry_date DESC, id DESC`,
      [req.user.id],
    );

    const entries = rows.map(formatEntry);
    let totalIncome = 0;
    let totalExpense = 0;

    for (const entry of entries) {
      if (entry.type === 'income') {
        totalIncome += entry.amount;
      } else {
        totalExpense += entry.amount;
      }
    }

    const netTotal = totalIncome - totalExpense;

    res.status(200).json(
      sendSuccess(
        {
          summary: {
            totalIncome: Number(totalIncome.toFixed(2)),
            totalExpense: Number(totalExpense.toFixed(2)),
            netTotal: Number(netTotal.toFixed(2)),
          },
          entries,
        },
        'Transactions fetched',
      ),
    );
  } catch (err) {
    next(err);
  }
}

export async function createTransaction(req, res, next) {
  try {
    const parsed = createTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid transaction payload');
    }

    const { type, title, category, amount } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `INSERT INTO transactions (user_id, type, title, category, amount, entry_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, type, title, category, amount, entryDate],
    );

    const [rows] = await pool.execute(
      `SELECT id, type, title, category, amount, entry_date, created_at
       FROM transactions
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, req.user.id],
    );

    res.status(201).json(sendSuccess({ entry: formatEntry(rows[0]) }, 'Entry added'));
  } catch (err) {
    next(err);
  }
}

export async function updateTransaction(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, 'Invalid transaction ID');
    }

    const parsed = createTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid transaction payload');
    }

    const { type, title, category, amount } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `UPDATE transactions
       SET type = ?, title = ?, category = ?, amount = ?, entry_date = ?
       WHERE id = ? AND user_id = ?`,
      [type, title, category, amount, entryDate, id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Transaction not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, type, title, category, amount, entry_date, created_at
       FROM transactions
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [id, req.user.id],
    );

    res.status(200).json(sendSuccess({ entry: formatEntry(rows[0]) }, 'Entry updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteTransaction(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, 'Invalid transaction ID');
    }

    const [result] = await pool.execute(
      'DELETE FROM transactions WHERE id = ? AND user_id = ?',
      [id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Transaction not found');
    }

    res.status(200).json(sendSuccess({ id }, 'Entry deleted'));
  } catch (err) {
    next(err);
  }
}
