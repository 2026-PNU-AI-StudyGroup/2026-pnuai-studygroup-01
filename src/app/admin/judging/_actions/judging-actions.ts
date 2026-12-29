"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { judgeTotal } from "@/modules/advisor/domain/judge-total";
import { scoringPhase } from "@/modules/advisor/domain/scoring-phase";
import { programJudgesSelect, sheetTeamWhere } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

type SaveResult = { ok: true } | { ok: false; message: string };

const OUT_OF_RANGE = "합계는 0부터 만점까지입니다.";
const NOT_FOUND: SaveResult = { ok: false, message: "채점표를 찾을 수 없습니다." };

// 위원 id 는 better-auth 문자열이라 uuid 가 아니다
const schema = z.object({
  rubricId: z.string().uuid(),
  entries: z.array(z.object({ teamId: z.string().uuid(), judgeId: z.string().min(1).max(64), total: z.number().int().nullable() })).min(1).max(2000)
    // 같은 칸이 두 번 오면 어느 값을 쓸지 모호하다
    .refine((entries) => new Set(entries.map((entry) => `${entry.teamId}:${entry.judgeId}`)).size === entries.length),
});

/** 회의 뒤 관리자가 위원 합계를 고친다. 마감 뒤, 확정 전에만. 원래 합과 같거나 비우면 조정값을 지운다. */
export async function saveAdjustedTotalsAction(input: z.input<typeof schema>): Promise<SaveResult> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") return { ok: false, message: "관리자만 수정할 수 있습니다." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return parsed.error.issues.some((issue) => issue.path.at(-1) === "total") ? { ok: false, message: OUT_OF_RANGE } : NOT_FOUND;
  }
  const { rubricId, entries } = parsed.data;

  const result = await prisma.$transaction(async (tx): Promise<SaveResult> => {
    const found = await tx.rubricDefinition.findUnique({ where: { id: rubricId }, select: { programId: true } });
    if (!found) return NOT_FOUND;
    // 위원 저장, 확정과 같은 project_program 행 잠금
    const [program] = await tx.$queryRaw<Array<{ id: string; endsAt: Date }>>(Prisma.sql`
      SELECT "id", "endsAt" FROM "project_program" WHERE "id" = ${found.programId} FOR UPDATE
    `);
    if (!program) return NOT_FOUND;
    const rubric = await tx.rubricDefinition.findUnique({
      where: { id: rubricId },
      select: { gradingDueAt: true, finalizedAt: true, criteria: { select: { id: true, maxPoints: true } } },
    });
    if (!rubric) return NOT_FOUND;
    const phase = scoringPhase(rubric, program.endsAt, new Date());
    if (phase === "SCORING") return { ok: false, message: "마감 후에 수정할 수 있습니다." };
    if (phase === "FINAL") return { ok: false, message: "확정된 채점표입니다." };
    const maxTotal = rubric.criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0);
    if (entries.some(({ total }) => total !== null && (total < 0 || total > maxTotal))) return { ok: false, message: OUT_OF_RANGE };

    const [teams, judges] = await Promise.all([
      tx.projectTeam.findMany({ where: { ...sheetTeamWhere(program.id, rubricId), id: { in: entries.map((entry) => entry.teamId) } }, select: { id: true } }),
      tx.projectProgram.findUnique({ where: { id: program.id }, select: programJudgesSelect }),
    ]);
    const teamIds = new Set(teams.map((team) => team.id));
    const judgeIds = new Set([...(judges?.judges ?? []), ...(judges?.advisorInvitations ?? [])].map(({ user }) => user.id));
    if (entries.some((entry) => !teamIds.has(entry.teamId) || !judgeIds.has(entry.judgeId))) return NOT_FOUND;

    const criterionIds = new Set(rubric.criteria.map((criterion) => criterion.id));
    const evaluations = await tx.advisorEvaluation.findMany({
      where: { rubricId, projectTeamId: { in: [...teamIds] }, advisorId: { in: [...judgeIds] } },
      select: { id: true, advisorId: true, projectTeamId: true, scores: { select: { criterionId: true, points: true } } },
    });
    for (const entry of entries) {
      const evaluation = evaluations.find((item) => item.projectTeamId === entry.teamId && item.advisorId === entry.judgeId);
      const original = judgeTotal(evaluation?.scores.filter((score) => criterionIds.has(score.criterionId)).map((score) => score.points) ?? [], null);
      const adjustedTotal = entry.total === null || entry.total === original ? null : entry.total;
      if (evaluation) await tx.advisorEvaluation.update({ where: { id: evaluation.id }, data: { adjustedTotal } });
      else if (adjustedTotal !== null) await tx.advisorEvaluation.create({ data: { projectTeamId: entry.teamId, advisorId: entry.judgeId, rubricId, adjustedTotal } });
    }
    await tx.auditLog.create({
      data: { actorId: actor.id, action: "PROGRAM_RUBRIC_UPDATED", targetType: "PROJECT_PROGRAM", targetId: program.id, metadata: { rubricId, adjustedTotals: entries.length } },
    });
    return { ok: true };
  });
  if (result.ok) revalidatePath(`/admin/judging/${rubricId}`);
  return result;
}
