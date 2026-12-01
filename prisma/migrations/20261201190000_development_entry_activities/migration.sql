DROP INDEX IF EXISTS "DevelopmentEntry_weekId_staffId_key";

CREATE INDEX IF NOT EXISTS "DevelopmentEntry_weekId_staffId_idx" ON "DevelopmentEntry"("weekId", "staffId");
