CREATE TYPE "ResearchEvaluationStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');
CREATE TYPE "EvaluationTrialStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'UNSUPPORTED');

CREATE TABLE "ResearchEvaluation" (
    "id" SERIAL NOT NULL,
    "publicId" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "status" "ResearchEvaluationStatus" NOT NULL DEFAULT 'PENDING',
    "configuration" JSONB NOT NULL,
    "workload" JSONB NOT NULL,
    "plannedTrialCount" INTEGER NOT NULL,
    "completedTrialCount" INTEGER NOT NULL DEFAULT 0,
    "failedTrialCount" INTEGER NOT NULL DEFAULT 0,
    "unsupportedCount" INTEGER NOT NULL DEFAULT 0,
    "summary" JSONB,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchEvaluation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EvaluationTrial" (
    "id" SERIAL NOT NULL,
    "evaluationId" INTEGER NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "trialIndex" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "conditionKey" TEXT NOT NULL,
    "condition" JSONB NOT NULL,
    "configuration" JSONB NOT NULL,
    "channelSeed" INTEGER NOT NULL,
    "algorithmSeed" INTEGER NOT NULL,
    "status" "EvaluationTrialStatus" NOT NULL DEFAULT 'PENDING',
    "reasonCode" TEXT,
    "reasonMessage" TEXT,
    "originalSha256" CHAR(64),
    "recoveredSha256" CHAR(64),
    "metrics" JSONB,
    "details" JSONB,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EvaluationTrial_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ResearchEvaluation_publicId_key" ON "ResearchEvaluation"("publicId");
CREATE INDEX "ResearchEvaluation_ownerId_createdAt_idx" ON "ResearchEvaluation"("ownerId", "createdAt");
CREATE INDEX "ResearchEvaluation_status_createdAt_idx" ON "ResearchEvaluation"("status", "createdAt");
CREATE UNIQUE INDEX "EvaluationTrial_evaluationId_experimentId_method_conditionKey_trialIndex_key"
    ON "EvaluationTrial"("evaluationId", "experimentId", "method", "conditionKey", "trialIndex");
CREATE INDEX "EvaluationTrial_evaluationId_status_createdAt_idx"
    ON "EvaluationTrial"("evaluationId", "status", "createdAt");
CREATE INDEX "EvaluationTrial_experimentId_createdAt_idx"
    ON "EvaluationTrial"("experimentId", "createdAt");

ALTER TABLE "ResearchEvaluation"
    ADD CONSTRAINT "ResearchEvaluation_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EvaluationTrial"
    ADD CONSTRAINT "EvaluationTrial_evaluationId_fkey"
    FOREIGN KEY ("evaluationId") REFERENCES "ResearchEvaluation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EvaluationTrial"
    ADD CONSTRAINT "EvaluationTrial_experimentId_fkey"
    FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
