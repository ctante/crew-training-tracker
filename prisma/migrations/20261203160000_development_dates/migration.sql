-- Additive date for each development week and activity.
-- Existing rows keep weekStart. date is filled with that week's Monday.
ALTER TABLE "DevelopmentWeek" ADD COLUMN "date" TEXT;
UPDATE "DevelopmentWeek" SET "date" = "weekStart" WHERE "date" IS NULL;
ALTER TABLE "DevelopmentWeek" ALTER COLUMN "date" SET NOT NULL;

ALTER TABLE "DevelopmentEntry" ADD COLUMN "date" TEXT;
UPDATE "DevelopmentEntry" AS entry
SET "date" = week."weekStart"
FROM "DevelopmentWeek" AS week
WHERE entry."weekId" = week.id
  AND entry."date" IS NULL;
ALTER TABLE "DevelopmentEntry" ALTER COLUMN "date" SET NOT NULL;

CREATE INDEX "DevelopmentEntry_date_idx" ON "DevelopmentEntry"("date");
CREATE INDEX "DevelopmentWeek_date_idx" ON "DevelopmentWeek"("date");
