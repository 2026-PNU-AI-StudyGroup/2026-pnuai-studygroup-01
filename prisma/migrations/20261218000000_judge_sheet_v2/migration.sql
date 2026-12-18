-- AlterTable
ALTER TABLE "advisor_evaluation" ADD COLUMN     "adjustedTotal" INTEGER;

-- AlterTable
ALTER TABLE "advisor_score" DROP COLUMN "pointsAtDeadline",
DROP COLUMN "changedAfterDeadline";
