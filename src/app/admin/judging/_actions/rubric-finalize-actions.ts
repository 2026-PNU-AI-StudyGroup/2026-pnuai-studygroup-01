"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { scoringPhase } from "@/modules/advisor/domain/scoring-phase";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

type FinalizeResult = { ok: true } | { ok: false; message: string };

const rubricIdSchema = z.string().uuid();
const NOT_FOUND: FinalizeResult = { ok: false, message: "채점표를 찾을 수 없습니다." };

// 잠금을 잡은 뒤 채점표를 다시 읽는다. 잠금 전 값으로 판단하면 끼어든 변경을 놓친다.
async function lockRubric(tx: Prisma.TransactionClient, rubricId: string) {
  const found = await tx.rubricDefinition.findUnique({ where: { id: rubricId }, select: { programId: true } });
  if (!found) return null;
  const [program] = await tx.$queryRaw<Array<{ id: string; endsAt: Date }>>(Prisma.sql`
    SELECT "id", "endsAt" FROM "project_program" WHERE "id" = ${found.programId} FOR UPDATE
  `);
  if (!program) return null;
  const rubric = await tx.rubricDefinition.findUnique({ where: { id: rubricId }, select: { gradingDueAt: true, finalizedAt: true } });
  return rubric ? { program, rubric } : null;
}

// 판정 시트도 단계가 바뀌므로 함께 다시 그린다
function revalidateRubric(rubricId: string) {
  revalidatePath(`/admin/judging/${rubricId}`);
  revalidatePath(`/advisor/sheet/${rubricId}`);
}

// 심사위원 저장과 같은 project_program 행 잠금을 먼저 잡는다. 저장이 진행 중일 때 확정이 끼어들지 못한다.
async function changeFinalization(rubricId: string, mode: "finalize" | "reopen"): Promise<FinalizeResult> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") return { ok: false, message: mode === "finalize" ? "관리자만 확정할 수 있습니다." : "관리자만 확정을 취소할 수 있습니다." };
  if (!rubricIdSchema.safeParse(rubricId).success) return { ok: false, message: "채점표를 찾을 수 없습니다." };
  const result = await prisma.$transaction(async (tx): Promise<FinalizeResult> => {
    const locked = await lockRubric(tx, rubricId);
    if (!locked) return NOT_FOUND;
    const { program, rubric } = locked;
    const now = new Date();
    if (mode === "finalize") {
      if (now <= rubric.gradingDueAt) return { ok: false, message: "마감 뒤에 확정할 수 있습니다." };
      if (rubric.finalizedAt) return { ok: true };
    } else {
      if (now > program.endsAt) return { ok: false, message: "종료된 프로그램은 다시 열 수 없습니다." };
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
  if (result.ok) revalidateRubric(rubricId);
  return result;
}

export async function finalizeRubricAction(rubricId: string): Promise<FinalizeResult> {
  return changeFinalization(rubricId, "finalize");
}

export async function reopenRubricAction(rubricId: string): Promise<FinalizeResult> {
  return changeFinalization(rubricId, "reopen");
}

const submissionSchema = z.object({ rubricId: rubricIdSchema, judgeId: z.string().min(1).max(64) });

/** 위원의 최종 제출을 되돌려 다시 고칠 수 있게 한다. 마감 전에만. */
export async function reopenSubmissionAction(input: z.input<typeof submissionSchema>): Promise<FinalizeResult> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") return { ok: false, message: "관리자만 제출을 취소할 수 있습니다." };
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) return NOT_FOUND;
  const { rubricId, judgeId } = parsed.data;
  const result = await prisma.$transaction(async (tx): Promise<FinalizeResult> => {
    const locked = await lockRubric(tx, rubricId);
    if (!locked) return NOT_FOUND;
    if (scoringPhase(locked.rubric, locked.program.endsAt, new Date()) !== "SCORING") return { ok: false, message: "마감 전에만 제출을 취소할 수 있습니다." };
    await tx.judgeRubricSubmission.deleteMany({ where: { rubricId, judgeId } });
    await tx.auditLog.create({
      data: { actorId: actor.id, action: "PROGRAM_RUBRIC_UPDATED", targetType: "PROJECT_PROGRAM", targetId: locked.program.id, metadata: { rubricId, judgeId, reopenedSubmission: true } },
    });
    return { ok: true };
  });
  if (result.ok) revalidateRubric(rubricId);
  return result;
}
