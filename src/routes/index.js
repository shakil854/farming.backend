import { Router } from 'express';
import authRoutes from './auth.routes.js';
import chilliRoutes from './chilli.routes.js';
import cropRoutes from './crop.routes.js';
import healthRoutes from './health.routes.js';
import labourRoutes from './labour.routes.js';
import mandiRoutes from './mandi.routes.js';
import reminderRoutes from './reminder.routes.js';
import tractorRoutes from './tractor.routes.js';
import transactionRoutes from './transaction.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/chilli', chilliRoutes);
router.use('/crops', cropRoutes);
router.use('/health', healthRoutes);
router.use('/labour', labourRoutes);
router.use('/mandi', mandiRoutes);
router.use('/reminders', reminderRoutes);
router.use('/tractor', tractorRoutes);
router.use('/transactions', transactionRoutes);

export default router;
