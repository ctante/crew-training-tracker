CREATE TABLE "OwnerAccount" (
    "id" TEXT NOT NULL,
    "passwordHash" TEXT,
    "sessionVersion" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OwnerAccount_pkey" PRIMARY KEY ("id")
);

INSERT INTO "OwnerAccount" ("id", "sessionVersion", "updatedAt")
VALUES ('owner', 1, CURRENT_TIMESTAMP);
