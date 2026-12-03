import { z } from 'zod';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const createLabourSchema = z.object({
  name: z.string().trim().min(1, 'Labour name is required').max(120),
  mobile: z.string().trim().max(20).optional().default(''),
  notes: z.string().trim().max(255).optional().default(''),
});

const createEntrySchema = z.object({
  type: z.enum(['avak', 'upad']),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
  notes: z.string().trim().max(255).optional().default(''),
});

function toPaise(value) {
  return Math.round(Number(value) * 100);
}

function fromPaise(paise) {
  return Number((paise / 100).toFixed(2));
}

/**
 * Computes exact totals in integer paise to prevent floating-point drift.
 * Balance = Avak - Upad (legacy 'javak' rows are counted under Upad).
 */
export function computeLabourSummary(entries) {
  let avakPaise = 0;
  let upadPaise = 0;

  for (const entry of entries) {
    const p = toPaise(entry.amount);
    if (entry.type === 'avak') {
      avakPaise += p;
    } else if (entry.type === 'upad' || entry.type === 'javak') {
      upadPaise += p;
    }
  }

  const balancePaise = avakPaise - upadPaise;

  return {
    totalAvak: fromPaise(avakPaise),
    totalUpad: fromPaise(upadPaise),
    balance: fromPaise(balancePaise),
    entryCount: entries.length,
  };
}

function formatEntry(row) {
  return {
    id: row.id,
    labourId: row.labour_id,
    type: row.type === 'javak' ? 'upad' : row.type,
    amount: Number(Number(row.amount).toFixed(2)),
    entryDate:
      row.entry_date instanceof Date
        ? row.entry_date.toISOString().slice(0, 10)
        : String(row.entry_date).slice(0, 10),
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

function parseId(raw, label) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return id;
}

export async function listLabourAccounts(req, res, next) {
  try {
    const [accounts] = await pool.execute(
      `SELECT id, name, mobile, notes, created_at
       FROM labour_accounts
       WHERE user_id = ?
       ORDER BY id DESC`,
      [req.user.id],
    );

    const [entryRows] = await pool.execute(
      `SELECT id, labour_id, type, amount, entry_date, notes, created_at
       FROM labour_entries
       WHERE user_id = ?`,
      [req.user.id],
    );

    const entriesByLabour = new Map();
    for (const row of entryRows) {
      const list = entriesByLabour.get(row.labour_id) ?? [];
      list.push(row);
      entriesByLabour.set(row.labour_id, list);
    }

    const formattedAccounts = accounts.map((acc) => {
      const accEntries = entriesByLabour.get(acc.id) ?? [];
      const summary = computeLabourSummary(accEntries);
      return {
        id: acc.id,
        name: acc.name,
        mobile: acc.mobile || '',
        notes: acc.notes || '',
        createdAt: acc.created_at,
        ...summary,
      };
    });

    res.status(200).json(sendSuccess({ accounts: formattedAccounts }, 'Labour accounts fetched'));
  } catch (err) {
    next(err);
  }
}

export async function createLabourAccount(req, res, next) {
  try {
    const parsed = createLabourSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid labour account payload');
    }

    const { name, mobile, notes } = parsed.data;
    const [result] = await pool.execute(
      `INSERT INTO labour_accounts (user_id, name, mobile, notes)
       VALUES (?, ?, ?, ?)`,
      [req.user.id, name, mobile, notes],
    );

    const account = {
      id: result.insertId,
      name,
      mobile,
      notes,
      totalAvak: 0,
      totalUpad: 0,
      balance: 0,
      entryCount: 0,
    };

    res.status(201).json(sendSuccess({ account }, 'Labour account created'));
  } catch (err) {
    next(err);
  }
}

export async function deleteLabourAccount(req, res, next) {
  try {
    const labourId = parseId(req.params.labourId, 'labour ID');
    const [result] = await pool.execute(
      'DELETE FROM labour_accounts WHERE id = ? AND user_id = ?',
      [labourId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Labour account not found');
    }

    res.status(200).json(sendSuccess({ id: labourId }, 'Labour account deleted'));
  } catch (err) {
    next(err);
  }
}

export async function listLabourEntries(req, res, next) {
  try {
    const labourId = parseId(req.params.labourId, 'labour ID');

    const [accRows] = await pool.execute(
      `SELECT id, name, mobile, notes, created_at
       FROM labour_accounts
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [labourId, req.user.id],
    );

    if (accRows.length === 0) {
      throw new ApiError(404, 'Labour account not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, labour_id, type, amount, entry_date, notes, created_at
       FROM labour_entries
       WHERE labour_id = ? AND user_id = ?
       ORDER BY entry_date DESC, id DESC`,
      [labourId, req.user.id],
    );

    const entries = rows.map(formatEntry);
    const summary = computeLabourSummary(entries);

    res.status(200).json(
      sendSuccess(
        {
          account: accRows[0],
          summary,
          entries,
        },
        'Labour entries fetched',
      ),
    );
  } catch (err) {
    next(err);
  }
}

export async function createLabourEntry(req, res, next) {
  try {
    const labourId = parseId(req.params.labourId, 'labour ID');

    const [accRows] = await pool.execute(
      'SELECT id FROM labour_accounts WHERE id = ? AND user_id = ? LIMIT 1',
      [labourId, req.user.id],
    );

    if (accRows.length === 0) {
      throw new ApiError(404, 'Labour account not found');
    }

    const parsed = createEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid labour entry payload');
    }

    const { type, amount, notes } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `INSERT INTO labour_entries (user_id, labour_id, type, amount, entry_date, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, labourId, type, amount, entryDate, notes],
    );

    const [rows] = await pool.execute(
      `SELECT id, labour_id, type, amount, entry_date, notes, created_at
       FROM labour_entries
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, req.user.id],
    );

    res.status(201).json(sendSuccess({ entry: formatEntry(rows[0]) }, 'Labour entry added'));
  } catch (err) {
    next(err);
  }
}

export async function updateLabourEntry(req, res, next) {
  try {
    const labourId = parseId(req.params.labourId, 'labour ID');
    const entryId = parseId(req.params.entryId, 'entry ID');

    const parsed = createEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid labour entry payload');
    }

    const { type, amount, notes } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `UPDATE labour_entries
       SET type = ?, amount = ?, entry_date = ?, notes = ?
       WHERE id = ? AND labour_id = ? AND user_id = ?`,
      [type, amount, entryDate, notes, entryId, labourId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Labour entry not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, labour_id, type, amount, entry_date, notes, created_at
       FROM labour_entries
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [entryId, req.user.id],
    );

    res.status(200).json(sendSuccess({ entry: formatEntry(rows[0]) }, 'Labour entry updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteLabourEntry(req, res, next) {
  try {
    const labourId = parseId(req.params.labourId, 'labour ID');
    const entryId = parseId(req.params.entryId, 'entry ID');

    const [result] = await pool.execute(
      'DELETE FROM labour_entries WHERE id = ? AND labour_id = ? AND user_id = ?',
      [entryId, labourId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Labour entry not found');
    }

    res.status(200).json(sendSuccess({ id: entryId }, 'Labour entry deleted'));
  } catch (err) {
    next(err);
  }
}
