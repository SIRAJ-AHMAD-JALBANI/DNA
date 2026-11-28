function bufferToBinary(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('Binary conversion requires a Node.js Buffer.');

  const parts = new Array(buffer.length);
  for (let index = 0; index < buffer.length; index += 1) {
    parts[index] = buffer[index].toString(2).padStart(8, '0');
  }

  const binary = parts.join('');
  return {
    binary,
    byteLength: buffer.length,
    bitLength: buffer.length * 8,
  };
}

module.exports = { bufferToBinary };
