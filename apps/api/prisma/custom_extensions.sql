-- Enable pg_trgm extension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Requirement 6: CHECK constraints so at least one FK is set for Activity and Task
ALTER TABLE "Activity" DROP CONSTRAINT IF EXISTS "activity_at_least_one_fk";
ALTER TABLE "Activity" ADD CONSTRAINT "activity_at_least_one_fk"
  CHECK ("leadId" IS NOT NULL OR "dealId" IS NOT NULL OR "companyId" IS NOT NULL OR "contactId" IS NOT NULL);

ALTER TABLE "Task" DROP CONSTRAINT IF EXISTS "task_at_least_one_fk";
ALTER TABLE "Task" ADD CONSTRAINT "task_at_least_one_fk"
  CHECK ("leadId" IS NOT NULL OR "dealId" IS NOT NULL OR "companyId" IS NOT NULL OR "contactId" IS NOT NULL);

-- Requirement 8: pg_trgm GIN indexes for fast fuzzy & prefix search
CREATE INDEX IF NOT EXISTS "idx_company_name_trgm" ON "Company" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "idx_contact_name_email_trgm" ON "Contact" USING gin (("lastName" || ' ' || "firstName" || ' ' || "email") gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "idx_product_name_sku_trgm" ON "Product" USING gin (("name" || ' ' || "sku") gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "idx_deal_title_trgm" ON "Deal" USING gin ("title" gin_trgm_ops);
