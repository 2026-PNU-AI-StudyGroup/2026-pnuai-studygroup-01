import { Prisma } from "@/generated/prisma/client";
import { judgedTopicWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { teamActorWhere } from "@/modules/team/infrastructure/prisma-team-workspace-authorization";

/**
 * 팀 파일(제출물·보고서)에 접근 가능한 팀 조건.
 * ADMIN: 전체, ADVISOR: 심사하는 프로그램의 팀만, 그 외: 담당 교수/조교, 팀원, 또는 심사위원으로 지정된 프로그램의 팀.
 */
export function teamFileAccessWhere(actor: CurrentActor): Prisma.ProjectTeamWhereInput {
  if (actor.role === "ADMIN") return {};
  const judged = { project: judgedTopicWhere(actor.id) };
  if (actor.role === "ADVISOR") return judged;
  return { OR: [teamActorWhere(actor), judged] };
}
