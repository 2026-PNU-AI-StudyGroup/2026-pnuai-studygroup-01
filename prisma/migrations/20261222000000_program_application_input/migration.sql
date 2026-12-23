-- CreateEnum
CREATE TYPE "ApplicationMode" AS ENUM ('INDIVIDUAL', 'TEAM', 'BOTH');

-- CreateEnum
CREATE TYPE "ApplicationKind" AS ENUM ('INDIVIDUAL', 'TEAM');

-- CreateEnum
CREATE TYPE "ApplicationEntryStatus" AS ENUM ('DRAFT', 'AWAITING_SIGNATURES', 'SUBMITTED', 'CANCELED');

-- CreateEnum
CREATE TYPE "ApplicationMemberRole" AS ENUM ('LEADER', 'MEMBER');

-- CreateEnum
CREATE TYPE "ApplicationMemberInvite" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- AlterTable
ALTER TABLE "project_program" ADD COLUMN     "applicationConsents" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "applicationFields" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "applicationMode" "ApplicationMode" NOT NULL DEFAULT 'INDIVIDUAL',
ADD COLUMN     "applicationTeamMax" INTEGER,
ADD COLUMN     "applicationTeamMin" INTEGER;

-- CreateTable
CREATE TABLE "program_application_entry" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "kind" "ApplicationKind" NOT NULL,
    "leaderId" TEXT NOT NULL,
    "status" "ApplicationEntryStatus" NOT NULL DEFAULT 'DRAFT',
    "teamAnswers" JSONB NOT NULL DEFAULT '{}',
    "snapshot" JSONB,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "program_application_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_application_member" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ApplicationMemberRole" NOT NULL DEFAULT 'MEMBER',
    "invite" "ApplicationMemberInvite" NOT NULL DEFAULT 'PENDING',
    "personal" JSONB NOT NULL DEFAULT '{}',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "consents" JSONB NOT NULL DEFAULT '{}',
    "signaturePng" BYTEA,
    "signedAt" TIMESTAMP(3),
    "contentHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_application_member_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_application_entry_programId_status_idx" ON "program_application_entry"("programId", "status");

-- CreateIndex
CREATE INDEX "program_application_entry_leaderId_idx" ON "program_application_entry"("leaderId");

-- CreateIndex
CREATE INDEX "program_application_member_userId_idx" ON "program_application_member"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "program_application_member_entryId_userId_key" ON "program_application_member"("entryId", "userId");

-- AddForeignKey
ALTER TABLE "program_application_entry" ADD CONSTRAINT "program_application_entry_programId_fkey" FOREIGN KEY ("programId") REFERENCES "project_program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application_entry" ADD CONSTRAINT "program_application_entry_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application_member" ADD CONSTRAINT "program_application_member_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "program_application_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application_member" ADD CONSTRAINT "program_application_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 서명 그림은 200KB 이하. 서명 그림과 서명 시각, 지문은 함께 있거나 함께 없다.
ALTER TABLE "program_application_member" ADD CONSTRAINT "program_application_member_signature_size" CHECK ("signaturePng" IS NULL OR octet_length("signaturePng") <= 204800);
ALTER TABLE "program_application_member" ADD CONSTRAINT "program_application_member_signature_consistent" CHECK (("signaturePng" IS NULL) = ("signedAt" IS NULL) AND ("signedAt" IS NULL) = ("contentHash" IS NULL));
