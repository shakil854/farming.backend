import { z } from 'zod';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const createCropSchema = z.object({
  cropName: z.string().trim().min(1, 'Crop name is required').max(120),
  variety: z.string().trim().max(120).optional().default(''),
  area: z.string().trim().max(60).optional().default(''),
  plantedDate: dateStringSchema,
  expectedHarvestDate: dateStringSchema.nullable().optional(),
  status: z.enum(['planted', 'growing', 'harvested']).optional().default('planted'),
  notes: z.string().trim().max(255).optional().default(''),
});

const updateStatusSchema = z.object({
  status: z.enum(['planted', 'growing', 'harvested']),
});

function toDateOnly(value) {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function formatCrop(row) {
  return {
    id: row.id,
    cropName: row.crop_name,
    variety: row.variety,
    area: row.area,
    plantedDate: toDateOnly(row.planted_date),
    expectedHarvestDate: toDateOnly(row.expected_harvest_date),
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export async function listCrops(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT id, crop_name, variety, area, planted_date, expected_harvest_date, status, notes, created_at
       FROM crops
       WHERE user_id = ?
       ORDER BY planted_date DESC, id DESC`,
      [req.user.id],
    );

    const crops = rows.map(formatCrop);
    const activeCrops = crops.filter((crop) => crop.status !== 'harvested').length;
    const harvestedCrops = crops.length - activeCrops;

    res.status(200).json(
      sendSuccess(
        {
          summary: {
            totalCrops: crops.length,
            activeCrops,
            harvestedCrops,
          },
          crops,
        },
        'Crops fetched',
      ),
    );
  } catch (err) {
    next(err);
  }
}

export async function createCrop(req, res, next) {
  try {
    const parsed = createCropSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      throw new ApiError(400, firstError || 'Invalid crop payload');
    }

    const { cropName, variety, area, plantedDate, expectedHarvestDate, status, notes } =
      parsed.data;

    const [result] = await pool.execute(
      `INSERT INTO crops (user_id, crop_name, variety, area, planted_date, expected_harvest_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        cropName,
        variety,
        area,
        plantedDate,
        expectedHarvestDate || null,
        status,
        notes,
      ],
    );

    const [rows] = await pool.execute(
      `SELECT id, crop_name, variety, area, planted_date, expected_harvest_date, status, notes, created_at
       FROM crops
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, req.user.id],
    );

    res.status(201).json(sendSuccess({ crop: formatCrop(rows[0]) }, 'Crop added'));
  } catch (err) {
    next(err);
  }
}

export async function updateCropStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, 'Invalid crop ID');
    }

    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ApiError(400, 'Invalid crop status');
    }

    const [result] = await pool.execute(
      'UPDATE crops SET status = ? WHERE id = ? AND user_id = ?',
      [parsed.data.status, id, req.user.id],
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Crop not found');
    }

    res.status(200).json(sendSuccess({ id, status: parsed.data.status }, 'Crop status updated'));
  } catch (err) {
    next(err);
  }
}

export async function deleteCrop(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError(400, 'Invalid crop ID');
    }

    const [result] = await pool.execute('DELETE FROM crops WHERE id = ? AND user_id = ?', [
      id,
      req.user.id,
    ]);

    if (result.affectedRows === 0) {
      throw new ApiError(404, 'Crop not found');
    }

    res.status(200).json(sendSuccess({ id }, 'Crop deleted'));
  } catch (err) {
    next(err);
  }
}
