const crypto = require('crypto');

function calculateSha256(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('SHA-256 requires a Node.js Buffer.');
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function verifyRecovery(originalBuffer, recoveredBuffer) {
  const originalSha256 = calculateSha256(originalBuffer);
  const recoveredSha256 = calculateSha256(recoveredBuffer);
  const originalSize = originalBuffer.length;
  const recoveredSize = recoveredBuffer.length;
  return {
    success: originalSize === recoveredSize && originalSha256 === recoveredSha256,
    originalSha256,
    recoveredSha256,
    originalSize,
    recoveredSize,
  };
}

module.exports = { calculateSha256, verifyRecovery };
