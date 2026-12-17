import type { PrismaClient, UserRole } from "@/generated/prisma/client";
import { canSeeOtherJudges, scoringPhase, type ScoringPhase } from "@/modules/advisor/domain/scoring-phase";

export type SheetCell = { judgeId: string; teamId: string; criterionId: string; points: number; pointsAtDeadline: number | null; changedAfterDeadline: boolean };
type SheetNote = { judgeId: string; teamId: string; note: string };

export type ScoringSheet = {
  rubric: { id: string; title: string; gradingDueAt: Date; finalizedAt: Date | null; programId: string; programName: string; programEndsAt: Date; criteria: Array<{ id: string; label: string; maxPoints: number }> };
  phase: ScoringPhase;
  viewer: { id: string; isJudge: boolean; isAdmin: boolean; canSeeOthers: boolean; canFinalize: boolean };
  teams: Array<{ teamId: string; topicId: string; number: number | null; name: string; projectTitle: string }>;
  judges: Array<{ id: string; name: string }>;
  cells: SheetCell[];
  notes: SheetNote[];
};

/** 비공개 필터. 채점 중에 다른 위원 점수가 나가지 않게 돌려주기 직전 한 곳에서 건다. */
export function visibleToViewer<T extends { judgeId: string }>(rows: T[], viewer: { id: string; canSeeOthers: boolean }): T[] {
  return viewer.canSeeOthers ? rows : rows.filter((row) => row.judgeId === viewer.id);
}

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
      project: { status: "ACTIVE", author: { isTestAccount: false } },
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
