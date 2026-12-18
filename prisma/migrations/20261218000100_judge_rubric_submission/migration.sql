-- CreateTable
CREATE TABLE "judge_rubric_submission" (
    "id" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "judgeId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "judge_rubric_submission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "judge_rubric_submission_rubricId_judgeId_key" ON "judge_rubric_submission"("rubricId", "judgeId");

-- AddForeignKey
ALTER TABLE "judge_rubric_submission" ADD CONSTRAINT "judge_rubric_submission_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "rubric_definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judge_rubric_submission" ADD CONSTRAINT "judge_rubric_submission_judgeId_fkey" FOREIGN KEY ("judgeId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

