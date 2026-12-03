import { Router } from 'express';
import { getDailyMandiPrices } from '../controllers/mandi.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/prices', getDailyMandiPrices);

export default router;
