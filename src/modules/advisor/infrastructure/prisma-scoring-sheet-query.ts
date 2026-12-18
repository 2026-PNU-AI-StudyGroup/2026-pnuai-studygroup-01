import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { scoringPhase } from "@/modules/advisor/domain/scoring-phase";
import { judgedProgramWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import type { ScoringSheet } from "@/modules/advisor/domain/sheet-summary";

// 제출할 때 잠금 안에서도 같은 질의를 쓴다
type Client = PrismaClient | Prisma.TransactionClient;

export type { ScoringSheet, SheetCell } from "@/modules/advisor/domain/sheet-summary";

// 심사위원 기준은 judgedProgramWhere 와 같다: 교수 권한을 잃은 지정, 거두거나 멈춘 초대는 뺀다
export const programJudgesSelect = {
  judges: { where: { user: { role: { in: ["PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" } }, select: { user: { select: { id: true, name: true } } } },
  advisorInvitations: { where: { revokedAt: null, suspendedAt: null }, select: { user: { select: { id: true, name: true } } } },
} satisfies Prisma.ProjectProgramSelect;

// 시트에 오르는 팀: 확정된 진행 중 팀 중 그 채점표 평가가 있는 팀
export const sheetTeam = {
  confirmedAt: { not: null },
  project: { status: "ACTIVE", author: { isTestAccount: false } },
} satisfies Prisma.ProjectTeamWhereInput;

export function sheetTeamWhere(programId: string, rubricId: string) {
  return {
    ...sheetTeam,
    project: { programId, ...sheetTeam.project },
    rubricEvaluations: { some: { rubricId } },
  } satisfies Prisma.ProjectTeamWhereInput;
}

/** 팀은 번호 순, 번호 없는 팀은 뒤에 이름 순. */
export async function loadSheetTeams(client: Client, programId: string, rubricId: string) {
  const teamRows = await client.projectTeam.findMany({
    where: sheetTeamWhere(programId, rubricId),
    select: { id: true, name: true, number: true, project: { select: { id: true, title: true } } },
  });
  return teamRows
    .map((team) => ({ teamId: team.id, topicId: team.project.id, number: team.number, name: team.name, projectTitle: team.project.title }))
    .sort((a, b) => (a.number === null) !== (b.number === null) ? (a.number === null ? 1 : -1) : (a.number ?? 0) - (b.number ?? 0) || a.name.localeCompare(b.name, "ko"));
}

/** 심사위원 본인의 시트. 다른 위원 점수는 읽지 않는다. 그 프로그램 심사위원이 아니면(관리자도) null. */
export async function loadScoringSheet(
  client: Client,
  input: { rubricId: string; viewerId: string },
  now: Date,
): Promise<ScoringSheet | null> {
  const rubric = await client.rubricDefinition.findFirst({
    where: { id: input.rubricId, archivedAt: null, legacy: false },
    select: {
      id: true,
      title: true,
      gradingDueAt: true,
      finalizedAt: true,
      criteria: { orderBy: { position: "asc" }, select: { id: true, label: true, maxPoints: true } },
      program: {
        select: {
          id: true,
          name: true,
          endsAt: true,
          ...programJudgesSelect,
        },
      },
    },
  });
  if (!rubric) return null;

  const { program } = rubric;
  if (![...program.judges, ...program.advisorInvitations].some(({ user }) => user.id === input.viewerId)) return null;

  const teams = await loadSheetTeams(client, program.id, rubric.id);

  const [evaluations, submission] = await Promise.all([client.advisorEvaluation.findMany({
    where: { rubricId: rubric.id, advisorId: input.viewerId, projectTeamId: { in: teams.map((team) => team.teamId) } },
    select: {
      advisorId: true,
      projectTeamId: true,
      note: true,
      scores: { select: { criterionId: true, points: true } },
    },
  }), client.judgeRubricSubmission.findUnique({
    where: { rubricId_judgeId: { rubricId: rubric.id, judgeId: input.viewerId } },
    select: { submittedAt: true },
  })]);

  const criterionIds = new Set(rubric.criteria.map((criterion) => criterion.id));
  const cells = evaluations.flatMap((evaluation) =>
    evaluation.scores.filter((score) => criterionIds.has(score.criterionId)).map((score) => ({ judgeId: evaluation.advisorId, teamId: evaluation.projectTeamId, ...score })),
  );
  const notes = evaluations.flatMap((evaluation) =>
    evaluation.note ? [{ judgeId: evaluation.advisorId, teamId: evaluation.projectTeamId, note: evaluation.note }] : [],
  );

  return {
    rubric: { id: rubric.id, title: rubric.title, gradingDueAt: rubric.gradingDueAt, finalizedAt: rubric.finalizedAt, programId: program.id, programName: program.name, programEndsAt: program.endsAt, criteria: rubric.criteria },
    phase: scoringPhase(rubric, program.endsAt, now),
    teams,
    cells,
    notes,
    submittedAt: submission?.submittedAt ?? null,
  };
}

/** 시트 위 탭: 진행 중 프로그램마다 심사하는 채점표. 점수는 읽지 않는다. */
export async function listJudgeRubrics(client: PrismaClient, viewerId: string, now: Date) {
  const programs = await client.projectProgram.findMany({
    // 끝난 프로그램은 탭에 올리지 않는다
    where: { AND: [judgedProgramWhere(viewerId), { endsAt: { gte: now } }] },
    orderBy: { endsAt: "asc" },
    select: {
      id: true,
      rubricDefinitions: {
        where: { archivedAt: null, legacy: false },
        orderBy: { gradingDueAt: "asc" },
        select: { id: true, title: true, gradingDueAt: true },
      },
    },
  });
  return programs.map((program) => ({
    programId: program.id,
    rubrics: program.rubricDefinitions.map((rubric) => ({ rubricId: rubric.id, title: rubric.title, gradingDueAt: rubric.gradingDueAt })),
  }));
}
