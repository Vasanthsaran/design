CREATE TYPE "AdminRole" AS ENUM ('SUPER_ADMIN');

ALTER TABLE "Admin" ADD COLUMN "role" "AdminRole" NOT NULL DEFAULT 'SUPER_ADMIN';
CREATE UNIQUE INDEX "Admin_role_key" ON "Admin"("role");

ALTER TABLE "Project" ADD COLUMN "upcoming" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Project" ADD CONSTRAINT "Project_status_check" CHECK (NOT ("published" AND "upcoming"));

ALTER TABLE "MediaAsset" ADD COLUMN "name" TEXT;

CREATE TABLE "AdminSession" (
    "tokenHash" TEXT PRIMARY KEY,
    "adminId" UUID NOT NULL REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");
CREATE INDEX "AdminSession_adminId_idx" ON "AdminSession"("adminId");

CREATE TABLE "AdminLoginLimit" (
    "id" INTEGER PRIMARY KEY,
    "attempts" INTEGER NOT NULL,
    "windowEndsAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "AdminActivity" (
    "id" UUID PRIMARY KEY,
    "action" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AdminActivity_createdAt_id_idx" ON "AdminActivity"("createdAt", "id");
