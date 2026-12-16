-- AlterTable: Project.sizeText for quotation / invoice auto-fill
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "sizeText" TEXT;
