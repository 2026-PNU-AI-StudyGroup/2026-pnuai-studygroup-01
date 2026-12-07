-- CreateTable
CREATE TABLE "help_question" (
    "id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "page" TEXT,
    "question" TEXT NOT NULL,
    "answer" TEXT,
    "failed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "help_question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "help_question_createdAt_idx" ON "help_question"("createdAt");
