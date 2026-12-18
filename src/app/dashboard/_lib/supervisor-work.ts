import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { teamSupervisorWhere } from "@/modules/project-assistant/infrastructure/project-supervisor-authorization";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type SupervisorWorkItem = {
  key: string;
  kind: "REPORT_REVIEW" | "SCORING";
  title: string;
  projectTitle: string;
  /** 보고서는 검토 창이 열린 채로, 채점은 평가 탭으로. */
  href: string;
  /** 보고서는 제출 시각(오래 기다린 것부터), 채점과 심사는 채점 마감. */
  at: Date;
};

/** 지도 교수와 조교가 지금 손댈 일: 검토를 기다리는 최신 보고서, 마감 전인데 덜 채운 채점표. 진행 중 팀만 본다. */
export async function listSupervisorWork(actor: CurrentActor, now: Date): Promise<SupervisorWorkItem[]> {
  const liveTeam = { AND: [teamSupervisorWhere(actor), { confirmedAt: { not: null } }, { project: { program: { endsAt: { gte: now } } } }] };
  const project = { select: { projectId: true, project: { select: { title: true } } } };
  const [reports, evaluations] = await Promise.all([
    prisma.report.findMany({
      where: { projectTeam: liveTeam, versions: { some: { decision: null } } },
      select: { id: true, titleSnapshot: true, projectTeam: project, versions: { orderBy: { version: "desc" }, take: 1, select: { submittedAt: true, decision: { select: { id: true } } } } },
    }),
    prisma.projectTeamRubricEvaluation.findMany({
      where: { projectTeam: liveTeam, rubric: { archivedAt: null, legacy: false, gradingDueAt: { gte: now } } },
      select: { id: true, rubric: { select: { title: true, gradingDueAt: true, _count: { select: { criteria: true } } } }, _count: { select: { scores: true } }, projectTeam: project },
    }),
  ]);
  const reviews: SupervisorWorkItem[] = reports.flatMap(({ id, titleSnapshot, projectTeam, versions: [latest] }) => latest && !latest.decision
    ? [{ key: `report:${id}`, kind: "REPORT_REVIEW" as const, title: titleSnapshot, projectTitle: projectTeam.project.title, href: `/projects/${projectTeam.projectId}/reports?open=${id}`, at: latest.submittedAt }]
    : []);
  const scoring: SupervisorWorkItem[] = evaluations.flatMap(({ id, rubric, _count, projectTeam }) => _count.scores < rubric._count.criteria
    ? [{ key: `rubric:${id}`, kind: "SCORING" as const, title: rubric.title, projectTitle: projectTeam.project.title, href: `/projects/${projectTeam.projectId}/evaluations`, at: rubric.gradingDueAt }]
    : []);
  return [...reviews, ...scoring].sort((left, right) => left.at.getTime() - right.at.getTime());
}
