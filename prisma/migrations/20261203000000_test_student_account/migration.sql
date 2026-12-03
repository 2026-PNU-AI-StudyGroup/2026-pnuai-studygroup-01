-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'TEST_ACCOUNT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'TEST_ACCOUNT_LINK_ISSUED';
ALTER TYPE "AuditAction" ADD VALUE 'TEST_ACCOUNT_LINK_REVOKED';

-- AlterTable
ALTER TABLE "user" ADD COLUMN "isTestAccount" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "test_account_token" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_account_token_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "test_account_token_tokenHash_key" ON "test_account_token"("tokenHash");

-- CreateIndex
CREATE INDEX "test_account_token_userId_createdAt_idx" ON "test_account_token"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "test_account_token" ADD CONSTRAINT "test_account_token_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_account_token" ADD CONSTRAINT "test_account_token_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
