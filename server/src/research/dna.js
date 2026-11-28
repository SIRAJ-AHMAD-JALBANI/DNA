const mapping = Object.freeze({
  '00': 'A',
  '01': 'C',
  '10': 'G',
  '11': 'T',
});

const reverseMapping = Object.freeze({
  A: '00',
  C: '01',
  G: '10',
  T: '11',
});

function encodeDNA(binary, options = {}) {
  if (typeof binary !== 'string' || !/^[01]*$/.test(binary)) {
    throw new Error('DNA encoding requires a binary string containing only 0 and 1.');
  }

  const chunkSize = Number.isInteger(options.chunkSize) && options.chunkSize > 0
    ? options.chunkSize
    : 120;
  const startedAt = process.hrtime.bigint();
  const paddingLength = (2 - (binary.length % 2)) % 2;
  const paddedBinary = binary + '0'.repeat(paddingLength);
  let sequence = '';

  for (let index = 0; index < paddedBinary.length; index += 2) {
    const pair = paddedBinary.slice(index, index + 2);
    const nucleotide = mapping[pair];
    if (!nucleotide) throw new Error(`Unsupported 2-bit pair: ${pair}`);
    sequence += nucleotide;
  }

  const chunks = [];
  for (let offset = 0, index = 0; offset < sequence.length; offset += chunkSize, index += 1) {
    const nucleotideLength = Math.min(chunkSize, sequence.length - offset);
    const chunkSequence = sequence.slice(offset, offset + nucleotideLength);
    chunks.push({
      chunkIndex: index,
      sequenceId: `chunk-${String(index + 1).padStart(6, '0')}`,
      sequence: chunkSequence,
      nucleotideOffset: offset,
      nucleotideLength,
      originalByteOffset: Math.floor(offset / 4),
      originalByteLength: Math.ceil(nucleotideLength / 4),
      paddingLength: offset + nucleotideLength === sequence.length ? paddingLength : 0,
    });
  }

  if (sequence.length === 0) {
    chunks.push({
      chunkIndex: 0,
      sequenceId: 'chunk-000001',
      sequence: '',
      nucleotideOffset: 0,
      nucleotideLength: 0,
      originalByteOffset: 0,
      originalByteLength: 0,
      paddingLength: 0,
    });
  }

  return {
    sequence,
    chunks,
    mapping,
    paddingLength,
    encodingTimeMs: Number(process.hrtime.bigint() - startedAt) / 1e6,
  };
}

function decodeDNA(chunks, metadata = {}) {
  if (!Array.isArray(chunks)) throw new Error('DNA decoding requires an ordered chunk array.');

  const startedAt = process.hrtime.bigint();
  const ordered = [...chunks].sort((left, right) => left.chunkIndex - right.chunkIndex);
  if (ordered.length === 0) throw new Error('DNA decoding requires at least one chunk.');

  for (let index = 0; index < ordered.length; index += 1) {
    const chunk = ordered[index];
    if (chunk.chunkIndex !== index) throw new Error('DNA chunk ordering is incomplete or inconsistent.');
    if (typeof chunk.sequence !== 'string' || !/^[ACGT]*$/.test(chunk.sequence)) {
      throw new Error(`Chunk ${index} contains invalid nucleotide characters.`);
    }
  }

  const sequence = ordered.map((chunk) => chunk.sequence).join('');
  let bitString = '';
  for (const nucleotide of sequence) bitString += reverseMapping[nucleotide];

  const paddingLength = Number.isInteger(metadata.paddingLength) ? metadata.paddingLength : null;
  if (paddingLength === null || paddingLength < 0 || paddingLength > 1) {
    throw new Error('DNA decoding metadata has an invalid padding length.');
  }
  if (paddingLength > 0) bitString = bitString.slice(0, -paddingLength);

  const originalBitLength = Number(metadata.originalBitLength);
  if (!Number.isSafeInteger(originalBitLength) || originalBitLength < 0) {
    throw new Error('DNA decoding metadata has an invalid original bit length.');
  }
  if (bitString.length < originalBitLength) {
    throw new Error('DNA chunks are incomplete for the declared original bit length.');
  }
  bitString = bitString.slice(0, originalBitLength);
  if (bitString.length % 8 !== 0) throw new Error('DNA decoding did not reconstruct complete bytes.');

  const bytes = Buffer.alloc(bitString.length / 8);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(bitString.slice(index * 8, index * 8 + 8), 2);
  }

  if (bytes.length !== Number(metadata.originalByteLength)) {
    throw new Error('DNA decoding produced a byte length inconsistent with metadata.');
  }

  return {
    buffer: bytes,
    byteLength: bytes.length,
    decodingTimeMs: Number(process.hrtime.bigint() - startedAt) / 1e6,
  };
}

module.exports = { encodeDNA, decodeDNA, mapping, reverseMapping };
