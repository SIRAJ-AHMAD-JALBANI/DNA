CREATE TABLE "PerformanceMetric" (
    "id" SERIAL NOT NULL,
    "experimentId" INTEGER NOT NULL,
    "algorithmRunId" INTEGER NOT NULL,
    "metricName" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "details" JSONB,
    "measuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerformanceMetric_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PerformanceMetric_algorithmRunId_metricName_key"
    ON "PerformanceMetric"("algorithmRunId", "metricName");
CREATE INDEX "PerformanceMetric_experimentId_metricName_measuredAt_idx"
    ON "PerformanceMetric"("experimentId", "metricName", "measuredAt");

ALTER TABLE "PerformanceMetric"
    ADD CONSTRAINT "PerformanceMetric_experimentId_fkey"
    FOREIGN KEY ("experimentId") REFERENCES "ResearchExperiment"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PerformanceMetric"
    ADD CONSTRAINT "PerformanceMetric_algorithmRunId_fkey"
    FOREIGN KEY ("algorithmRunId") REFERENCES "AlgorithmRun"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
