/**
 * ACROCARE — Authentication Controller
 * Handles register, login, logout, refresh, and me endpoints.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query, getClient } = require('../config/db');
const { publishEvent, CHANNELS } = require('../config/redis');

const BCRYPT_ROUNDS = 12;

function generateAccessToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRY || '15m' }
  );
}

function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

async function storeRefreshToken(userId, token) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [userId, tokenHash, expiresAt]
  );
  return tokenHash;
}

/** POST /api/auth/register */
async function register(req, res) {
  const { name, email, password, role = 'student',
          enrollment_no, department, year_of_study,  // student fields
          specialization, bio                         // counsellor fields
        } = req.body;

  if (!['student', 'counsellor'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role. Must be student or counsellor.' });
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const { rows: existing } = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Email already registered' });
    }

    const password_hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const { rows: [user] } = await client.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role`,
      [name, email, password_hash, role]
    );

    if (role === 'student') {
      await client.query(
        `INSERT INTO students (user_id, enrollment_no, department, year_of_study) VALUES ($1, $2, $3, $4)`,
        [user.id, enrollment_no, department, year_of_study || null]
      );
    } else {
      // counsellor
      await client.query(
        `INSERT INTO counsellors (user_id, specialization, bio) VALUES ($1, $2, $3)`,
        [user.id, specialization || 'General', bio || '']
      );
    }

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, description) VALUES ($1, $2, $3, $4, $5)`,
      [user.id, 'USER_REGISTERED', 'user', user.id, `${role} ${name} registered`]
    );

    await client.query('COMMIT');

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken();
    await storeRefreshToken(user.id, refreshToken);

    res.status(201).json({
      message: 'Registration successful',
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      accessToken,
      refreshToken
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[register] Error:', err);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Email or enrollment number already exists' });
    }
    res.status(500).json({ error: 'Registration failed' });
  } finally {
    client.release();
  }
}

/** POST /api/auth/login */
async function login(req, res) {
  const { email, password } = req.body;

  try {
    const { rows } = await query(
      'SELECT id, name, email, role, password_hash, is_active FROM users WHERE email = $1',
      [email]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Log audit
    await query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, description, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [user.id, 'USER_LOGIN', 'user', user.id, `${user.role} login`, req.ip]
    );

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken();
    await storeRefreshToken(user.id, refreshToken);

    res.json({
      message: 'Login successful',
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      accessToken,
      refreshToken
    });
  } catch (err) {
    console.error('[login] Error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
}

/** POST /api/auth/refresh */
async function refresh(req, res) {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ error: 'Refresh token required' });

  try {
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const { rows } = await query(
      `SELECT rt.user_id, u.id, u.name, u.email, u.role, u.is_active
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = $1 AND rt.revoked_at IS NULL AND rt.expires_at > NOW()`,
      [tokenHash]
    );

    if (!rows[0] || !rows[0].is_active) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const user = rows[0];

    // Rotate: revoke old, issue new
    await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [tokenHash]);
    const newRefreshToken = generateRefreshToken();
    await storeRefreshToken(user.id, newRefreshToken);
    const newAccessToken = generateAccessToken(user);

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (err) {
    console.error('[refresh] Error:', err);
    res.status(500).json({ error: 'Token refresh failed' });
  }
}

/** POST /api/auth/logout */
async function logout(req, res) {
  const { refreshToken } = req.body;
  try {
    if (refreshToken) {
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [tokenHash]);
    }
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    console.error('[logout] Error:', err);
    res.status(500).json({ error: 'Logout failed' });
  }
}

/** GET /api/auth/me */
async function me(req, res) {
  try {
    const { rows } = await query(
      `SELECT u.id, u.name, u.email, u.role, u.created_at,
              s.enrollment_no, s.department, s.year_of_study, s.phone as student_phone,
              c.specialization, c.bio, c.buffer_minutes, c.phone as counsellor_phone
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN counsellors c ON c.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (!rows[0]) return res.status(404).json({ error: 'User not found' });

    const user = rows[0];
    const profile = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.created_at
    };

    if (user.role === 'student') {
      profile.enrollmentNo = user.enrollment_no;
      profile.department = user.department;
      profile.yearOfStudy = user.year_of_study;
      profile.phone = user.student_phone;
    } else if (user.role === 'counsellor') {
      profile.specialization = user.specialization;
      profile.bio = user.bio;
      profile.bufferMinutes = user.buffer_minutes;
      profile.phone = user.counsellor_phone;
    }

    res.json({ user: profile });
  } catch (err) {
    console.error('[me] Error:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
}

module.exports = { register, login, refresh, logout, me };
