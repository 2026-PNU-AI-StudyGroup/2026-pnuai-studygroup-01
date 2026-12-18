import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { judgedProgramWhere, judgedTopicWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import { sheetTeam } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";

type Client = PrismaClient | Prisma.TransactionClient;

/** 자문위원이 심사하러 온 프로그램 화면. */
export function advisorProgramHref(programId: string): string {
  return `/topics?programId=${encodeURIComponent(programId)}`;
}

/** 지금 채점할 프로젝트가 하나라도 있는 심사위원인지. 메뉴의 "심사"와 첫 화면이 이 값을 본다. */
export async function hasJudgingProjects(client: Client, userId: string): Promise<boolean> {
  return await client.topic.count({ where: judgedTopicWhere(userId) }) > 0;
}

/**
 * 자문위원을 세울 첫 화면.
 *
 * 채점할 프로젝트가 있으면 심사 화면으로, 아직 팀이 없으면 불려 온 프로그램 화면으로 보낸다.
 * 초대가 하나도 없으면 /topics 가 스스로 "심사할 프로그램이 없습니다" 를 세운다.
 */
export async function findAdvisorLandingPath(client: Client, userId: string): Promise<string> {
  const [assigned, invitation] = await Promise.all([
    hasJudgingProjects(client, userId),
    client.programAdvisorInvitation.findFirst({
      where: { userId, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: { programId: true },
    }),
  ]);
  if (assigned) return "/advisor";
  return invitation ? advisorProgramHref(invitation.programId) : "/topics";
}

const HOUR = 3_600_000;

function sheetWhere(userId: string, now: Date): Prisma.RubricDefinitionWhereInput {
  return { archivedAt: null, legacy: false, program: { AND: [judgedProgramWhere(userId), { endsAt: { gte: now } }] } };
}

/** 오늘(한국 시간) 마감인 채점표 중 가장 이른 것의 시트 경로. 심사날엔 로그인하면 바로 이리로 온다. */
export async function findTodaySheetPath(client: Client, userId: string, now: Date): Promise<string | null> {
  // 한국은 서머타임이 없어 9시간만 밀면 달력 날짜가 나온다.
  const dayStart = Math.floor((now.getTime() + 9 * HOUR) / (24 * HOUR)) * 24 * HOUR - 9 * HOUR;
  const rubric = await client.rubricDefinition.findFirst({
    // 이미 최종 제출한 채점표와 시트에 오를 팀이 없는 채점표는 보낼 필요가 없다
    where: {
      ...sheetWhere(userId, now), finalizedAt: null, gradingDueAt: { gte: now, lt: new Date(dayStart + 24 * HOUR) },
      judgeSubmissions: { none: { judgeId: userId } }, evaluations: { some: { projectTeam: sheetTeam } },
    },
    orderBy: { gradingDueAt: "asc" },
    select: { id: true },
  });
  return rubric ? `/advisor/sheet/${rubric.id}` : null;
}

/** 메뉴 "심사"가 가는 시트: 마감 전 중 가장 이른 것, 없으면 마감이 가장 최근인 것. */
export async function findJudgeSheetPath(client: Client, userId: string, now: Date): Promise<string | null> {
  const base = sheetWhere(userId, now);
  const rubric = await client.rubricDefinition.findFirst({
    where: { ...base, finalizedAt: null, gradingDueAt: { gte: now } },
    orderBy: { gradingDueAt: "asc" },
    select: { id: true },
  }) ?? await client.rubricDefinition.findFirst({ where: base, orderBy: { gradingDueAt: "desc" }, select: { id: true } });
  return rubric ? `/advisor/sheet/${rubric.id}` : null;
}
