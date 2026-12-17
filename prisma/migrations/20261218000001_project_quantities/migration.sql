-- AlterTable: Project.quantities (JSON number[]) for multi-qty quotes
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "quantities" JSONB NOT NULL DEFAULT '[]';
