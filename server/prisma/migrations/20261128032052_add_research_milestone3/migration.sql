-- CreateEnum
CREATE TYPE "ExperimentStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UploadStatus" AS ENUM ('UPLOADED', 'FAILED');

-- CreateEnum
CREATE TYPE "EncodingStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "ResearchExperiment" (
    "id" SERIAL NOT NULL,
    "publicId" TEXT NOT NULL,
    "name" TEXT,
    "ownerId" INTEGER NOT NULL,
    "status" "ExperimentStatus" NOT NULL DEFAULT 'PENDING',
    "algorithmName" TEXT NOT NULL DEFAULT 'BASIC_DNA',
    "randomSeed" INTEGER,
    "configuration" JSONB NOT NULL DEFAULT '{}',
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchExperiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UploadedFile" (
    "id" SERIAL NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "detectedMimeType" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadStatus" "UploadStatus" NOT NULL DEFAULT 'UPLOADED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadedFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EncodingJob" (
    "id" SERIAL NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "status" "EncodingStatus" NOT NULL DEFAULT 'PENDING',
    "mappingJson" JSONB NOT NULL,
    "chunkSize" INTEGER NOT NULL,
    "originalByteLength" BIGINT NOT NULL,
    "originalBitLength" BIGINT NOT NULL,
    "paddingLength" INTEGER NOT NULL DEFAULT 0,
    "sequenceCount" INTEGER NOT NULL DEFAULT 0,
    "encodingTimeMs" INTEGER,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EncodingJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DNAChunk" (
    "id" SERIAL NOT NULL,
    "encodingJobId" INTEGER NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "sequence" TEXT NOT NULL,
    "nucleotideOffset" INTEGER NOT NULL,
    "nucleotideLength" INTEGER NOT NULL,
    "originalByteOffset" BIGINT NOT NULL,
    "originalByteLength" INTEGER NOT NULL,
    "paddingLength" INTEGER NOT NULL DEFAULT 0,
    "gcPercent" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DNAChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryResult" (
    "id" SERIAL NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "reasonCode" TEXT NOT NULL,
    "reasonMessage" TEXT NOT NULL,
    "originalSizeBytes" BIGINT NOT NULL,
    "recoveredSizeBytes" BIGINT,
    "originalSha256" CHAR(64) NOT NULL,
    "recoveredSha256" CHAR(64),
    "recoveredStorageKey" TEXT,
    "decodingTimeMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecoveryResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResearchExperiment_publicId_key" ON "ResearchExperiment"("publicId");

-- CreateIndex
CREATE INDEX "ResearchExperiment_ownerId_createdAt_idx" ON "ResearchExperiment"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "ResearchExperiment_status_createdAt_idx" ON "ResearchExperiment"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UploadedFile_experimentId_key" ON "UploadedFile"("experimentId");

-- CreateIndex
CREATE UNIQUE INDEX "UploadedFile_storageKey_key" ON "UploadedFile"("storageKey");

-- CreateIndex
CREATE INDEX "UploadedFile_ownerId_createdAt_idx" ON "UploadedFile"("ownerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EncodingJob_experimentId_key" ON "EncodingJob"("experimentId");

-- CreateIndex
CREATE INDEX "EncodingJob_status_createdAt_idx" ON "EncodingJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DNAChunk_encodingJobId_chunkIndex_idx" ON "DNAChunk"("encodingJobId", "chunkIndex");

-- CreateIndex
CREATE UNIQUE INDEX "DNAChunk_encodingJobId_chunkIndex_key" ON "DNAChunk"("encodingJobId", "chunkIndex");

-- CreateIndex
CREATE UNIQUE INDEX "DNAChunk_encodingJobId_sequenceId_key" ON "DNAChunk"("encodingJobId", "sequenceId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryResult_experimentId_key" ON "RecoveryResult"("experimentId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryResult_recoveredStorageKey_key" ON "RecoveryResult"("recoveredStorageKey");

-- AddForeignKey
ALTER TABLE "ResearchExperiment" ADD CONSTRAINT "ResearchExperiment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadedFile" ADD CONSTRAINT "UploadedFile_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadedFile" ADD CONSTRAINT "UploadedFile_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EncodingJob" ADD CONSTRAINT "EncodingJob_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DNAChunk" ADD CONSTRAINT "DNAChunk_encodingJobId_fkey" FOREIGN KEY ("encodingJobId") REFERENCES "EncodingJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryResult" ADD CONSTRAINT "RecoveryResult_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
