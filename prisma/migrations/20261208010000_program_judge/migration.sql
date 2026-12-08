-- CreateTable
CREATE TABLE "program_judge" (
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_judge_pkey" PRIMARY KEY ("programId","userId")
);

-- CreateIndex
CREATE INDEX "program_judge_userId_idx" ON "program_judge"("userId");

-- AddForeignKey
ALTER TABLE "program_judge" ADD CONSTRAINT "program_judge_programId_fkey" FOREIGN KEY ("programId") REFERENCES "project_program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_judge" ADD CONSTRAINT "program_judge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_judge" ADD CONSTRAINT "program_judge_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

