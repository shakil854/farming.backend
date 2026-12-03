import { Router } from 'express';
import {
  createLabourAccount,
  createLabourEntry,
  deleteLabourAccount,
  deleteLabourEntry,
  listLabourAccounts,
  listLabourEntries,
  updateLabourEntry,
} from '../controllers/labour.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listLabourAccounts);
router.post('/', createLabourAccount);
router.delete('/:labourId', deleteLabourAccount);

router.get('/:labourId/entries', listLabourEntries);
router.post('/:labourId/entries', createLabourEntry);
router.put('/:labourId/entries/:entryId', updateLabourEntry);
router.delete('/:labourId/entries/:entryId', deleteLabourEntry);

export default router;
