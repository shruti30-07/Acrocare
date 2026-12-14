/**
 * ACROCARE — JWT Authentication Middleware
 */
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');

/**
 * authenticate — Verifies JWT access token from Authorization header.
 * Attaches { id, email, role, name } to req.user.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
      }
      return res.status(401).json({ error: 'Invalid token' });
    }

    // Verify user still exists and is active
    const { rows } = await query(
      'SELECT id, email, role, name, is_active FROM users WHERE id = $1',
      [decoded.id]
    );

    if (!rows[0] || !rows[0].is_active) {
      return res.status(401).json({ error: 'User account not found or deactivated' });
    }

    req.user = rows[0];
    next();
  } catch (err) {
    console.error('[authenticate] Error:', err);
    res.status(500).json({ error: 'Authentication error' });
  }
}

/**
 * optionalAuth — Like authenticate, but does not reject unauthenticated requests.
 * Sets req.user = null if no valid token.
 */
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const { rows } = await query('SELECT id, email, role, name FROM users WHERE id = $1', [decoded.id]);
      req.user = rows[0] || null;
    } catch {
      req.user = null;
    }
    next();
  } catch {
    req.user = null;
    next();
  }
}

module.exports = { authenticate, optionalAuth };
