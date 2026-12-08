import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { judgedTopicWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";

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
