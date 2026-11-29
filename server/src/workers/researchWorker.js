require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const {
  processNextAlgorithmRun,
  processNextEvaluationTrial,
  getEvaluationWorkerConfig,
} = require('../research/algorithmRunner');

const prisma = new PrismaClient();
const POLL_INTERVAL_MS = 500;
let stopping = false;

const delay = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

async function runWorker() {
  const evaluationWorkerConfig = getEvaluationWorkerConfig();
  while (!stopping) {
    try {
      const processedAlgorithmRun = await processNextAlgorithmRun(prisma);
      const processedEvaluationTrial = await processNextEvaluationTrial(
        prisma,
        evaluationWorkerConfig,
      );
      if (!processedAlgorithmRun && !processedEvaluationTrial) await delay(POLL_INTERVAL_MS);
    } catch (error) {
      console.error('Research worker failed to process a queued job:', error);
      await delay(POLL_INTERVAL_MS);
    }
  }
}

if (require.main === module) {
  process.on('SIGINT', () => { stopping = true; });
  process.on('SIGTERM', () => { stopping = true; });
  runWorker()
    .catch((error) => {
      console.error('Research worker stopped unexpectedly:', error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { runWorker };
