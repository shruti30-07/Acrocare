/**
 * ACROCARE — PostgreSQL Connection Pool
 */
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error:', err);
});

/**
 * Execute a query. Automatically handles parameterized queries for SQL injection prevention.
 */
const query = (text, params) => pool.query(text, params);

/**
 * Get a client for transaction use.
 * Always call client.release() in a finally block.
 */
const getClient = () => pool.connect();

module.exports = { query, getClient, pool };
