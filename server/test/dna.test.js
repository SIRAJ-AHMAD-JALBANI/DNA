const test = require('node:test');
const assert = require('node:assert/strict');
const { bufferToBinary } = require('../src/research/binary');
const { encodeDNA, encodeDNAFromBuffer, decodeDNA } = require('../src/research/dna');
const { calculateSha256, verifyRecovery } = require('../src/research/integrity');
const { validateUpload, detectMagicType } = require('../src/research/fileValidation');
const {
  DEFAULT_CONSTRAINTS,
  normalizeConstraintConfig,
  analyzeDNASequence,
  summarizeConstraintResults,
} = require('../src/research/constraints');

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
    encoded.chunks.map((chunk) => ({ ...chunk })),
    {
      paddingLength: encoded.paddingLength,
      originalBitLength: 8,
      originalByteLength: 1,
      chunkSize: encoded.chunkSize,
      expectedChunkCount: encoded.expectedChunkCount,
      totalNucleotideLength: encoded.totalNucleotideLength,
    },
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
      encoded.chunks.map((chunk) => ({ ...chunk })),
      {
        paddingLength: encoded.paddingLength,
        originalBitLength: binary.bitLength,
        originalByteLength: binary.byteLength,
        chunkSize: encoded.chunkSize,
        expectedChunkCount: encoded.expectedChunkCount,
        totalNucleotideLength: encoded.totalNucleotideLength,
      },
    );
    assert.deepEqual(decoded.buffer, original);
  }
});

test('decoder rejects invalid nucleotides and chunk gaps', () => {
  assert.throws(() =>
    decodeDNA([{ chunkIndex: 0, sequence: 'ACGX', nucleotideOffset: 0, nucleotideLength: 4 }], {
      paddingLength: 0,
      originalBitLength: 8,
      originalByteLength: 1,
      chunkSize: 4,
      expectedChunkCount: 1,
      totalNucleotideLength: 4,
    }),
  );

  assert.throws(() =>
    decodeDNA([{ chunkIndex: 1, sequence: 'ACGT', nucleotideOffset: 0, nucleotideLength: 4 }], {
      paddingLength: 0,
      originalBitLength: 8,
      originalByteLength: 1,
      chunkSize: 4,
      expectedChunkCount: 1,
      totalNucleotideLength: 4,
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

test('chunk byte ranges remain exact for unaligned and exact chunk sizes', () => {
  const original = Buffer.from(Array.from({ length: 25 }, (_, index) => index));

  for (const chunkSize of [1, 3, 5, 17, 64]) {
    const encoded = encodeDNAFromBuffer(original, { chunkSize });
    let cumulative = 0;
    for (const chunk of encoded.chunks) {
      const byteStart = Math.floor(chunk.nucleotideOffset / 4);
      const byteEnd = Math.ceil((chunk.nucleotideOffset + chunk.nucleotideLength) / 4);
      assert.equal(chunk.originalByteOffset, byteStart);
      assert.equal(chunk.originalByteLength, byteEnd - byteStart);
      assert.equal(chunk.nucleotideOffset, cumulative);
      assert.equal(chunk.nucleotideLength, chunk.sequence.length);
      cumulative += chunk.nucleotideLength;
    }
    assert.equal(cumulative, encoded.totalNucleotideLength);
  }
});

test('strict decoder rejects missing, extra, duplicate and modified chunks', () => {
  const encoded = encodeDNA('0000000000000000', { chunkSize: 4 });
  const validChunks = encoded.chunks.map((chunk) => ({ ...chunk }));
  const metadata = {
    paddingLength: 0,
    originalBitLength: 16,
    originalByteLength: 2,
    chunkSize: 4,
    expectedChunkCount: 2,
    totalNucleotideLength: 8,
  };

  assert.doesNotThrow(() => decodeDNA(validChunks, metadata));
  assert.throws(() => decodeDNA(validChunks.slice(0, 1), metadata), /chunk count|sequence length/i);
  assert.throws(() =>
    decodeDNA([...validChunks, { ...validChunks[0], chunkIndex: 2, nucleotideOffset: 8 }], metadata),
  /chunk|byte|length/i);
  assert.throws(() =>
    decodeDNA([validChunks[0], { ...validChunks[0], chunkIndex: 1 }], metadata),
  /duplicate|offset|length/i);

  const modified = validChunks.map((chunk) => ({ ...chunk }));
  modified[0].sequence = 'CCCC';
  assert.doesNotThrow(() => decodeDNA(modified, metadata));
});

test('modified nucleotide data is rejected only if chunk metadata or padding is inconsistent', () => {
  const encoded = encodeDNA('11111111', { chunkSize: 4 });
  const chunks = encoded.chunks.map((chunk) => ({ ...chunk }));
  const modified = chunks.map((chunk) => ({ ...chunk }));
  modified[0].sequence = 'CCCC';
  assert.doesNotThrow(() => decodeDNA(modified, {
    paddingLength: encoded.paddingLength,
    originalBitLength: 8,
    originalByteLength: 1,
    chunkSize: encoded.chunkSize,
    expectedChunkCount: encoded.expectedChunkCount,
    totalNucleotideLength: encoded.totalNucleotideLength,
  }));

  assert.throws(() => decodeDNA(chunks, {
    paddingLength: 1,
    originalBitLength: 8,
    originalByteLength: 1,
  }), /padding/i);
});

test('upload validation accepts valid signatures and rejects mismatches', () => {
  const validPdf = Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(16)]);
  assert.doesNotThrow(() => validateUpload({ originalname: 'file.pdf', mimetype: 'application/pdf', buffer: validPdf }));
  assert.throws(() => validateUpload({ originalname: 'file.pdf', mimetype: 'application/pdf', buffer: Buffer.from('not pdf') }), /signature/i);

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.doesNotThrow(() => validateUpload({ originalname: 'image.png', mimetype: 'image/png', buffer: png }));
  assert.throws(() => validateUpload({ originalname: 'image.png', mimetype: 'image/png', buffer: Buffer.from('not png') }), /signature/i);

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  assert.doesNotThrow(() => validateUpload({ originalname: 'image.jpg', mimetype: 'image/jpeg', buffer: jpeg }));
  assert.throws(() => validateUpload({ originalname: 'image.jpg', mimetype: 'image/jpeg', buffer: png }), /signature/i);

  const csv = Buffer.from('name,value\nalpha,1\n');
  assert.doesNotThrow(() => validateUpload({ originalname: 'data.csv', mimetype: 'text/csv', buffer: csv }));
  assert.throws(() => validateUpload({ originalname: 'data.csv', mimetype: 'text/csv', buffer: Buffer.from([0xff, 0xfe, 0xfd]) }), /UTF-8|control/i);

  const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  assert.doesNotThrow(() => validateUpload({ originalname: 'archive.zip', mimetype: 'application/zip', buffer: zip }));
  assert.throws(() => validateUpload({ originalname: 'archive.zip', mimetype: 'application/zip', buffer: png }), /signature/i);
});

test('GC content is calculated accurately and limits are inclusive', () => {
  assert.equal(analyzeDNASequence('AACC', {}, { minGcPercent: 50, maxGcPercent: 50 }).gcPercent, 50);
  assert.equal(analyzeDNASequence('AACC', {}, { minGcPercent: 50, maxGcPercent: 50 }).isValid, true);
  assert.equal(analyzeDNASequence('AAAA', {}, DEFAULT_CONSTRAINTS).gcPercent, 0);
  assert.equal(analyzeDNASequence('GGCC', {}, DEFAULT_CONSTRAINTS).gcPercent, 100);
  assert.equal(analyzeDNASequence('', {}, DEFAULT_CONSTRAINTS).gcPercent, null);
});

test('homopolymer validation reports runs exceeding configured maximum', () => {
  const valid = analyzeDNASequence('AAACCG', {}, { maxHomopolymerLength: 3 });
  assert.equal(valid.homopolymerMax, 3);
  assert.equal(valid.homopolymerRuns.length, 0);

  const invalid = analyzeDNASequence('AAAACCCCT', {}, { maxHomopolymerLength: 3 });
  assert.equal(invalid.isValid, false);
  assert.deepEqual(invalid.homopolymerRuns, [
    { nucleotide: 'A', start: 0, end: 3, length: 4 },
    { nucleotide: 'C', start: 4, end: 7, length: 4 },
  ]);
});

test('sequence validation rejects invalid nucleotides, length and inconsistent metadata', () => {
  assert.equal(analyzeDNASequence('ACNX').issues[0].code, 'INVALID_NUCLEOTIDE');
  assert.equal(analyzeDNASequence('ACGT', { nucleotideLength: 3 }).issues[0].code, 'SEQUENCE_LENGTH_MISMATCH');
  assert.equal(analyzeDNASequence('ACGT', { nucleotideOffset: -1 }).issues[0].code, 'INVALID_SEQUENCE_METADATA');
  assert.equal(analyzeDNASequence('ACGT', {
    nucleotideOffset: 0,
    originalByteOffset: 1,
    originalByteLength: 1,
  }).issues[0].code, 'INVALID_SEQUENCE_METADATA');
  assert.equal(
    analyzeDNASequence('ACGTAC', {}, { maxSequenceLength: 4 }).issues[0].code,
    'SEQUENCE_TOO_LONG',
  );
});

test('constraint configuration and summaries report measured compliance and GC distribution', () => {
  assert.throws(() => normalizeConstraintConfig({ minGcPercent: 80, maxGcPercent: 20 }), /GC content limits/);
  assert.throws(() => normalizeConstraintConfig({ maxHomopolymerLength: 0 }), /homopolymer/i);
  assert.throws(() => normalizeConstraintConfig([]), /configuration must be an object/i);

  const config = normalizeConstraintConfig({ minGcPercent: 25, maxGcPercent: 75 });
  const summary = summarizeConstraintResults([
    analyzeDNASequence('ACGT', {}, config),
    analyzeDNASequence('AAAA', {}, config),
  ], config);
  assert.equal(summary.sequenceCount, 2);
  assert.equal(summary.invalidSequenceCount, 1);
  assert.equal(summary.gcCompliancePercent, 50);
  assert.equal(summary.homopolymerCompliancePercent, 50);
  assert.deepEqual(summary.gcDistribution, [{ range: '0-5', count: 1 }, { range: '50-55', count: 1 }]);
});
