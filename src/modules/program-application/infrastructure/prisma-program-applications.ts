import { Prisma, type PrismaClient } from "@/generated/prisma/client";

import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { isApplicationFormOpen } from "@/modules/program-application/domain/application-form";

/**
 * 올린 READY 파일을 이 프로그램 신청서로 붙인다. 붙이면 ATTACHED 라 정리 작업이 지우지 않는다.
 * 경로가 이 프로그램 아래인지도 본다. 다른 프로그램에 올린 파일을 옮겨 붙이지 못하게 한다.
 */
async function attachFormFile(transaction: Prisma.TransactionClient, fileId: string, ownerId: string, programId: string) {
  const attached = await transaction.$executeRaw(Prisma.sql`
    UPDATE "stored_file"
    SET "status" = 'ATTACHED'
    WHERE "id" = ${fileId}
      AND "ownerId" = ${ownerId}
      AND "purpose" = 'APPLICATION_FORM'
      AND "consumer" = 'APPLICATION_FORM'
      AND "status" = 'READY'
      AND "objectKey" LIKE ${`programs/${programId}/applications/${ownerId}/files/%`}
  `);
  return attached === 1;
}

/** 학생이 신청서를 내거나 다시 낸다. 예전 파일은 DB 방아쇠가 지운다. */
export function submitProgramApplication(client: PrismaClient, actor: CurrentActor, programId: string, fileId: string, now: Date): Promise<boolean> {
  if (actor.role !== "STUDENT") return Promise.resolve(false);
  return client.$transaction(async (transaction) => {
    const programs = await transaction.$queryRaw<Array<{ applicationFormEnabled: boolean; applicationFormEndsAt: Date | null }>>(Prisma.sql`
      SELECT "applicationFormEnabled", "applicationFormEndsAt" FROM "project_program"
      WHERE "id" = ${programId}
      FOR UPDATE
    `);
    const program = programs[0];
    if (!program || !isApplicationFormOpen(program, now)) return false;
    if (!await attachFormFile(transaction, fileId, actor.id, programId)) return false;
    await transaction.programApplication.upsert({
      where: { programId_userId: { programId, userId: actor.id } },
      create: { programId, userId: actor.id, fileId, submittedAt: now },
      update: { fileId, submittedAt: now },
    });
    return true;
  });
}

export function updateApplicationFormSettings(client: PrismaClient, programId: string, input: {
  enabled: boolean;
  endsAt: Date | null;
  templateFileId?: string;
  ownerId: string;
}): Promise<boolean> {
  return client.$transaction(async (transaction) => {
    if (input.templateFileId && !await attachFormFile(transaction, input.templateFileId, input.ownerId, programId)) return false;
    const updated = await transaction.projectProgram.updateMany({
      where: { id: programId },
      data: {
        applicationFormEnabled: input.enabled,
        applicationFormEndsAt: input.endsAt,
        ...(input.templateFileId ? { applicationTemplateFileId: input.templateFileId } : {}),
      },
    });
    return updated.count === 1;
  });
}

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
