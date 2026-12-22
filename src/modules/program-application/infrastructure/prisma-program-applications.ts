import type { PrismaClient } from "@/generated/prisma/client";

export function listProgramApplications(client: PrismaClient, programId: string) {
  return client.programApplication.findMany({
    where: { programId },
    orderBy: { submittedAt: "desc" },
    select: {
      id: true,
      submittedAt: true,
      user: { select: { name: true, studentNumber: true, department: true, isTestAccount: true } },
      file: { select: { id: true, originalName: true, size: true } },
    },
  });
}

export function findOwnApplication(client: PrismaClient, programId: string, userId: string) {
  return client.programApplication.findUnique({
    where: { programId_userId: { programId, userId } },
    select: { submittedAt: true, file: { select: { id: true, originalName: true } } },
  });
}
