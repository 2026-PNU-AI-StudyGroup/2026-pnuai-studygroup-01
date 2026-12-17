import type { PrismaClient, UserRole } from "@/generated/prisma/client";
import { canSeeOtherJudges, scoringPhase } from "@/modules/advisor/domain/scoring-phase";
import type { JudgeRubricStatus } from "@/modules/advisor/domain/judge-task";
import { judgedProgramWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import { visibleToViewer, type ScoringSheet } from "@/modules/advisor/domain/sheet-summary";

export type { ScoringSheet, SheetCell } from "@/modules/advisor/domain/sheet-summary";


export async function loadScoringSheet(
  client: PrismaClient,
  input: { rubricId: string; viewerId: string; viewerRole: UserRole },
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
          // 심사위원 기준은 judgedProgramWhere 와 같다: 교수 권한을 잃은 지정, 거두거나 멈춘 초대는 뺀다
          judges: { where: { user: { role: { in: ["PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" } }, select: { user: { select: { id: true, name: true } } } },
          advisorInvitations: { where: { revokedAt: null, suspendedAt: null }, select: { user: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  if (!rubric) return null;

  const { program } = rubric;
  const judgeById = new Map([...program.judges, ...program.advisorInvitations].map(({ user }) => [user.id, user]));
  const isJudge = judgeById.has(input.viewerId);
  const isAdmin = input.viewerRole === "ADMIN";
  if (!isJudge && !isAdmin) return null;

  const phase = scoringPhase(rubric, program.endsAt, now);
  const viewer = { id: input.viewerId, isJudge, isAdmin, canSeeOthers: canSeeOtherJudges(phase, { isJudge, isAdmin }), canFinalize: isAdmin };

  const teamRows = await client.projectTeam.findMany({
    where: {
      confirmedAt: { not: null },
      project: { programId: program.id, status: "ACTIVE", author: { isTestAccount: false } },
      rubricEvaluations: { some: { rubricId: rubric.id } },
    },
    select: { id: true, name: true, number: true, project: { select: { id: true, title: true } } },
  });
  const teams = teamRows
    .map((team) => ({ teamId: team.id, topicId: team.project.id, number: team.number, name: team.name, projectTitle: team.project.title }))
    .sort((a, b) => (a.number === null) !== (b.number === null) ? (a.number === null ? 1 : -1) : (a.number ?? 0) - (b.number ?? 0) || a.name.localeCompare(b.name, "ko"));

  const evaluations = await client.advisorEvaluation.findMany({
    where: { rubricId: rubric.id, advisorId: { in: [...judgeById.keys()] }, projectTeamId: { in: teams.map((team) => team.teamId) } },
    select: {
      advisorId: true,
      projectTeamId: true,
      note: true,
      scores: { select: { criterionId: true, points: true, pointsAtDeadline: true, changedAfterDeadline: true } },
    },
  });

  const cells = evaluations.flatMap((evaluation) =>
    evaluation.scores.map((score) => ({ judgeId: evaluation.advisorId, teamId: evaluation.projectTeamId, ...score })),
  );
  const notes = evaluations.flatMap((evaluation) =>
    evaluation.note ? [{ judgeId: evaluation.advisorId, teamId: evaluation.projectTeamId, note: evaluation.note }] : [],
  );
  // 보는 사람이 심사위원이면 맨 앞, 나머지는 이름 순
  const judges = [...judgeById.values()].sort((a, b) => Number(b.id === input.viewerId) - Number(a.id === input.viewerId) || a.name.localeCompare(b.name, "ko"));

  return {
    rubric: { id: rubric.id, title: rubric.title, gradingDueAt: rubric.gradingDueAt, finalizedAt: rubric.finalizedAt, programId: program.id, programName: program.name, programEndsAt: program.endsAt, criteria: rubric.criteria },
    phase,
    viewer,
    teams,
    judges,
    cells: visibleToViewer(cells, viewer),
    notes: visibleToViewer(notes, viewer),
  };
}

/** 심사위원 첫 화면용. 내 채점 현황만 센다(다른 위원 점수는 읽지 않는다). 쿼리는 프로그램 수와 무관하게 3번. */
export async function listJudgeRubrics(client: PrismaClient, viewerId: string, now: Date): Promise<Array<{ programId: string; programName: string; programEndsAt: Date; rubrics: JudgeRubricStatus[] }>> {
  const programs = await client.projectProgram.findMany({
    // 끝난 프로그램 카드가 쌓이지 않게 한다
    where: { AND: [judgedProgramWhere(viewerId), { endsAt: { gte: now } }] },
    orderBy: { endsAt: "asc" },
    select: {
      id: true,
      name: true,
      endsAt: true,
      rubricDefinitions: {
        where: { archivedAt: null, legacy: false },
        orderBy: { gradingDueAt: "asc" },
        select: { id: true, title: true, gradingDueAt: true, finalizedAt: true, criteria: { select: { id: true } } },
      },
    },
  });
  const rubricIds = programs.flatMap((program) => program.rubricDefinitions.map((rubric) => rubric.id));
  if (!rubricIds.length) return programs.map((program) => ({ programId: program.id, programName: program.name, programEndsAt: program.endsAt, rubrics: [] }));

  // 시트와 같은 팀 기준: 확정된 진행 중 팀 중 그 채점표 평가가 있는 팀
  const teams = await client.projectTeam.findMany({
    where: {
      confirmedAt: { not: null },
      project: { programId: { in: programs.map((program) => program.id) }, status: "ACTIVE", author: { isTestAccount: false } },
      rubricEvaluations: { some: { rubricId: { in: rubricIds } } },
    },
    select: { id: true, project: { select: { programId: true } }, rubricEvaluations: { select: { rubricId: true } } },
  });
  const teamsByRubric = new Map<string, Set<string>>();
  for (const team of teams) {
    for (const { rubricId } of team.rubricEvaluations) {
      if (!teamsByRubric.has(rubricId)) teamsByRubric.set(rubricId, new Set());
      teamsByRubric.get(rubricId)!.add(team.id);
    }
  }
  const evaluations = await client.advisorEvaluation.findMany({
    where: { advisorId: viewerId, rubricId: { in: rubricIds }, projectTeamId: { in: teams.map((team) => team.id) } },
    select: { rubricId: true, projectTeamId: true, scores: { select: { criterionId: true } } },
  });

  return programs.map((program) => ({
    programId: program.id,
    programName: program.name,
    programEndsAt: program.endsAt,
    rubrics: program.rubricDefinitions.map((rubric) => {
      const criterionIds = new Set(rubric.criteria.map((criterion) => criterion.id));
      const teamIds = teamsByRubric.get(rubric.id) ?? new Set<string>();
      const mine = evaluations.filter((evaluation) => evaluation.rubricId === rubric.id && teamIds.has(evaluation.projectTeamId));
      const filled = mine.map((evaluation) => evaluation.scores.filter((score) => criterionIds.has(score.criterionId)).length);
      return {
        rubricId: rubric.id,
        title: rubric.title,
        gradingDueAt: rubric.gradingDueAt,
        phase: scoringPhase(rubric, program.endsAt, now),
        totalTeams: teamIds.size,
        // summarizeSheet 와 같은 기준: 모든 항목을 채운 팀만 완료
        completeTeams: criterionIds.size > 0 ? filled.filter((count) => count === criterionIds.size).length : 0,
        filledCells: filled.reduce((sum, count) => sum + count, 0),
      };
    }),
  }));
}
