const crypto = require('crypto');

// Protects admin-only endpoints with the x-admin-key header.
module.exports = (req, res, next) => {
  const expected = process.env.ADMIN_API_KEY;
  if (!expected) {
    return res.status(503).json({ success: false, code: 'ADMIN_DISABLED', message: 'ADMIN_API_KEY is not configured' });
  }
  const given = String(req.headers['x-admin-key'] || '');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Invalid admin key' });
  }
  next();
};
