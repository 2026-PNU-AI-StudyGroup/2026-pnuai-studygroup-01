import type { PrismaClient, UserRole } from "@/generated/prisma/client";
import { summarizeJudging } from "@/modules/advisor/domain/judging-board";
import { canSeeOtherJudges, scoringPhase, type ScoringPhase } from "@/modules/advisor/domain/scoring-phase";
import { loadSheetTeams, programJudgesSelect } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";

const liveRubric = { archivedAt: null, legacy: false } as const;

type BoardHead = {
  rubric: { id: string; title: string; gradingDueAt: Date; finalizedAt: Date | null; programId: string; programName: string; programEndsAt: Date; maxTotal: number };
  phase: ScoringPhase;
  tabs: Array<{ rubricId: string; title: string; gradingDueAt: Date; phase: ScoringPhase }>;
};
export type JudgingBoard =
  | (BoardHead & { locked: true })
  | (BoardHead & {
    locked: false;
    teams: Awaited<ReturnType<typeof loadSheetTeams>>;
    judges: Array<{ id: string; name: string }>;
    summary: ReturnType<typeof summarizeJudging>;
  });

/** 관리자 심사 취합. 관리자가 아니면 null. 심사위원을 겸한 관리자는 마감 전에 점수를 읽지 않는다. */
export async function loadJudgingBoard(
  client: PrismaClient,
  input: { rubricId: string; viewerId: string; viewerRole: UserRole },
  now: Date,
): Promise<JudgingBoard | null> {
  if (input.viewerRole !== "ADMIN") return null;
  const rubric = await client.rubricDefinition.findFirst({
    where: { id: input.rubricId, ...liveRubric },
    select: {
      id: true,
      title: true,
      gradingDueAt: true,
      finalizedAt: true,
      criteria: { orderBy: { position: "asc" }, select: { id: true, maxPoints: true } },
      program: {
        select: {
          id: true,
          name: true,
          endsAt: true,
          ...programJudgesSelect,
          rubricDefinitions: { where: liveRubric, orderBy: { gradingDueAt: "asc" }, select: { id: true, title: true, gradingDueAt: true, finalizedAt: true } },
        },
      },
    },
  });
  if (!rubric) return null;

  const { program } = rubric;
  const phase = scoringPhase(rubric, program.endsAt, now);
  const judges = [...new Map([...program.judges, ...program.advisorInvitations].map(({ user }) => [user.id, user])).values()];
  const head: BoardHead = {
    rubric: {
      id: rubric.id, title: rubric.title, gradingDueAt: rubric.gradingDueAt, finalizedAt: rubric.finalizedAt,
      programId: program.id, programName: program.name, programEndsAt: program.endsAt,
      maxTotal: rubric.criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0),
    },
    phase,
    tabs: program.rubricDefinitions.map((item) => ({ rubricId: item.id, title: item.title, gradingDueAt: item.gradingDueAt, phase: scoringPhase(item, program.endsAt, now) })),
  };
  if (!canSeeOtherJudges(phase, { isAdmin: true, isJudge: judges.some((judge) => judge.id === input.viewerId) })) return { ...head, locked: true };

  const teams = await loadSheetTeams(client, program.id, rubric.id);
  const [evaluations, submissions] = await Promise.all([
    client.advisorEvaluation.findMany({
      where: { rubricId: rubric.id, projectTeamId: { in: teams.map((team) => team.teamId) }, advisorId: { in: judges.map((judge) => judge.id) } },
      select: { advisorId: true, projectTeamId: true, adjustedTotal: true, scores: { select: { criterionId: true, points: true, updatedAt: true } } },
    }),
    client.judgeRubricSubmission.findMany({ where: { rubricId: rubric.id }, select: { judgeId: true, submittedAt: true } }),
  ]);
  const summary = summarizeJudging({
    criteria: rubric.criteria,
    teams,
    judges,
    evaluations: evaluations.map((evaluation) => ({ judgeId: evaluation.advisorId, teamId: evaluation.projectTeamId, adjustedTotal: evaluation.adjustedTotal, scores: evaluation.scores })),
    submissions,
  });
  return { ...head, locked: false, teams, judges, summary };
}

/** 메뉴에서 열 채점표: 진행 중 프로그램의 확정 전 채점표 중 마감이 지금과 가장 가까운 것, 없으면 가장 최근 채점표. */
export async function findJudgingRubricId(client: PrismaClient, now: Date): Promise<string | null> {
  const open = await client.rubricDefinition.findMany({
    where: { ...liveRubric, finalizedAt: null, program: { endsAt: { gte: now } } },
    select: { id: true, gradingDueAt: true },
  });
  const distance = (due: Date) => Math.abs(due.getTime() - now.getTime());
  const nearest = open.sort((a, b) => distance(a.gradingDueAt) - distance(b.gradingDueAt))[0];
  if (nearest) return nearest.id;
  const latest = await client.rubricDefinition.findFirst({ where: liveRubric, orderBy: { gradingDueAt: "desc" }, select: { id: true } });
  return latest?.id ?? null;
}
