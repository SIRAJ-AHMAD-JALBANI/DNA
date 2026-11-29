CREATE TYPE "AlgorithmRunStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');

CREATE TABLE "AlgorithmRun" (
    "id" SERIAL NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "algorithmName" TEXT NOT NULL,
    "status" "AlgorithmRunStatus" NOT NULL DEFAULT 'PENDING',
    "configuration" JSONB NOT NULL,
    "statistics" JSONB NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "reasonCode" TEXT NOT NULL,
    "reasonMessage" TEXT NOT NULL,
    "originalByteLength" BIGINT NOT NULL,
    "recoveredByteLength" BIGINT,
    "encodedByteLength" BIGINT NOT NULL,
    "originalSha256" CHAR(64) NOT NULL,
    "recoveredSha256" CHAR(64),
    "storageOverhead" DOUBLE PRECISION NOT NULL,
    "encodingTimeMs" DOUBLE PRECISION NOT NULL,
    "simulationTimeMs" DOUBLE PRECISION NOT NULL,
    "decodingTimeMs" DOUBLE PRECISION NOT NULL,
    "recoveredStorageKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlgorithmRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CorrectionAttempt" (
    "id" SERIAL NOT NULL,
    "algorithmRunId" INTEGER NOT NULL,
    "codewordIndex" INTEGER NOT NULL,
    "success" BOOLEAN NOT NULL,
    "correctedSymbols" INTEGER NOT NULL DEFAULT 0,
    "erasureCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CorrectionAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AlgorithmRun_recoveredStorageKey_key" ON "AlgorithmRun"("recoveredStorageKey");
CREATE INDEX "AlgorithmRun_experimentId_createdAt_idx" ON "AlgorithmRun"("experimentId", "createdAt");
CREATE INDEX "AlgorithmRun_algorithmName_success_createdAt_idx" ON "AlgorithmRun"("algorithmName", "success", "createdAt");
CREATE UNIQUE INDEX "CorrectionAttempt_algorithmRunId_codewordIndex_key" ON "CorrectionAttempt"("algorithmRunId", "codewordIndex");
CREATE INDEX "CorrectionAttempt_algorithmRunId_success_idx" ON "CorrectionAttempt"("algorithmRunId", "success");

ALTER TABLE "AlgorithmRun"
    ADD CONSTRAINT "AlgorithmRun_experimentId_fkey"
    FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CorrectionAttempt"
    ADD CONSTRAINT "CorrectionAttempt_algorithmRunId_fkey"
    FOREIGN KEY ("algorithmRunId") REFERENCES "AlgorithmRun"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
