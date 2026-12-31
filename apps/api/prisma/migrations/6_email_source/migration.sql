-- CreateTable
CREATE TABLE "EmailSource" (
    "emailId" TEXT NOT NULL,
    "raw" BYTEA NOT NULL,

    CONSTRAINT "EmailSource_pkey" PRIMARY KEY ("emailId")
);

-- AddForeignKey
ALTER TABLE "EmailSource" ADD CONSTRAINT "EmailSource_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE CASCADE ON UPDATE CASCADE;
