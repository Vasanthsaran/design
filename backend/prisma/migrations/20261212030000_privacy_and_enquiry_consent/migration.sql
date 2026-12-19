ALTER TABLE "Enquiry"
    ALTER COLUMN "name" DROP NOT NULL,
    ADD COLUMN "consentPurpose" TEXT,
    ADD COLUMN "consentAt" TIMESTAMPTZ(3),
    ADD COLUMN "consentNoticeVersion" TEXT;

ALTER TABLE "BusinessSettings"
    ADD COLUMN "legalName" TEXT,
    ADD COLUMN "privacyEmail" TEXT,
    ADD COLUMN "grievanceName" TEXT,
    ADD COLUMN "grievanceEmail" TEXT;
