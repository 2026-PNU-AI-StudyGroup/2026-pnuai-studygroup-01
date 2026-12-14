

-- AlterTable
ALTER TABLE "project_program" ADD COLUMN     "applicationFormEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "applicationFormEndsAt" TIMESTAMP(3),
ADD COLUMN     "applicationTemplateFileId" TEXT;

-- CreateTable
CREATE TABLE "program_application" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_application_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "program_application_fileId_key" ON "program_application"("fileId");

-- CreateIndex
CREATE INDEX "program_application_userId_idx" ON "program_application"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "program_application_programId_userId_key" ON "program_application"("programId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "project_program_applicationTemplateFileId_key" ON "project_program"("applicationTemplateFileId");

-- AddForeignKey
ALTER TABLE "project_program" ADD CONSTRAINT "project_program_applicationTemplateFileId_fkey" FOREIGN KEY ("applicationTemplateFileId") REFERENCES "stored_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application" ADD CONSTRAINT "program_application_programId_fkey" FOREIGN KEY ("programId") REFERENCES "project_program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application" ADD CONSTRAINT "program_application_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_application" ADD CONSTRAINT "program_application_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "stored_file"("id") ON DELETE NO ACTION ON UPDATE CASCADE;


-- Application forms belong to a program, not a team.
ALTER TABLE "stored_file"
  DROP CONSTRAINT "stored_file_scope_consistent",
  DROP CONSTRAINT "stored_file_purpose_consumer_consistent";

ALTER TABLE "stored_file"
  ADD CONSTRAINT "stored_file_scope_consistent" CHECK (
    ("purpose" IN ('ANNOUNCEMENT', 'APPLICATION_FORM') AND "projectTeamId" IS NULL)
    OR ("purpose" NOT IN ('ANNOUNCEMENT', 'APPLICATION_FORM') AND "projectTeamId" IS NOT NULL)
  ),
  ADD CONSTRAINT "stored_file_purpose_consumer_consistent" CHECK (
    ("purpose" = 'REPORT' AND "consumer" = 'REPORT')
    OR ("purpose" = 'ARTIFACT' AND "consumer" = 'ARTIFACT')
    OR ("purpose" = 'ANNOUNCEMENT' AND "consumer" = 'ANNOUNCEMENT')
    OR ("purpose" = 'APPLICATION_FORM' AND "consumer" = 'APPLICATION_FORM')
  );

-- A replaced or removed form file is deleted; the stored_file deletion trigger queues the object.
CREATE FUNCTION delete_replaced_application_file() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW."fileId" IS DISTINCT FROM OLD."fileId" THEN
    DELETE FROM "stored_file" WHERE "id" = OLD."fileId";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER program_application_file_cleanup
AFTER UPDATE OF "fileId" OR DELETE ON "program_application"
FOR EACH ROW EXECUTE FUNCTION delete_replaced_application_file();

CREATE FUNCTION delete_replaced_application_template() RETURNS trigger AS $$
BEGIN
  IF OLD."applicationTemplateFileId" IS NOT NULL
    AND (TG_OP = 'DELETE' OR NEW."applicationTemplateFileId" IS DISTINCT FROM OLD."applicationTemplateFileId")
  THEN
    DELETE FROM "stored_file" WHERE "id" = OLD."applicationTemplateFileId";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER project_program_application_template_cleanup
AFTER UPDATE OF "applicationTemplateFileId" OR DELETE ON "project_program"
FOR EACH ROW EXECUTE FUNCTION delete_replaced_application_template();
