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
    const byteStart = Math.floor(offset / 4);
    const byteEnd = Math.ceil((offset + nucleotideLength) / 4);
    chunks.push({
      chunkIndex: index,
      sequenceId: `chunk-${String(index + 1).padStart(6, '0')}`,
      sequence: chunkSequence,
      nucleotideOffset: offset,
      nucleotideLength,
      originalByteOffset: byteStart,
      originalByteLength: byteEnd - byteStart,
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
    chunkSize,
    expectedChunkCount: chunks.length,
    totalNucleotideLength: sequence.length,
    encodingTimeMs: Number(process.hrtime.bigint() - startedAt) / 1e6,
  };
}

function encodeDNAFromBuffer(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('DNA encoding requires a Node.js Buffer.');
  const binaryLength = buffer.length * 8;
  const chunkSize = Number.isInteger(options.chunkSize) && options.chunkSize > 0
    ? options.chunkSize
    : 4096;
  const startedAt = process.hrtime.bigint();
  const nucleotideChunks = [];
  let nucleotideOffset = 0;

  for (let byteIndex = 0; byteIndex < buffer.length; byteIndex += 1) {
    const value = buffer[byteIndex];
    const bytesNucleotides = [
      mapping[((value >> 6) & 3).toString(2).padStart(2, '0')],
      mapping[((value >> 4) & 3).toString(2).padStart(2, '0')],
      mapping[((value >> 2) & 3).toString(2).padStart(2, '0')],
      mapping[(value & 3).toString(2).padStart(2, '0')],
    ].join('');

    let remaining = bytesNucleotides;
    while (remaining.length > 0) {
      let chunk = nucleotideChunks[nucleotideChunks.length - 1];
      if (!chunk || chunk.sequence.length >= chunkSize) {
        chunk = {
          chunkIndex: nucleotideChunks.length,
          sequenceId: `chunk-${String(nucleotideChunks.length + 1).padStart(6, '0')}`,
          sequence: '',
          nucleotideOffset,
          nucleotideLength: 0,
          paddingLength: 0,
        };
        nucleotideChunks.push(chunk);
      }
      const available = chunkSize - chunk.sequence.length;
      const accepted = remaining.slice(0, available);
      chunk.sequence += accepted;
      chunk.nucleotideLength += accepted.length;
      nucleotideOffset += accepted.length;
      remaining = remaining.slice(accepted.length);
    }
  }

  if (nucleotideChunks.length === 0) {
    nucleotideChunks.push({
      chunkIndex: 0,
      sequenceId: 'chunk-000001',
      sequence: '',
      nucleotideOffset: 0,
      nucleotideLength: 0,
      paddingLength: 0,
    });
  }

  const sequenceLength = nucleotideOffset;
  return {
    sequence: options.includeSequence
      ? nucleotideChunks.map((chunk) => chunk.sequence).join('')
      : null,
    chunks: nucleotideChunks.map((chunk) => {
      const byteStart = Math.floor(chunk.nucleotideOffset / 4);
      const byteEnd = Math.ceil((chunk.nucleotideOffset + chunk.nucleotideLength) / 4);
      return {
        ...chunk,
        originalByteOffset: byteStart,
        originalByteLength: byteEnd - byteStart,
        paddingLength: 0,
      };
    }),
    mapping,
    paddingLength: 0,
    chunkSize,
    expectedChunkCount: nucleotideChunks.length,
    totalNucleotideLength: sequenceLength,
    encodingTimeMs: Number(process.hrtime.bigint() - startedAt) / 1e6,
  };
}

function decodeDNA(chunks, metadata = {}) {
  if (!Array.isArray(chunks)) throw new Error('DNA decoding requires an ordered chunk array.');

  const startedAt = process.hrtime.bigint();
  const ordered = [...chunks];
  if (ordered.length === 0) throw new Error('DNA decoding requires at least one chunk.');

  if (ordered.length !== new Set(ordered.map((chunk) => chunk.chunkIndex)).size) {
    throw new Error('DNA chunks contain duplicate chunk indices.');
  }

  let cumulativeNucleotideOffset = 0;
  for (let index = 0; index < ordered.length; index += 1) {
    const chunk = ordered[index];
    if (chunk.chunkIndex !== index) throw new Error('DNA chunk ordering is incomplete or inconsistent.');
    if (typeof chunk.sequence !== 'string' || !/^[ACGT]*$/.test(chunk.sequence)) {
      throw new Error(`Chunk ${index} contains invalid nucleotide characters.`);
    }
    if (!Number.isSafeInteger(chunk.nucleotideOffset) ||
        !Number.isSafeInteger(chunk.nucleotideLength)) {
      throw new Error(`Chunk ${index} has missing nucleotide metadata.`);
    }
    if (chunk.nucleotideOffset !== cumulativeNucleotideOffset) {
      throw new Error(`Chunk ${index} has an inconsistent nucleotide offset.`);
    }
    if (chunk.nucleotideLength !== chunk.sequence.length) {
      throw new Error(`Chunk ${index} has an inconsistent nucleotide length.`);
    }
    if (Number.isSafeInteger(chunk.originalByteOffset) &&
        Number.isSafeInteger(chunk.originalByteLength)) {
      const byteStart = Math.floor(chunk.nucleotideOffset / 4);
      const byteEnd = Math.ceil((chunk.nucleotideOffset + chunk.nucleotideLength) / 4);
      if (chunk.originalByteOffset !== byteStart ||
          chunk.originalByteLength !== byteEnd - byteStart) {
        throw new Error(`Chunk ${index} has inconsistent byte range metadata.`);
      }
    }
    cumulativeNucleotideOffset += chunk.nucleotideLength;
  }

  const sequence = ordered.map((chunk) => chunk.sequence).join('');
  const originalBitLength = Number(metadata.originalBitLength);
  if (!Number.isSafeInteger(originalBitLength) || originalBitLength < 0) {
    throw new Error('DNA decoding metadata has an invalid original bit length.');
  }
  const originalByteLength = Number(metadata.originalByteLength);
  if (!Number.isSafeInteger(originalByteLength) ||
      originalByteLength < 0 ||
      originalByteLength * 8 !== originalBitLength) {
    throw new Error('DNA decoding metadata has inconsistent byte and bit lengths.');
  }
  const paddingLength = Number.isInteger(metadata.paddingLength) ? metadata.paddingLength : null;
  if (paddingLength === null || paddingLength !== (2 - (originalBitLength % 2)) % 2 ||
      paddingLength < 0 || paddingLength > 1) {
    throw new Error('DNA decoding metadata has an invalid padding length.');
  }
  const expectedNucleotideLength = (originalBitLength + paddingLength) / 2;
  if (sequence.length !== expectedNucleotideLength) {
    throw new Error('DNA sequence length is inconsistent with original bit and padding metadata.');
  }
  if (metadata.totalNucleotideLength !== undefined &&
      Number(metadata.totalNucleotideLength) !== sequence.length) {
    throw new Error('Persisted total nucleotide length is inconsistent.');
  }
  if (metadata.expectedChunkCount !== undefined &&
      Number(metadata.expectedChunkCount) !== ordered.length) {
    throw new Error('Persisted DNA chunk count is inconsistent.');
  }
  if (metadata.chunkSize !== undefined) {
    const chunkSize = Number(metadata.chunkSize);
    if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) {
      throw new Error('DNA decoding metadata has an invalid chunk size.');
    }
    for (let index = 0; index < ordered.length - 1; index += 1) {
      if (ordered[index].nucleotideLength !== chunkSize) {
        throw new Error(`Chunk ${index} is shorter than the configured chunk size.`);
      }
    }
  }
  if (paddingLength > 0) {
    const lastNucleotide = ordered[ordered.length - 1].sequence.slice(-1);
    if (!lastNucleotide || reverseMapping[lastNucleotide][1] !== '0') {
      throw new Error('DNA padding values are inconsistent.');
    }
  }
  let bitString = '';
  for (const nucleotide of sequence) bitString += reverseMapping[nucleotide];

  if (paddingLength > 0) bitString = bitString.slice(0, -paddingLength);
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

module.exports = { encodeDNA, encodeDNAFromBuffer, decodeDNA, mapping, reverseMapping };
