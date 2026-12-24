CREATE TABLE "ServerLog" (
    "id" UUID NOT NULL,
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "level" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    CONSTRAINT "ServerLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ServerLog_timestamp_idx" ON "ServerLog"("timestamp");
