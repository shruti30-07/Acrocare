/**
 * ACROCARE — Auth Routes
 */
const router = require('express').Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const ctrl = require('../controllers/authController');

router.post('/register', authLimiter, [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('role').optional().isIn(['student', 'counsellor']).withMessage('Role must be student or counsellor'),
  // Student-only fields
  body('enrollment_no').if(body('role').not().equals('counsellor')).trim().notEmpty().withMessage('Enrollment number is required for students'),
  body('department').if(body('role').not().equals('counsellor')).trim().notEmpty().withMessage('Department is required for students'),
  // Counsellor-only fields (optional)
  body('specialization').optional().trim(),
  body('bio').optional().trim(),
], validate, ctrl.register);


router.post('/login', authLimiter, [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], validate, ctrl.login);

router.post('/refresh', ctrl.refresh);
router.post('/logout', ctrl.logout);
router.get('/me', authenticate, ctrl.me);

module.exports = router;
