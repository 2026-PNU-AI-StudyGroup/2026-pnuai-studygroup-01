-- AlterTable
ALTER TABLE "rubric_definition" ADD COLUMN     "finalizedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "advisor_evaluation" ADD COLUMN     "note" TEXT;

-- AlterTable
ALTER TABLE "advisor_score" ADD COLUMN     "pointsAtDeadline" INTEGER,
ADD COLUMN     "changedAfterDeadline" BOOLEAN NOT NULL DEFAULT false;

-- 이미 마감이 지난 채점표는 확정한 것으로 둔다. 예전 프로그램 점수가 다시 열리지 않게 한다.
UPDATE "rubric_definition" SET "finalizedAt" = "gradingDueAt" WHERE "gradingDueAt" < CURRENT_TIMESTAMP AND "finalizedAt" IS NULL;
