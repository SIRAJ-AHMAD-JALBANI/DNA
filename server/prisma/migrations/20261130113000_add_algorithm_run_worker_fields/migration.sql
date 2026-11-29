ALTER TABLE "AlgorithmRun"
    ALTER COLUMN "statistics" SET DEFAULT '{}'::jsonb,
    ALTER COLUMN "reasonCode" SET DEFAULT 'QUEUED',
    ALTER COLUMN "reasonMessage" SET DEFAULT 'Queued for research worker processing.',
    ALTER COLUMN "encodedByteLength" SET DEFAULT 0,
    ALTER COLUMN "storageOverhead" SET DEFAULT 0,
    ALTER COLUMN "encodingTimeMs" SET DEFAULT 0,
    ALTER COLUMN "simulationTimeMs" SET DEFAULT 0,
    ALTER COLUMN "decodingTimeMs" SET DEFAULT 0,
    ADD COLUMN "errorCode" TEXT,
    ADD COLUMN "errorMessage" TEXT,
    ADD COLUMN "startedAt" TIMESTAMP(3),
    ADD COLUMN "completedAt" TIMESTAMP(3);
