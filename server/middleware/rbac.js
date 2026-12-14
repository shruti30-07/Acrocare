/**
 * ACROCARE — Role-Based Access Control Middleware
 */

/**
 * requireRole(...roles) — Middleware factory that restricts routes to specific roles.
 * Usage: router.get('/admin-only', authenticate, requireRole('admin'), handler)
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access denied',
        required: roles,
        current: req.user.role
      });
    }
    next();
  };
}

const isStudent = requireRole('student');
const isCounsellor = requireRole('counsellor');
const isAdmin = requireRole('admin');
const isStudentOrCounsellor = requireRole('student', 'counsellor');
const isCounsellorOrAdmin = requireRole('counsellor', 'admin');

module.exports = { requireRole, isStudent, isCounsellor, isAdmin, isStudentOrCounsellor, isCounsellorOrAdmin };
