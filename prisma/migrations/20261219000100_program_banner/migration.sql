-- AlterTable
ALTER TABLE "project_program" ADD COLUMN     "bannerFileId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "project_program_bannerFileId_key" ON "project_program"("bannerFileId");

-- AddForeignKey
ALTER TABLE "project_program" ADD CONSTRAINT "project_program_bannerFileId_fkey" FOREIGN KEY ("bannerFileId") REFERENCES "stored_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Program banners belong to a program, not a team.
ALTER TABLE "stored_file"
  DROP CONSTRAINT "stored_file_scope_consistent",
  DROP CONSTRAINT "stored_file_purpose_consumer_consistent";

ALTER TABLE "stored_file"
  ADD CONSTRAINT "stored_file_scope_consistent" CHECK (
    ("purpose" IN ('ANNOUNCEMENT', 'APPLICATION_FORM', 'PROGRAM_BANNER') AND "projectTeamId" IS NULL)
    OR ("purpose" NOT IN ('ANNOUNCEMENT', 'APPLICATION_FORM', 'PROGRAM_BANNER') AND "projectTeamId" IS NOT NULL)
  ),
  ADD CONSTRAINT "stored_file_purpose_consumer_consistent" CHECK (
    ("purpose" = 'REPORT' AND "consumer" = 'REPORT')
    OR ("purpose" = 'ARTIFACT' AND "consumer" = 'ARTIFACT')
    OR ("purpose" = 'ANNOUNCEMENT' AND "consumer" = 'ANNOUNCEMENT')
    OR ("purpose" = 'APPLICATION_FORM' AND "consumer" = 'APPLICATION_FORM')
    OR ("purpose" = 'PROGRAM_BANNER' AND "consumer" = 'PROGRAM_BANNER')
  );

-- A replaced or removed banner is deleted; the stored_file deletion trigger queues the object.
CREATE FUNCTION delete_replaced_program_banner() RETURNS trigger AS $$
BEGIN
  IF OLD."bannerFileId" IS NOT NULL
    AND (TG_OP = 'DELETE' OR NEW."bannerFileId" IS DISTINCT FROM OLD."bannerFileId")
  THEN
    DELETE FROM "stored_file" WHERE "id" = OLD."bannerFileId";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER project_program_banner_cleanup
AFTER UPDATE OF "bannerFileId" OR DELETE ON "project_program"
FOR EACH ROW EXECUTE FUNCTION delete_replaced_program_banner();
