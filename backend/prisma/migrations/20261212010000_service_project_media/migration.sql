ALTER TABLE "ServiceMedia" ADD COLUMN "caption" TEXT;

CREATE TABLE "ProjectService" (
    "projectId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    CONSTRAINT "ProjectService_pkey" PRIMARY KEY ("projectId", "serviceId"),
    CONSTRAINT "ProjectService_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectService_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ProjectService_serviceId_idx" ON "ProjectService"("serviceId");
