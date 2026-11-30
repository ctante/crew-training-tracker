-- CreateTable
CREATE TABLE "TraineePath" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "startedOn" TEXT NOT NULL,
    "completedOn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TraineePath_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TraineePath_traineeId_path_key" ON "TraineePath"("traineeId", "path");
CREATE INDEX "TraineePath_traineeId_idx" ON "TraineePath"("traineeId");

-- AddForeignKey
ALTER TABLE "TraineePath" ADD CONSTRAINT "TraineePath_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "Trainee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Copy the paths a trainee already has. This does not update Trainee or TraineeModule.
INSERT INTO "TraineePath" ("id", "traineeId", "path", "startedOn", "completedOn", "createdAt")
SELECT gen_random_uuid()::text, t."id", t."path", t."startDate", t."firstPathCompletedOn", CURRENT_TIMESTAMP
FROM "Trainee" t
WHERE t."path" IN ('SERVICE', 'PRODUCTION');

INSERT INTO "TraineePath" ("id", "traineeId", "path", "startedOn", "completedOn", "createdAt")
SELECT gen_random_uuid()::text, t."id", t."secondPath", COALESCE(t."firstPathCompletedOn", t."startDate"), NULL, CURRENT_TIMESTAMP
FROM "Trainee" t
WHERE t."secondPath" IN ('SERVICE', 'PRODUCTION')
  AND t."secondPath" IS DISTINCT FROM t."path";
