-- AlterTable
ALTER TABLE "DNAChunk" ADD COLUMN     "homopolymerMax" INTEGER,
ADD COLUMN     "isValid" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "validationJson" JSONB;

-- AlterTable
ALTER TABLE "EncodingJob" ADD COLUMN     "constraintConfig" JSONB,
ADD COLUMN     "constraintReport" JSONB;
