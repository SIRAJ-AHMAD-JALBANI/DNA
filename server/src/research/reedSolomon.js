const FIELD_SIZE = 256;
const FIELD_POLYNOMIAL = 0x11d;
const MAX_CODEWORD_LENGTH = FIELD_SIZE - 1;

const exponent = new Uint8Array(MAX_CODEWORD_LENGTH * 2);
const logarithm = new Uint8Array(FIELD_SIZE);
for (let value = 1, index = 0; index < MAX_CODEWORD_LENGTH; index += 1) {
  exponent[index] = value;
  logarithm[value] = index;
  value <<= 1;
  if (value & FIELD_SIZE) value ^= FIELD_POLYNOMIAL;
}
for (let index = MAX_CODEWORD_LENGTH; index < exponent.length; index += 1) {
  exponent[index] = exponent[index - MAX_CODEWORD_LENGTH];
}

function multiply(left, right) {
  if (left === 0 || right === 0) return 0;
  return exponent[logarithm[left] + logarithm[right]];
}

function divide(numerator, denominator) {
  if (denominator === 0) throw new RangeError('Division by zero in GF(256).');
  if (numerator === 0) return 0;
  return exponent[(logarithm[numerator] - logarithm[denominator] + MAX_CODEWORD_LENGTH) % MAX_CODEWORD_LENGTH];
}

function power(value, degree) {
  if (!Number.isSafeInteger(degree)) throw new TypeError('Field exponent must be an integer.');
  if (degree === 0) return 1;
  if (value === 0) return degree < 0 ? 0 : 0;
  const index = (logarithm[value] * degree) % MAX_CODEWORD_LENGTH;
  return exponent[(index + MAX_CODEWORD_LENGTH) % MAX_CODEWORD_LENGTH];
}

function evaluatePolynomial(polynomial, value) {
  let result = polynomial[0];
  for (let index = 1; index < polynomial.length; index += 1) {
    result = multiply(result, value) ^ polynomial[index];
  }
  return result;
}

function multiplyPolynomials(left, right) {
  const product = new Uint8Array(left.length + right.length - 1);
  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      product[leftIndex + rightIndex] ^= multiply(left[leftIndex], right[rightIndex]);
    }
  }
  return product;
}

function validateParityLength(parityLength) {
  if (!Number.isSafeInteger(parityLength) || parityLength < 1 || parityLength >= FIELD_SIZE) {
    throw new RangeError('Reed-Solomon parity length must be between 1 and 255 symbols.');
  }
}

function generatorPolynomial(parityLength) {
  let generator = Uint8Array.of(1);
  for (let root = 0; root < parityLength; root += 1) {
    generator = multiplyPolynomials(generator, Uint8Array.of(1, power(2, root)));
  }
  return generator;
}

function encodeCodeword(data, parityLength) {
  validateParityLength(parityLength);
  if (!Buffer.isBuffer(data) && !(data instanceof Uint8Array)) {
    throw new TypeError('Reed-Solomon data must be a byte array.');
  }
  if (data.length + parityLength > MAX_CODEWORD_LENGTH) {
    throw new RangeError('Reed-Solomon codeword cannot exceed 255 symbols.');
  }

  const generator = generatorPolynomial(parityLength);
  const codeword = Uint8Array.from([...data, ...new Uint8Array(parityLength)]);
  for (let index = 0; index < data.length; index += 1) {
    const coefficient = codeword[index];
    if (coefficient === 0) continue;
    for (let generatorIndex = 1; generatorIndex < generator.length; generatorIndex += 1) {
      codeword[index + generatorIndex] ^=
        multiply(generator[generatorIndex], coefficient);
    }
  }
  codeword.set(data, 0);
  return Buffer.from(codeword);
}

function calculateSyndromes(codeword, parityLength) {
  const syndromes = new Uint8Array(parityLength);
  for (let index = 0; index < parityLength; index += 1) {
    syndromes[index] = evaluatePolynomial(codeword, power(2, index));
  }
  return syndromes;
}

function findErrorLocator(syndromes) {
  const locator = new Uint8Array(syndromes.length + 1);
  const previous = new Uint8Array(syndromes.length + 1);
  locator[0] = 1;
  previous[0] = 1;
  let errorCount = 0;
  let shift = 1;
  let previousDiscrepancy = 1;

  for (let syndromeIndex = 0; syndromeIndex < syndromes.length; syndromeIndex += 1) {
    let discrepancy = syndromes[syndromeIndex];
    for (let index = 1; index <= errorCount; index += 1) {
      discrepancy ^= multiply(locator[index], syndromes[syndromeIndex - index]);
    }

    if (discrepancy === 0) {
      shift += 1;
      continue;
    }

    const savedLocator = locator.slice();
    const scale = divide(discrepancy, previousDiscrepancy);
    for (let index = 0; index + shift < locator.length; index += 1) {
      if (previous[index] !== 0) locator[index + shift] ^= multiply(scale, previous[index]);
    }

    if (2 * errorCount <= syndromeIndex) {
      errorCount = syndromeIndex + 1 - errorCount;
      previous.set(savedLocator);
      previousDiscrepancy = discrepancy;
      shift = 1;
    } else {
      shift += 1;
    }
  }

  if (errorCount === 0 || 2 * errorCount > syndromes.length) {
    throw new Error('Reed-Solomon error pattern exceeds the correction capacity.');
  }
  return { locator: locator.slice(0, errorCount + 1), errorCount };
}

function solveMagnitudes(locations, syndromes) {
  const size = locations.length;
  const matrix = Array.from({ length: size }, (_, row) => {
    const values = locations.map((location) => power(location, row));
    values.push(syndromes[row]);
    return values;
  });

  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    while (pivot < size && matrix[pivot][column] === 0) pivot += 1;
    if (pivot === size) throw new Error('Unable to solve Reed-Solomon error magnitudes.');
    [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];

    const pivotValue = matrix[column][column];
    for (let entry = column; entry <= size; entry += 1) {
      matrix[column][entry] = divide(matrix[column][entry], pivotValue);
    }

    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = matrix[row][column];
      if (factor === 0) continue;
      for (let entry = column; entry <= size; entry += 1) {
        matrix[row][entry] ^= multiply(factor, matrix[column][entry]);
      }
    }
  }

  return matrix.map((row) => row[size]);
}

function correctCodeword(received, parityLength, options = {}) {
  validateParityLength(parityLength);
  if (!Buffer.isBuffer(received) && !(received instanceof Uint8Array)) {
    throw new TypeError('Reed-Solomon codeword must be a byte array.');
  }
  if (received.length > MAX_CODEWORD_LENGTH || received.length <= parityLength) {
    throw new RangeError('Reed-Solomon codeword length is invalid for this parity size.');
  }

  const corrected = Uint8Array.from(received);
  const syndromes = calculateSyndromes(corrected, parityLength);
  const erasures = options.erasurePositions || [];
  if (!Array.isArray(erasures) || new Set(erasures).size !== erasures.length ||
      erasures.some((position) => !Number.isSafeInteger(position) || position < 0 || position >= corrected.length)) {
    throw new RangeError('Erasure positions must be unique valid codeword indices.');
  }
  if (erasures.length > parityLength) {
    throw new Error('Reed-Solomon erasure pattern exceeds the parity capacity.');
  }
  if (syndromes.every((syndrome) => syndrome === 0)) {
    return { data: Buffer.from(corrected.subarray(0, corrected.length - parityLength)), correctedCodeword: Buffer.from(corrected), correctedSymbols: 0 };
  }

  let positions;
  if (erasures.length > 0) {
    positions = erasures;
  } else {
    const { locator, errorCount } = findErrorLocator(syndromes);
    positions = [];
    for (let position = 0; position < corrected.length; position += 1) {
      const location = power(2, corrected.length - 1 - position);
      const inverseLocation = power(location, -1);
      let value = 0;
      for (let index = locator.length - 1; index >= 0; index -= 1) {
        value = multiply(value, inverseLocation) ^ locator[index];
      }
      if (value === 0) positions.push(position);
    }
    if (positions.length !== errorCount) {
      throw new Error('Reed-Solomon error locations could not be resolved.');
    }
  }

  const locations = positions.map((position) => power(2, corrected.length - 1 - position));
  const magnitudes = solveMagnitudes(locations, syndromes);
  for (let index = 0; index < positions.length; index += 1) {
    corrected[positions[index]] ^= magnitudes[index];
  }

  if (calculateSyndromes(corrected, parityLength).some((syndrome) => syndrome !== 0)) {
    throw new Error('Reed-Solomon correction could not verify the codeword.');
  }

  return {
    data: Buffer.from(corrected.subarray(0, corrected.length - parityLength)),
    correctedCodeword: Buffer.from(corrected),
    correctedSymbols: positions.length,
  };
}

function encodeBuffer(data, parityLength) {
  validateParityLength(parityLength);
  if (!Buffer.isBuffer(data)) throw new TypeError('Reed-Solomon data must be a Buffer.');
  const dataBlockSize = MAX_CODEWORD_LENGTH - parityLength;
  const codewords = [];
  for (let offset = 0; offset < data.length; offset += dataBlockSize) {
    codewords.push(encodeCodeword(data.subarray(offset, offset + dataBlockSize), parityLength));
  }
  return { codewords, dataBlockSize, parityLength, originalByteLength: data.length };
}

function decodeBuffer(codewords, metadata, options = {}) {
  if (!Array.isArray(codewords)) throw new TypeError('Reed-Solomon decoding requires a codeword array.');
  const parityLength = metadata?.parityLength;
  validateParityLength(parityLength);
  if (codewords.length === 0 && metadata?.originalByteLength === 0) return Buffer.alloc(0);
  if (codewords.length === 0) throw new TypeError('Reed-Solomon decoding requires at least one codeword.');
  const dataBlocks = codewords.map((codeword, index) => {
    const erasures = options.erasuresByBlock?.[index] || [];
    return correctCodeword(codeword, parityLength, { erasurePositions: erasures }).data;
  });
  const recovered = Buffer.concat(dataBlocks);
  if (!Number.isSafeInteger(metadata.originalByteLength) ||
      metadata.originalByteLength < 0 ||
      metadata.originalByteLength > recovered.length) {
    throw new RangeError('Original byte length metadata is invalid.');
  }
  return recovered.subarray(0, metadata.originalByteLength);
}

module.exports = {
  FIELD_POLYNOMIAL,
  MAX_CODEWORD_LENGTH,
  encodeCodeword,
  correctCodeword,
  encodeBuffer,
  decodeBuffer,
};
