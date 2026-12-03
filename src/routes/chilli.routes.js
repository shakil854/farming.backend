import { Router } from 'express';
import {
  createChilliEntry,
  deleteChilliEntry,
  listChilliEntries,
  updateChilliEntry,
} from '../controllers/chilli.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listChilliEntries);
router.post('/', createChilliEntry);
router.put('/:id', updateChilliEntry);
router.delete('/:id', deleteChilliEntry);

export default router;
