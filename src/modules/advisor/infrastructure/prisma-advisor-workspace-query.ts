import type { PrismaClient } from "@/generated/prisma/client";
import { usableAssignmentWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import { findTeamRubrics } from "@/modules/advisor/infrastructure/prisma-advisor-review-repository";

// 자문위원 담당 목록.
export async function listAssignedProjects(client: PrismaClient, advisorId: string) {
  const rows = await client.projectAdvisor.findMany({
    where: usableAssignmentWhere(advisorId),
    orderBy: { createdAt: "asc" },
    select: {
      topic: {
        select: {
          id: true,
          title: true,
          program: { select: { id: true, name: true } },
          projectTeam: { select: { id: true, name: true, confirmedAt: true } },
        },
      },
    },
  });
  return rows.map(({ topic: { projectTeam, ...topic } }) => ({ ...topic, team: projectTeam }));
}

/** 팀마다 배정된 채점표 수, 이 위원이 저장한 채점표 수, 남긴 피드백 수. 상세 화면과 같은 채점표(보관, 예전 것 제외)만 센다. */
export async function reviewProgress(client: PrismaClient, advisorId: string, teamIds: string[]) {
  if (!teamIds.length) return new Map<string, { rubrics: number; scored: number; feedback: number }>();
  const rubric = { archivedAt: null, legacy: false };
  const [rubrics, scored, feedback] = await Promise.all([
    client.projectTeamRubricEvaluation.groupBy({ by: ["projectTeamId"], where: { projectTeamId: { in: teamIds }, rubric }, _count: { _all: true } }),
    client.advisorEvaluation.groupBy({ by: ["projectTeamId"], where: { advisorId, projectTeamId: { in: teamIds }, rubric }, _count: { _all: true } }),
    client.advisorFeedback.groupBy({ by: ["projectTeamId"], where: { advisorId, projectTeamId: { in: teamIds } }, _count: { _all: true } }),
  ]);
  const count = (rows: Array<{ projectTeamId: string; _count: { _all: number } }>, teamId: string) => rows.find((row) => row.projectTeamId === teamId)?._count._all ?? 0;
  return new Map(teamIds.map((teamId) => [teamId, { rubrics: count(rubrics, teamId), scored: count(scored, teamId), feedback: count(feedback, teamId) }]));
}

/** 이 위원이 다음에 열 프로젝트. 지금 것 뒤에서 채점이 남은 첫 프로젝트, 없으면 그냥 다음 프로젝트. */
export function nextAssignedProject<T extends { id: string; team: { id: string } | null }>(
  projects: T[],
  currentId: string,
  progress: Map<string, { rubrics: number; scored: number }>,
): { project: T; unscored: boolean } | null {
  const index = projects.findIndex(({ id }) => id === currentId);
  const rest = [...projects.slice(index + 1), ...projects.slice(0, Math.max(index, 0))];
  const unscored = rest.find(({ team }) => {
    const row = team ? progress.get(team.id) : undefined;
    return row ? row.scored < row.rubrics : false;
  });
  if (unscored) return { project: unscored, unscored: true };
  const next = projects[index + 1];
  return next ? { project: next, unscored: false } : null;
}

// 상세: 할당 검증 포함(비할당이면 null → notFound).
export async function findAssignedProject(client: PrismaClient, advisorId: string, topicId: string) {
  const assignment = await client.projectAdvisor.findFirst({
    where: { topicId, ...usableAssignmentWhere(advisorId) },
    select: {
      topic: {
        select: {
          id: true,
          title: true,
          description: true,
          program: { select: { id: true, name: true, endsAt: true } },
          projectTeam: {
            select: {
              id: true,
              name: true,
              showcaseIntro: true,
              artifacts: {
                orderBy: [{ position: "asc" }, { createdAt: "asc" }],
                select: { id: true, type: true, title: true, fileId: true, externalUrl: true, createdAt: true },
              },
              reports: {
                orderBy: { dueAt: "asc" },
                select: {
                  id: true,
                  titleSnapshot: true,
                  versions: {
                    orderBy: { version: "desc" },
                    take: 1,
                    select: { version: true, fileId: true, submittedAt: true, file: { select: { originalName: true } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!assignment) return null;
  const { projectTeam, ...topic } = assignment.topic;
  return { ...topic, team: projectTeam };
}

// 상세 화면 폼용: 팀에 배정된 채점표별 항목 + 이 위원이 이미 남긴 점수·피드백.
export async function findAdvisorReview(client: PrismaClient, advisorId: string, teamId: string) {
  const rubrics = await findTeamRubrics(client, teamId);
  const [evaluations, feedback] = await Promise.all([
    client.advisorEvaluation.findMany({
      where: { projectTeamId: teamId, advisorId },
      select: { rubricId: true, scores: { select: { criterionId: true, points: true } } },
    }),
    client.advisorFeedback.findMany({
      where: { projectTeamId: teamId, advisorId },
      orderBy: { createdAt: "desc" },
      select: { id: true, body: true, createdAt: true },
    }),
  ]);
  const pointsByRubric = new Map(
    evaluations.map((evaluation) => [evaluation.rubricId, new Map(evaluation.scores.map((score) => [score.criterionId, score.points]))]),
  );
  return {
    rubrics: rubrics.map((rubric) => {
      const points = pointsByRubric.get(rubric.id);
      return { ...rubric, criteria: rubric.criteria.map((criterion) => ({ ...criterion, points: points?.get(criterion.id) ?? null })) };
    }),
    feedback,
  };
}
