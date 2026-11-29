const test = require('node:test');
const assert = require('node:assert/strict');
const {
  claimNextEvaluationTrial,
  recoverStaleEvaluationTrials,
} = require('../src/research/algorithmRunner');

function createWorkerPrisma(trials, evaluation = { id: 1, status: 'RUNNING' }) {
  const rows = trials.map((trial) => ({
    evaluationId: evaluation.id,
    method: 'BASELINE',
    conditionKey: 'DROPOUT:1',
    condition: { channelType: 'DROPOUT', requestedRate: 0.01 },
    metrics: null,
    details: null,
    reasonCode: null,
    reasonMessage: null,
    completedAt: null,
    ...trial,
    evaluation,
    experiment: {
      publicId: 'dataset-public-id',
      uploadedFile: { sizeBytes: 4 },
    },
  }));
  const matches = (row, where) => {
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.status !== undefined && row.status !== where.status) return false;
    if (where.attemptCount !== undefined && typeof where.attemptCount === 'number' &&
        row.attemptCount !== where.attemptCount) return false;
    if (where.attemptCount?.lt !== undefined && row.attemptCount >= where.attemptCount.lt) return false;
    if (where.startedAt?.lte && row.startedAt > where.startedAt.lte) return false;
    if (where.startedAt instanceof Date && row.startedAt.getTime() !== where.startedAt.getTime()) return false;
    return true;
  };
  const evaluationTrial = {
    findMany: async ({ where }) => rows.filter((row) =>
      matches(row, where) &&
      (!where.evaluation?.status?.in || where.evaluation.status.in.includes(evaluation.status))),
    findFirst: async ({ where }) => {
      const row = rows.find((candidate) =>
        matches(candidate, where) &&
        (!where.evaluation?.status?.in || where.evaluation.status.in.includes(evaluation.status)));
      return row ? { id: row.id, evaluationId: row.evaluationId, attemptCount: row.attemptCount } : null;
    },
    count: async ({ where }) => rows.filter((row) => matches(row, where)).length,
    updateMany: async ({ where, data }) => {
      const row = rows.find((candidate) => matches(candidate, where));
      if (!row) return { count: 0 };
      for (const [key, value] of Object.entries(data)) {
        row[key] = value?.increment !== undefined ? row[key] + value.increment : value;
      }
      return { count: 1 };
    },
  };
  const researchEvaluation = {
    updateMany: async ({ where, data }) => {
      if (where.id !== evaluation.id ||
          (where.status && where.status !== evaluation.status)) return { count: 0 };
      Object.assign(evaluation, data);
      return { count: 1 };
    },
    update: async ({ where, data }) => {
      assert.equal(where.id, evaluation.id);
      for (const [key, value] of Object.entries(data)) {
        evaluation[key] = value?.increment !== undefined ? (evaluation[key] || 0) + value.increment : value;
      }
      return evaluation;
    },
  };
  const prisma = {
    evaluationTrial,
    researchEvaluation,
    $transaction: async (callback) => callback(prisma),
  };
  return { prisma, rows, evaluation };
}

test('requeues an expired RUNNING trial and preserves a non-expired RUNNING trial', async () => {
  const now = Date.now();
  const stale = {
    id: 1,
    status: 'RUNNING',
    attemptCount: 1,
    startedAt: new Date(now - 60_000),
  };
  const fresh = {
    id: 2,
    status: 'RUNNING',
    attemptCount: 1,
    startedAt: new Date(now - 1_000),
  };
  const { prisma, rows } = createWorkerPrisma([stale, fresh]);
  const recovered = await recoverStaleEvaluationTrials(prisma, {
    staleTimeoutMs: 10_000,
    maxAttempts: 3,
  });

  assert.deepEqual(recovered, { requeuedCount: 1, failedCount: 0 });
  assert.equal(rows[0].status, 'PENDING');
  assert.equal(rows[0].attemptCount, 1);
  assert.equal(rows[0].startedAt, null);
  assert.equal(rows[1].status, 'RUNNING');
});

test('marks an expired trial failed after the configured attempt limit and completes evaluation', async () => {
  const { prisma, rows, evaluation } = createWorkerPrisma([{
    id: 3,
    status: 'RUNNING',
    attemptCount: 3,
    startedAt: new Date(Date.now() - 60_000),
  }]);

  const recovered = await recoverStaleEvaluationTrials(prisma, {
    staleTimeoutMs: 10_000,
    maxAttempts: 3,
  });
  assert.deepEqual(recovered, { requeuedCount: 0, failedCount: 1 });
  assert.equal(rows[0].status, 'FAILED');
  assert.equal(rows[0].reasonCode, 'RETRY_LIMIT_EXCEEDED');
  assert.equal(evaluation.failedTrialCount, 1);
  assert.equal(evaluation.status, 'COMPLETED');
});

test('concurrent stale recovery attempts only transition the trial once', async () => {
  const { prisma, rows } = createWorkerPrisma([{
    id: 4,
    status: 'RUNNING',
    attemptCount: 1,
    startedAt: new Date(Date.now() - 60_000),
  }]);
  const [first, second] = await Promise.all([
    recoverStaleEvaluationTrials(prisma, { staleTimeoutMs: 10_000, maxAttempts: 3 }),
    recoverStaleEvaluationTrials(prisma, { staleTimeoutMs: 10_000, maxAttempts: 3 }),
  ]);
  assert.equal(first.requeuedCount + second.requeuedCount, 1);
  assert.equal(rows[0].status, 'PENDING');
});

test('concurrent workers cannot claim a pending evaluation trial twice', async () => {
  const { prisma, rows } = createWorkerPrisma([{
    id: 5,
    status: 'PENDING',
    attemptCount: 0,
    startedAt: null,
  }], { id: 1, status: 'PENDING' });
  const [first, second] = await Promise.all([
    claimNextEvaluationTrial(prisma, { maxAttempts: 3 }),
    claimNextEvaluationTrial(prisma, { maxAttempts: 3 }),
  ]);
  assert.equal([first, second].filter(Boolean).length, 1);
  assert.equal(rows[0].status, 'RUNNING');
  assert.equal(rows[0].attemptCount, 1);
});
