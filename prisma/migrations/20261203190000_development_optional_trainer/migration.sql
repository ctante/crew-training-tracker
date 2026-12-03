-- Make the development entry person optional. Existing rows keep their person.
ALTER TABLE "DevelopmentEntry" ALTER COLUMN "staffId" DROP NOT NULL;
