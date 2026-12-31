-- Every address stays reserved, also once its alias is deleted. Done first.
INSERT INTO "UsedAddress" ("id", "address", "createdAt")
SELECT gen_random_uuid()::text, "address", "createdAt" FROM "Alias"
ON CONFLICT ("address") DO NOTHING;

-- The state of an alias now follows from "expiresAt" alone. What was deleted or
-- expired before must not show up again: it counts as long expired, so it is
-- hidden at once and removed by the cleanup.
UPDATE "Alias" SET "expiresAt" = TIMESTAMP '1970-01-01 00:00:00' WHERE NOT "isActive";

ALTER TABLE "Alias" DROP COLUMN "isActive";

-- Empty once the account of the creator is deleted.
ALTER TABLE "InviteToken" ALTER COLUMN "createdBy" DROP NOT NULL;
