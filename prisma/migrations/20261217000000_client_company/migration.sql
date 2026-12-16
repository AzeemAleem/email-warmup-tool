-- AlterTable: Client.company for org grouping / filter
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "company" TEXT;
CREATE INDEX IF NOT EXISTS "Client_company_idx" ON "Client"("company");
