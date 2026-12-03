import { Router } from 'express';
import {
  createReminder,
  deleteReminder,
  listReminders,
  toggleReminderDone,
  updateReminder,
} from '../controllers/reminder.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listReminders);
router.post('/', createReminder);
router.put('/:id', updateReminder);
router.patch('/:id/toggle', toggleReminderDone);
router.delete('/:id', deleteReminder);

export default router;
