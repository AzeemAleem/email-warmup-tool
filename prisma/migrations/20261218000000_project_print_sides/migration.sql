-- AlterTable: Project.printSides (ONE | TWO) for quotation / invoice auto-fill
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "printSides" TEXT;
