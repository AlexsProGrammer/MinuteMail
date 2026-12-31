-- Deleted emails are kept for a short while, so that deleting can be undone.
ALTER TABLE "Email" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- The inbox is read page by page, newest first.
DROP INDEX "Email_aliasId_idx";
CREATE INDEX "Email_aliasId_receivedAt_id_idx" ON "Email"("aliasId", "receivedAt", "id");

CREATE INDEX "Email_deletedAt_idx" ON "Email"("deletedAt");
