-- AlterTable
ALTER TABLE "project_program" ADD COLUMN     "applicationMeta" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "program_application_image" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "contentType" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_application_image_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_application_image_programId_idx" ON "program_application_image"("programId");

-- AddForeignKey
ALTER TABLE "program_application_image" ADD CONSTRAINT "program_application_image_programId_fkey" FOREIGN KEY ("programId") REFERENCES "project_program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application_image" ADD CONSTRAINT "program_application_image_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 이미지는 2MB 이하, PNG/JPEG/WEBP 만.
ALTER TABLE "program_application_image" ADD CONSTRAINT "program_application_image_size" CHECK (octet_length("bytes") <= 2097152);
ALTER TABLE "program_application_image" ADD CONSTRAINT "program_application_image_type" CHECK ("contentType" IN ('image/png', 'image/jpeg', 'image/webp'));
