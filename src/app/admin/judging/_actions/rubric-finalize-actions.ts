"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

type FinalizeResult = { ok: true } | { ok: false; message: string };

const rubricIdSchema = z.string().uuid();

// 심사위원 저장과 같은 project_program 행 잠금을 먼저 잡는다. 저장이 진행 중일 때 확정이 끼어들지 못한다.
async function changeFinalization(rubricId: string, mode: "finalize" | "reopen"): Promise<FinalizeResult> {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") return { ok: false, message: mode === "finalize" ? "관리자만 확정할 수 있습니다." : "관리자만 확정을 취소할 수 있습니다." };
  if (!rubricIdSchema.safeParse(rubricId).success) return { ok: false, message: "채점표를 찾을 수 없습니다." };
  const notFound: FinalizeResult = { ok: false, message: "채점표를 찾을 수 없습니다." };
  const result = await prisma.$transaction(async (tx): Promise<FinalizeResult> => {
    const found = await tx.rubricDefinition.findUnique({ where: { id: rubricId }, select: { programId: true } });
    if (!found) return notFound;
    const [program] = await tx.$queryRaw<Array<{ id: string; endsAt: Date }>>(Prisma.sql`
      SELECT "id", "endsAt" FROM "project_program" WHERE "id" = ${found.programId} FOR UPDATE
    `);
    if (!program) return notFound;
    // 잠금을 잡은 뒤 다시 읽는다. 잠금 전 값으로 판단하면 끼어든 변경을 놓친다.
    const rubric = await tx.rubricDefinition.findUnique({ where: { id: rubricId }, select: { gradingDueAt: true, finalizedAt: true } });
    if (!rubric) return notFound;
    const now = new Date();
    if (mode === "finalize") {
      if (now <= rubric.gradingDueAt) return { ok: false, message: "마감 뒤에 확정할 수 있습니다." };
      if (rubric.finalizedAt) return { ok: true };
    } else {
      if (now > program.endsAt) return { ok: false, message: "끝난 프로그램은 다시 열 수 없습니다." };
      if (!rubric.finalizedAt) return { ok: true };
    }
    await tx.rubricDefinition.update({ where: { id: rubricId }, data: { finalizedAt: mode === "finalize" ? now : null } });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: mode === "finalize" ? "PROGRAM_RUBRIC_FINALIZED" : "PROGRAM_RUBRIC_REOPENED",
        targetType: "PROJECT_PROGRAM",
        targetId: program.id,
        metadata: { rubricId },
      },
    });
    return { ok: true };
  });
  if (result.ok) revalidatePath(`/admin/judging/${rubricId}`);
  return result;
}

export async function finalizeRubricAction(rubricId: string): Promise<FinalizeResult> {
  return changeFinalization(rubricId, "finalize");
}

export async function reopenRubricAction(rubricId: string): Promise<FinalizeResult> {
  return changeFinalization(rubricId, "reopen");
}
