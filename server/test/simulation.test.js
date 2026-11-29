const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSimulationConfig, simulateErrors } = require('../src/research/simulation');

const sequences = [{ chunkIndex: 0, sequence: 'ACGTACGT' }];

test('substitution replaces original bases without changing sequence length', () => {
  const result = simulateErrors(sequences, {
    errorTypes: ['SUBSTITUTION'],
    substitutionRate: 1,
    seed: 1,
  });
  const chunk = result.chunks[0];
  assert.equal(chunk.corruptedSequence.length, sequences[0].sequence.length);
  assert.notEqual(chunk.corruptedSequence, sequences[0].sequence);
  assert.equal(chunk.substitutionCount, sequences[0].sequence.length);
});

test('insertion and deletion rates produce the expected sequence lengths', () => {
  const inserted = simulateErrors(sequences, {
    errorTypes: ['INSERTION'],
    insertionRate: 1,
    seed: 2,
  });
  assert.equal(inserted.chunks[0].corruptedSequence.length, 16);
  assert.equal(inserted.chunks[0].insertionCount, 8);

  const deleted = simulateErrors(sequences, {
    errorTypes: ['DELETION'],
    deletionRate: 1,
    seed: 2,
  });
  assert.equal(deleted.chunks[0].corruptedSequence, '');
  assert.equal(deleted.chunks[0].deletionCount, 8);
});

test('dropout removes the whole strand and records the lost chunk', () => {
  const result = simulateErrors(sequences, {
    errorTypes: ['DROPOUT'],
    dropoutRate: 1,
    seed: 3,
  });
  assert.equal(result.chunks[0].isDropped, true);
  assert.equal(result.chunks[0].corruptedSequence, '');
  assert.equal(result.statistics.droppedStrandCount, 1);
});

test('combined simulations are reproducible and never mutate original sequences', () => {
  const original = sequences.map((chunk) => ({ ...chunk }));
  const config = {
    errorTypes: ['SUBSTITUTION', 'INSERTION', 'DELETION', 'DROPOUT'],
    substitutionRate: 0.2,
    insertionRate: 0.2,
    deletionRate: 0.2,
    dropoutRate: 0.2,
    seed: 9182,
  };
  const first = simulateErrors(sequences, config);
  const second = simulateErrors(sequences, config);
  assert.deepEqual(first, second);
  assert.deepEqual(sequences, original);
  assert.equal(first.statistics.inputNucleotideCount, 8);
  assert.equal(
    first.statistics.outputNucleotideCount,
    first.chunks.reduce((total, chunk) => total + chunk.corruptedSequence.length, 0),
  );
});

test('simulation configuration rejects invalid rates, types, and seeds', () => {
  assert.throws(() => normalizeSimulationConfig({ errorTypes: [], seed: 1 }), /select one or more/i);
  assert.throws(() => normalizeSimulationConfig({ errorTypes: ['UNKNOWN'], seed: 1 }), /select one or more/i);
  assert.throws(() => normalizeSimulationConfig({ errorTypes: ['SUBSTITUTION'], seed: -1 }), /seed/i);
  assert.throws(() => normalizeSimulationConfig({
    errorTypes: ['SUBSTITUTION'],
    substitutionRate: 1.1,
    seed: 1,
  }), /probability/i);
  assert.throws(() => normalizeSimulationConfig({
    errorTypes: ['SUBSTITUTION'],
    insertionRate: 0.1,
    seed: 1,
  }), /must be zero/i);
  assert.throws(() => simulateErrors([{ sequence: 'ACNX' }], {
    errorTypes: ['SUBSTITUTION'],
    seed: 1,
  }), /must contain only/i);
});
