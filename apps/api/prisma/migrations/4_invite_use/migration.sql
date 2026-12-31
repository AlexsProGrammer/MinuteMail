-- AlterTable
ALTER TABLE "InviteToken" ADD COLUMN     "emailSent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "usedByUserId" TEXT;

