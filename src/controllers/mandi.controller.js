import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

const AGMARKNET_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map();

function normalizeRecord(record) {
  return {
    state: record.state || '',
    district: record.district || '',
    market: record.market || '',
    commodity: record.commodity || '',
    variety: record.variety || '',
    grade: record.grade || '',
    arrivalDate: record.arrival_date || '',
    minPrice: Number(record.min_price) || 0,
    maxPrice: Number(record.max_price) || 0,
    modalPrice: Number(record.modal_price) || 0,
  };
}

export async function getDailyMandiPrices(req, res, next) {
  try {
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const commodity = typeof req.query.commodity === 'string' ? req.query.commodity.trim() : '';
    const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const cacheKey = `${state}|${commodity}|${district}|${limit}|${offset}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      return res.status(200).json(sendSuccess(cached.data, 'Daily mandi prices fetched (cached)'));
    }

    const url = new URL(`https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}`);
    url.searchParams.set('api-key', env.DATA_GOV_API_KEY);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('offset', String(offset));

    if (state) {
      url.searchParams.set('filters[state]', state);
    }
    if (commodity) {
      url.searchParams.set('filters[commodity]', commodity);
    }
    if (district) {
      url.searchParams.set('filters[district]', district);
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new ApiError(502, `Government Mandi API returned status ${response.status}`);
    }

    const payload = await response.json();
    const records = Array.isArray(payload.records) ? payload.records.map(normalizeRecord) : [];

    const data = {
      source: 'AGMARKNET — Ministry of Agriculture & Farmers Welfare (data.gov.in)',
      updatedDate: payload.updated_date || null,
      total: Number(payload.total) || records.length,
      count: records.length,
      records,
    };

    cache.set(cacheKey, { cachedAt: Date.now(), data });

    return res.status(200).json(sendSuccess(data, 'Daily mandi prices fetched'));
  } catch (err) {
    return next(err);
  }
}
