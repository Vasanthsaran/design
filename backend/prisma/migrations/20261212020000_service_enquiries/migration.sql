ALTER TABLE "Enquiry"
    ADD COLUMN "location" TEXT,
    ADD COLUMN "serviceId" UUID,
    ADD COLUMN "submissionId" UUID,
    ADD CONSTRAINT "Enquiry_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Enquiry_serviceId_idx" ON "Enquiry"("serviceId");
CREATE UNIQUE INDEX "Enquiry_submissionId_key" ON "Enquiry"("submissionId");

CREATE TABLE "EnquiryRateLimit" (
    "bucket" INTEGER NOT NULL,
    "attempts" INTEGER NOT NULL,
    "windowEndsAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EnquiryRateLimit_pkey" PRIMARY KEY ("bucket")
);
