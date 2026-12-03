import { Router } from 'express';
import {
  createCrop,
  deleteCrop,
  listCrops,
  updateCropStatus,
} from '../controllers/crop.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listCrops);
router.post('/', createCrop);
router.patch('/:id/status', updateCropStatus);
router.delete('/:id', deleteCrop);

export default router;
