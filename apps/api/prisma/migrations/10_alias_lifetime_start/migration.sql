-- When the running lifetime began: creation or the last extension. The ring of the timer counts from here.
ALTER TABLE "Alias" ADD COLUMN "lifetimeStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "Alias" SET "lifetimeStartedAt" = "createdAt";
