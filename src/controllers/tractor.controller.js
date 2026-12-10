import { z } from 'zod';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const createTractorSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(120),
  mobile: z.string().trim().max(20).optional().default(''),
  notes: z.string().trim().max(255).optional().default(''),
  reminderDate: dateStringSchema.nullable().optional(),
  reminderNote: z.string().trim().max(255).optional().default(''),
});

const updateReminderSchema = z.object({
  reminderDate: dateStringSchema.nullable(),
  reminderNote: z.string().trim().max(255).optional().default(''),
});

const createEntrySchema = z.object({
  type: z.enum(['work', 'payment']),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  entryDate: dateStringSchema.optional(),
  notes: z.string().trim().max(255).optional().default(''),
});

function toPaise(value) {
  return Math.round(Number(value) * 100);
}

function fromPaise(paise) {
  return Number((paise / 100).toFixed(2));
}

function formatDate(raw) {
  if (!raw) return null;
  return raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw).slice(0, 10);
}

/**
 * Computes exact totals in integer paise.
 * Balance = Work (baki) - Payment (jama).
 */
export function computeTractorSummary(entries) {
  let workPaise = 0;
  let paidPaise = 0;

  for (const entry of entries) {
    const p = toPaise(entry.amount);
    if (entry.type === 'work') {
      workPaise += p;
    } else if (entry.type === 'payment') {
      paidPaise += p;
    }
  }

  return {
    totalWork: fromPaise(workPaise),
    totalPaid: fromPaise(paidPaise),
    balance: fromPaise(workPaise - paidPaise),
    entryCount: entries.length,
  };
}

function formatAccount(row, summary) {
  return {
    id: row.id,
    name: row.name,
    mobile: row.mobile || '',
    notes: row.notes || '',
    reminderDate: formatDate(row.reminder_date),
    reminderNote: row.reminder_note || '',
    createdAt: row.created_at,
    ...summary,
  };
}

function formatEntry(row) {
  return {
    id: row.id,
    tractorId: row.tractor_id,
    type: row.type,
    amount: Number(Number(row.amount).toFixed(2)),
    entryDate: formatDate(row.entry_date),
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

export async function listTractorAccounts(req, res, next) {
  try {
    const [accounts] = await pool.execute(
      `SELECT id, name, mobile, notes, reminder_date, reminder_note, created_at
       FROM tractor_accounts
       WHERE user_id = ?
       ORDER BY id DESC`,
      [req.user.id],
    );

    const [entryRows] = await pool.execute(
      `SELECT id, tractor_id, type, amount, entry_date, notes, created_at
       FROM tractor_entries
       WHERE user_id = ?`,
      [req.user.id],
    );

    const entriesByTractor = new Map();
    for (const row of entryRows) {
      const list = entriesByTractor.get(row.tractor_id) ?? [];
      list.push(row);
      entriesByTractor.set(row.tractor_id, list);
    }

    const formattedAccounts = accounts.map((acc) => {
      const accEntries = entriesByTractor.get(acc.id) ?? [];
      return formatAccount(acc, computeTractorSummary(accEntries));
    });

    res.status(200).json(sendSuccess({ accounts: formattedAccounts }, 'Tractor accounts fetched'));
  } catch (err) {
    next(err);
  }
}

export async function createTractorAccount(req, res, next) {
  try {
    const parsed = createTractorSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid tractor account payload');
    }

    const { name, mobile, notes, reminderDate = null, reminderNote } = parsed.data;
    const [result] = await pool.execute(
      `INSERT INTO tractor_accounts (user_id, name, mobile, notes, reminder_date, reminder_note)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, name, mobile, notes, reminderDate, reminderNote],
    );

    const account = {
      id: result.insertId,
      name,
      mobile,
      notes,
      reminderDate,
      reminderNote,
      totalWork: 0,
      totalPaid: 0,
      balance: 0,
      entryCount: 0,
    };

    res.status(201).json(sendSuccess({ account }, 'Tractor account created'));
  } catch (err) {
    next(err);
  }
}

export async function updateTractorReminder(req, res, next) {
  try {
    const tractorId = parseId(req.params.tractorId, 'tractor ID');

    const parsed = updateReminderSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid reminder payload');
    }

    const { reminderDate, reminderNote } = parsed.data;
    const cleanNote = reminderDate ? reminderNote : '';

    const [result] = await pool.execute(
      `UPDATE tractor_accounts
       SET reminder_date = ?, reminder_note = ?
       WHERE id = ? AND user_id = ?`,
      [reminderDate, cleanNote, tractorId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Tractor account not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, name, mobile, notes, reminder_date, reminder_note, created_at
       FROM tractor_accounts
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [tractorId, req.user.id],
    );

    const [entryRows] = await pool.execute(
      `SELECT id, tractor_id, type, amount, entry_date, notes, created_at
       FROM tractor_entries
       WHERE tractor_id = ? AND user_id = ?`,
      [tractorId, req.user.id],
    );

    const account = formatAccount(rows[0], computeTractorSummary(entryRows));
    res.status(200).json(sendSuccess({ account }, 'Payment reminder updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteTractorAccount(req, res, next) {
  try {
    const tractorId = parseId(req.params.tractorId, 'tractor ID');
    const [result] = await pool.execute(
      'DELETE FROM tractor_accounts WHERE id = ? AND user_id = ?',
      [tractorId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Tractor account not found');
    }

    res.status(200).json(sendSuccess({ id: tractorId }, 'Tractor account deleted'));
  } catch (err) {
    next(err);
  }
}

export async function listTractorEntries(req, res, next) {
  try {
    const tractorId = parseId(req.params.tractorId, 'tractor ID');

    const [accRows] = await pool.execute(
      `SELECT id, name, mobile, notes, reminder_date, reminder_note, created_at
       FROM tractor_accounts
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [tractorId, req.user.id],
    );

    if (accRows.length === 0) {
      throw new ApiError(404, 'Tractor account not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, tractor_id, type, amount, entry_date, notes, created_at
       FROM tractor_entries
       WHERE tractor_id = ? AND user_id = ?
       ORDER BY entry_date DESC, id DESC`,
      [tractorId, req.user.id],
    );

    const entries = rows.map(formatEntry);
    const summary = computeTractorSummary(entries);

    res.status(200).json(
      sendSuccess(
        {
          account: formatAccount(accRows[0], summary),
          summary,
          entries,
        },
        'Tractor entries fetched',
      ),
    );
  } catch (err) {
    next(err);
  }
}

export async function createTractorEntry(req, res, next) {
  try {
    const tractorId = parseId(req.params.tractorId, 'tractor ID');

    const [accRows] = await pool.execute(
      'SELECT id FROM tractor_accounts WHERE id = ? AND user_id = ? LIMIT 1',
      [tractorId, req.user.id],
    );

    if (accRows.length === 0) {
      throw new ApiError(404, 'Tractor account not found');
    }

    const parsed = createEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid tractor entry payload');
    }

    const { type, amount, notes } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `INSERT INTO tractor_entries (user_id, tractor_id, type, amount, entry_date, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, tractorId, type, amount, entryDate, notes],
    );

    const [rows] = await pool.execute(
      `SELECT id, tractor_id, type, amount, entry_date, notes, created_at
       FROM tractor_entries
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, req.user.id],
    );

    res.status(201).json(sendSuccess({ entry: formatEntry(rows[0]) }, 'Tractor entry added'));
  } catch (err) {
    next(err);
  }
}

export async function updateTractorEntry(req, res, next) {
  try {
    const tractorId = parseId(req.params.tractorId, 'tractor ID');
    const entryId = parseId(req.params.entryId, 'entry ID');

    const parsed = createEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid tractor entry payload');
    }

    const { type, amount, notes } = parsed.data;
    const entryDate = parsed.data.entryDate ?? new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute(
      `UPDATE tractor_entries
       SET type = ?, amount = ?, entry_date = ?, notes = ?
       WHERE id = ? AND tractor_id = ? AND user_id = ?`,
      [type, amount, entryDate, notes, entryId, tractorId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Tractor entry not found');
    }

    const [rows] = await pool.execute(
      `SELECT id, tractor_id, type, amount, entry_date, notes, created_at
       FROM tractor_entries
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [entryId, req.user.id],
    );

    res.status(200).json(sendSuccess({ entry: formatEntry(rows[0]) }, 'Tractor entry updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteTractorEntry(req, res, next) {
  try {
    const tractorId = parseId(req.params.tractorId, 'tractor ID');
    const entryId = parseId(req.params.entryId, 'entry ID');

    const [result] = await pool.execute(
      'DELETE FROM tractor_entries WHERE id = ? AND tractor_id = ? AND user_id = ?',
      [entryId, tractorId, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Tractor entry not found');
    }

    res.status(200).json(sendSuccess({ id: entryId }, 'Tractor entry deleted'));
  } catch (err) {
    next(err);
  }
}

