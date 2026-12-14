/**
 * ACROCARE — Counsellor Routes
 */
const router = require('express').Router();
const { body, param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isCounsellor } = require('../middleware/rbac');
const ctrl = require('../controllers/counsellorController');

// Public: list counsellors
router.get('/', ctrl.listCounsellors);

// Counsellor-only: get own slots (must be before /:id to avoid 'my' being parsed as id)
router.get('/my/slots', authenticate, isCounsellor, ctrl.getMySlots);

router.get('/:id', param('id').isUUID(), validate, ctrl.getCounsellor);
router.get('/:id/availability', param('id').isUUID(), validate, ctrl.getCounsellorAvailability);

router.post('/availability', authenticate, isCounsellor, [
  body('date').isDate().withMessage('Valid date required (YYYY-MM-DD)'),
  body('start_time').matches(/^\d{2}:\d{2}$/).withMessage('Time format HH:MM required'),
  body('end_time').matches(/^\d{2}:\d{2}$/).withMessage('Time format HH:MM required'),
], validate, ctrl.createAvailabilitySlot);

router.put('/availability/:id', authenticate, isCounsellor,
  param('id').isUUID(), validate, ctrl.updateAvailabilitySlot);

router.delete('/availability/:id', authenticate, isCounsellor,
  param('id').isUUID(), validate, ctrl.deleteAvailabilitySlot);

module.exports = router;
