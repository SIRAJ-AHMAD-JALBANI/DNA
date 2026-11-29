const jwt = require('jsonwebtoken');

function requireJwtSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured at server startup.');
  }
  return process.env.JWT_SECRET;
}

function signAuthToken(user, expiresIn = '7d') {
  return jwt.sign(
    { sub: user.id, role: user.role },
    requireJwtSecret(),
    { expiresIn },
  );
}

function verifyAuthToken(token) {
  return jwt.verify(token, requireJwtSecret());
}

function getAuthToken(req) {
  const cookieHeader = req.headers.cookie || '';
  const tokenCookie = cookieHeader
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith('dna_token='));
  return tokenCookie ? tokenCookie.slice('dna_token='.length) : null;
}

module.exports = {
  requireJwtSecret,
  signAuthToken,
  verifyAuthToken,
  getAuthToken,
};
