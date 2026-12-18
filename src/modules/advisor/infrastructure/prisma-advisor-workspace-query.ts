import type { PrismaClient } from "@/generated/prisma/client";
import { judgedTopicWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import { findTeamRubrics } from "@/modules/advisor/infrastructure/prisma-advisor-review-repository";

// 심사 목록: 심사하는 프로그램의 모든 팀. 프로그램끼리 묶이게 프로그램, 팀 이름 순.
export async function listAssignedProjects(client: PrismaClient, judgeId: string) {
  const rows = await client.topic.findMany({
    where: judgedTopicWhere(judgeId),
    orderBy: [{ program: { startsAt: "desc" } }, { programId: "asc" }, { projectTeam: { name: "asc" } }],
    select: {
      id: true,
      title: true,
      program: { select: { id: true, name: true } },
      projectTeam: { select: { id: true, name: true, confirmedAt: true } },
    },
  });
  return rows.map(({ projectTeam, ...topic }) => ({ ...topic, team: projectTeam }));
}

/** 팀마다 배정된 채점표 수, 이 위원이 저장한 채점표 수, 남긴 피드백 수. 상세 화면과 같은 채점표(보관, 예전 것 제외)만 센다. */
export async function reviewProgress(client: PrismaClient, advisorId: string, teamIds: string[]) {
  if (!teamIds.length) return new Map<string, { rubrics: number; scored: number; feedback: number }>();
  const rubric = { archivedAt: null, legacy: false };
  const [rubrics, scored, feedback] = await Promise.all([
    client.projectTeamRubricEvaluation.groupBy({ by: ["projectTeamId"], where: { projectTeamId: { in: teamIds }, rubric }, _count: { _all: true } }),
    // 칸마다 저장하므로 점수가 일부만 있는 평가가 있다. 모든 항목을 채운 것만 센다.
    client.advisorEvaluation.findMany({
      where: { advisorId, projectTeamId: { in: teamIds }, rubric },
      select: { projectTeamId: true, _count: { select: { scores: true } }, rubric: { select: { _count: { select: { criteria: true } } } } },
    }),
    client.advisorFeedback.groupBy({ by: ["projectTeamId"], where: { advisorId, projectTeamId: { in: teamIds } }, _count: { _all: true } }),
  ]);
  const count = (rows: Array<{ projectTeamId: string; _count: { _all: number } }>, teamId: string) => rows.find((row) => row.projectTeamId === teamId)?._count._all ?? 0;
  const filled = (teamId: string) => scored.filter((row) => row.projectTeamId === teamId && row._count.scores === row.rubric._count.criteria).length;
  return new Map(teamIds.map((teamId) => [teamId, { rubrics: count(rubrics, teamId), scored: filled(teamId), feedback: count(feedback, teamId) }]));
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

// 상세: 심사하는 프로그램의 프로젝트가 아니면 null → notFound.
export async function findAssignedProject(client: PrismaClient, advisorId: string, topicId: string) {
  const topic = await client.topic.findFirst({
    where: { id: topicId, ...judgedTopicWhere(advisorId) },
    select: {
      id: true,
      title: true,
      description: true,
      serviceUrl: true,
      sourceUrl: true,
      thumbnailPath: true,
      posterPath: true,
      program: { select: { id: true, name: true, endsAt: true } },
      projectTeam: {
        select: {
          id: true,
          name: true,
          showcaseIntro: true,
          artifacts: {
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { id: true, type: true, title: true, fileId: true, externalUrl: true, position: true, createdAt: true },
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
  });
  if (!topic) return null;
  const { projectTeam, ...rest } = topic;
  return { ...rest, team: projectTeam };
}

// 상세 화면 폼용: 팀에 배정된 채점표별 항목 + 이 위원이 이미 남긴 점수·피드백.
export async function findAdvisorReview(client: PrismaClient, advisorId: string, teamId: string) {
  const rubrics = await findTeamRubrics(client, teamId);
  const [evaluations, feedback, submissions] = await Promise.all([
    client.advisorEvaluation.findMany({
      where: { projectTeamId: teamId, advisorId },
      select: { rubricId: true, scores: { select: { criterionId: true, points: true } } },
    }),
    client.advisorFeedback.findMany({
      where: { projectTeamId: teamId, advisorId },
      orderBy: { createdAt: "desc" },
      select: { id: true, body: true, createdAt: true },
    }),
    client.judgeRubricSubmission.findMany({
      where: { judgeId: advisorId, rubricId: { in: rubrics.map(({ id }) => id) } },
      select: { rubricId: true },
    }),
  ]);
  const submitted = new Set(submissions.map(({ rubricId }) => rubricId));
  const pointsByRubric = new Map(
    evaluations.map((evaluation) => [evaluation.rubricId, new Map(evaluation.scores.map((score) => [score.criterionId, score.points]))]),
  );
  return {
    rubrics: rubrics.map((rubric) => {
      const points = pointsByRubric.get(rubric.id);
      return { ...rubric, submitted: submitted.has(rubric.id), criteria: rubric.criteria.map((criterion) => ({ ...criterion, points: points?.get(criterion.id) ?? null })) };
    }),
    feedback,
  };
}
