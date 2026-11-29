CREATE TABLE "ErrorSimulation" (
    "id" SERIAL NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "seed" INTEGER NOT NULL,
    "errorTypes" JSONB NOT NULL,
    "substitutionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "insertionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deletionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dropoutRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "chunkCount" INTEGER NOT NULL,
    "inputNucleotideCount" INTEGER NOT NULL,
    "outputNucleotideCount" INTEGER NOT NULL,
    "substitutionCount" INTEGER NOT NULL DEFAULT 0,
    "insertionCount" INTEGER NOT NULL DEFAULT 0,
    "deletionCount" INTEGER NOT NULL DEFAULT 0,
    "droppedStrandCount" INTEGER NOT NULL DEFAULT 0,
    "executionTimeMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ErrorSimulation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ErrorSimulationChunk" (
    "id" SERIAL NOT NULL,
    "simulationId" INTEGER NOT NULL,
    "dnaChunkId" INTEGER NOT NULL,
    "corruptedSequence" TEXT NOT NULL,
    "isDropped" BOOLEAN NOT NULL DEFAULT false,
    "inputNucleotideCount" INTEGER NOT NULL,
    "outputNucleotideCount" INTEGER NOT NULL,
    "substitutionCount" INTEGER NOT NULL DEFAULT 0,
    "insertionCount" INTEGER NOT NULL DEFAULT 0,
    "deletionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ErrorSimulationChunk_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ErrorSimulation_experimentId_createdAt_idx" ON "ErrorSimulation"("experimentId", "createdAt");
CREATE UNIQUE INDEX "ErrorSimulationChunk_simulationId_dnaChunkId_key" ON "ErrorSimulationChunk"("simulationId", "dnaChunkId");
CREATE INDEX "ErrorSimulationChunk_dnaChunkId_idx" ON "ErrorSimulationChunk"("dnaChunkId");

ALTER TABLE "ErrorSimulation"
    ADD CONSTRAINT "ErrorSimulation_experimentId_fkey"
    FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ErrorSimulationChunk"
    ADD CONSTRAINT "ErrorSimulationChunk_simulationId_fkey"
    FOREIGN KEY ("simulationId") REFERENCES "ErrorSimulation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ErrorSimulationChunk"
    ADD CONSTRAINT "ErrorSimulationChunk_dnaChunkId_fkey"
    FOREIGN KEY ("dnaChunkId") REFERENCES "DNAChunk"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
