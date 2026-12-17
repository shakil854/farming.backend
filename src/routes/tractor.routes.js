import { Router } from 'express';
import {
  createTractorAccount,
  createTractorCategory,
  createTractorEntry,
  deleteTractorAccount,
  deleteTractorCategory,
  deleteTractorEntry,
  listTractorAccounts,
  listTractorCategories,
  listTractorEntries,
  updateTractorCategory,
  updateTractorEntry,
  updateTractorReminder,
} from '../controllers/tractor.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/categories', listTractorCategories);
router.post('/categories', createTractorCategory);
router.put('/categories/:categoryId', updateTractorCategory);
router.delete('/categories/:categoryId', deleteTractorCategory);

router.get('/', listTractorAccounts);
router.post('/', createTractorAccount);
router.put('/:tractorId/reminder', updateTractorReminder);
router.delete('/:tractorId', deleteTractorAccount);

router.get('/:tractorId/entries', listTractorEntries);
router.post('/:tractorId/entries', createTractorEntry);
router.put('/:tractorId/entries/:entryId', updateTractorEntry);
router.delete('/:tractorId/entries/:entryId', deleteTractorEntry);

export default router;

