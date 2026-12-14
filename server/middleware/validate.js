/**
 * ACROCARE — Request Validation Middleware using express-validator
 */
const { validationResult } = require('express-validator');

/**
 * validate — Checks validation results and returns 422 if any fail.
 * Use after express-validator chain rules.
 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      error: 'Validation failed',
      details: errors.array().map(e => ({ field: e.path, message: e.msg }))
    });
  }
  next();
}

module.exports = { validate };
