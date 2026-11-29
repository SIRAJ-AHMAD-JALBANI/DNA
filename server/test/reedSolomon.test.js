const test = require('node:test');
const assert = require('node:assert/strict');
const {
  encodeCodeword,
  correctCodeword,
  encodeBuffer,
  decodeBuffer,
} = require('../src/research/reedSolomon');

test('Reed-Solomon codeword round trips and supports empty payloads', () => {
  for (const payload of [Buffer.alloc(0), Buffer.from([0]), Buffer.from('DNA storage')]) {
    const encoded = encodeBuffer(payload, 16);
    const decoded = decodeBuffer(encoded.codewords, {
      parityLength: encoded.parityLength,
      originalByteLength: encoded.originalByteLength,
    });
    assert.deepEqual(decoded, payload);
  }
});

test('Reed-Solomon corrects symbol errors up to half the parity length', () => {
  const payload = Buffer.from('GF(256) correction');
  const codeword = encodeCodeword(payload, 10);
  const damaged = Buffer.from(codeword);
  damaged[0] ^= 0x53;
  damaged[5] ^= 0xA7;
  damaged[damaged.length - 1] ^= 0x19;

  const result = correctCodeword(damaged, 10);
  assert.deepEqual(result.data, payload);
  assert.deepEqual(result.correctedCodeword, codeword);
  assert.equal(result.correctedSymbols, 3);
});

test('Reed-Solomon correction works across varying parity sizes and symbol positions', () => {
  for (const parityLength of [2, 4, 8, 16, 32]) {
    const payload = Buffer.from(Array.from({ length: 60 }, (_, index) => (index * 37 + parityLength) & 0xff));
    const codeword = encodeCodeword(payload, parityLength);
    const damaged = Buffer.from(codeword);
    const errorCount = parityLength / 2;
    for (let index = 0; index < errorCount; index += 1) {
      const position = (index * 29 + parityLength) % damaged.length;
      damaged[position] ^= (index * 43 + 1) & 0xff;
    }

    const result = correctCodeword(damaged, parityLength);
    assert.deepEqual(result.correctedCodeword, codeword, `parity length ${parityLength}`);
  }
});

test('Reed-Solomon corrects known erasures up to the parity length', () => {
  const payload = Buffer.from('known erasures');
  const codeword = encodeCodeword(payload, 6);
  const damaged = Buffer.from(codeword);
  const erasurePositions = [1, 4, codeword.length - 1];
  for (const [index, position] of erasurePositions.entries()) damaged[position] ^= index + 7;

  const result = correctCodeword(damaged, 6, { erasurePositions });
  assert.deepEqual(result.data, payload);
  assert.deepEqual(result.correctedCodeword, codeword);
  assert.equal(result.correctedSymbols, erasurePositions.length);
});

test('Reed-Solomon reports unsupported error patterns rather than claiming recovery', () => {
  const codeword = encodeCodeword(Buffer.from('cannot correct this'), 4);
  const damaged = Buffer.from(codeword);
  for (let index = 0; index < 3; index += 1) damaged[index] ^= 0x30 + index;

  assert.throws(() => correctCodeword(damaged, 4), /correction capacity|verify the codeword|locations/i);
});

test('Reed-Solomon validates parity, codeword, and erasure metadata', () => {
  assert.throws(() => encodeCodeword(Buffer.from('x'), 0), /parity length/i);
  assert.throws(() => encodeCodeword(Buffer.alloc(250), 10), /255 symbols/i);
  const codeword = encodeCodeword(Buffer.from('x'), 4);
  assert.throws(() => correctCodeword(codeword, 4, { erasurePositions: [0, 0] }), /unique/i);
  assert.throws(() => correctCodeword(codeword, 4, { erasurePositions: [codeword.length] }), /valid codeword/i);
});
