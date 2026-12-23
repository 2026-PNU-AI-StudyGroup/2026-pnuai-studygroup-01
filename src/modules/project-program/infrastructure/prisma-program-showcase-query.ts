import type { PrismaClient } from "@/generated/prisma/client";
import type { ShowcaseProgram } from "@/modules/project-program/domain/program-showcase";
import type { UserRole } from "@/modules/identity/domain/user-role";

import { listProgramCategoryOrder } from "./prisma-program-category-order-repository";

const showcaseSelect = { id: true, name: true, category: true, startsAt: true, endsAt: true, bannerFileId: true } as const;

/** 첫 화면 재료. 쿼리 수는 프로그램 수와 무관하게 고정이다(프로그램 1 + 내 프로그램 3~4 + 대분류 순서 1). */
export async function loadProgramShowcase(
  client: PrismaClient,
  actor: { id: string; role: UserRole },
): Promise<{ programs: ShowcaseProgram[]; myProgramIds: Set<string>; categoryOrder: string[] }> {
  const userId = actor.id;
  const [programs, memberships, applications, applicationEntries, managed, judged, categoryOrder] = await Promise.all([
    client.projectProgram.findMany({
      where: actor.role === "ADMIN" ? {} : { isPublic: true },
      select: showcaseSelect,
    }),
    client.projectTeamMembership.findMany({
      where: { userId, endedAt: null },
      select: { projectTeam: { select: { project: { select: { programId: true } } } } },
    }),
    client.programApplication.findMany({ where: { userId }, select: { programId: true } }),
    // 화면 입력 신청서에 들어간 프로그램도 "내 프로그램". 거절한 초대와 취소한 신청서는 뺀다.
    client.programApplicationMember.findMany({
      where: { userId, invite: { not: "DECLINED" }, entry: { status: { not: "CANCELED" } } },
      select: { entry: { select: { programId: true } } },
    }),
    actor.role === "STUDENT"
      ? Promise.resolve([] as { programId: string }[])
      : client.programManager.findMany({ where: { userId }, select: { programId: true } }),
    client.programJudge.findMany({ where: { userId }, select: { programId: true } }),
    listProgramCategoryOrder(client),
  ]);

  const mine = new Set<string>([
    ...memberships.map((row) => row.projectTeam.project.programId),
    ...applications.map((row) => row.programId),
    ...applicationEntries.map((row) => row.entry.programId),
    ...managed.map((row) => row.programId),
    ...judged.map((row) => row.programId),
  ]);
  const visible = new Set(programs.map((program) => program.id));
  const myProgramIds = new Set([...mine].filter((id) => visible.has(id)));
  return { programs, myProgramIds, categoryOrder };
}
