const test = require('node:test');
const assert = require('node:assert/strict');
const { bufferToBinary } = require('../src/research/binary');
const { encodeDNA, decodeDNA } = require('../src/research/dna');
const { calculateSha256, verifyRecovery } = require('../src/research/integrity');

test('binary conversion preserves leading zeroes and byte order', () => {
  const result = bufferToBinary(Buffer.from([0, 255, 1]));
  assert.equal(result.binary, '000000001111111100000001');
  assert.equal(result.byteLength, 3);
  assert.equal(result.bitLength, 24);
});

test('binary conversion supports empty buffers', () => {
  const result = bufferToBinary(Buffer.alloc(0));
  assert.equal(result.binary, '');
  assert.equal(result.byteLength, 0);
  assert.equal(result.bitLength, 0);
});

test('known DNA mapping is exact', () => {
  const encoded = encodeDNA('00011011', { chunkSize: 2 });
  assert.equal(encoded.sequence, 'ACGT');
  assert.equal(encoded.chunks.length, 2);
  const decoded = decodeDNA(
    encoded.chunks.map(({ chunkIndex, sequence }) => ({ chunkIndex, sequence })),
    { paddingLength: encoded.paddingLength, originalBitLength: 8, originalByteLength: 1 },
  );
  assert.deepEqual([...decoded.buffer], [27]);
});

test('DNA round trip works for empty, text, and random binary buffers', () => {
  const buffers = [
    Buffer.alloc(0),
    Buffer.from('DNA as data storage', 'utf8'),
    Buffer.from([0, 1, 127, 128, 255]),
    Buffer.from(Array.from({ length: 4097 }, (_, index) => index % 256)),
  ];

  for (const original of buffers) {
    const binary = bufferToBinary(original);
    const encoded = encodeDNA(binary.binary, { chunkSize: 17 });
    const decoded = decodeDNA(
      encoded.chunks.map(({ chunkIndex, sequence }) => ({ chunkIndex, sequence })),
      {
        paddingLength: encoded.paddingLength,
        originalBitLength: binary.bitLength,
        originalByteLength: binary.byteLength,
      },
    );
    assert.deepEqual(decoded.buffer, original);
  }
});

test('decoder rejects invalid nucleotides and chunk gaps', () => {
  assert.throws(() =>
    decodeDNA([{ chunkIndex: 0, sequence: 'ACGX' }], {
      paddingLength: 0,
      originalBitLength: 8,
      originalByteLength: 1,
    }),
  );

  assert.throws(() =>
    decodeDNA([{ chunkIndex: 1, sequence: 'ACGT' }], {
      paddingLength: 0,
      originalBitLength: 8,
      originalByteLength: 1,
    }),
  );
});

test('SHA-256 verification distinguishes matching and mismatching content', () => {
  const original = Buffer.from('same length');
  const recovered = Buffer.from('same length');
  assert.equal(verifyRecovery(original, recovered).success, true);
  assert.equal(calculateSha256(original).length, 64);
  assert.equal(verifyRecovery(original, Buffer.from('other bytes')).success, false);
});
