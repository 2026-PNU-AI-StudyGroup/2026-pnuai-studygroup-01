import { Prisma } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";

/**
 * 교수 권한을 가진 관리자가 "직접 맡은" 주제. 관리자로 승인만 해도 담당자로 이름이 남으므로,
 * 본인이 등록했거나 학생이 본인을 검토 교수로 고른 주제만 센다.
 */
export function adminProfessorOwnTopicWhere(userId: string): Prisma.TopicWhereInput {
  return {
    managerId: userId,
    OR: [
      { authorId: userId },
      { approvalRequests: { some: { route: "PROFESSOR", requestedProfessorId: userId } } },
    ],
  };
}

function managerClause(actor: CurrentActor): Prisma.TopicWhereInput[] {
  if (actor.role !== "PROFESSOR") return [];
  return [actor.adminProfessor ? adminProfessorOwnTopicWhere(actor.id) : { managerId: actor.id }];
}

function managerSql(actor: CurrentActor): Prisma.Sql {
  if (actor.role !== "PROFESSOR") return Prisma.empty;
  if (!actor.adminProfessor) return Prisma.sql`"topic"."managerId" = ${actor.id} OR`;
  return Prisma.sql`("topic"."managerId" = ${actor.id} AND ("topic"."authorId" = ${actor.id} OR EXISTS (
    SELECT 1 FROM "topic_approval_request" AS own_request
    WHERE own_request."topicId" = "topic"."id" AND own_request."route" = 'PROFESSOR' AND own_request."requestedProfessorId" = ${actor.id}
  ))) OR`;
}

export function topicSupervisorWhere(actor: CurrentActor): Prisma.TopicWhereInput {
  if (actor.role === "ADMIN") return {};
  return {
    OR: [
      ...managerClause(actor),
      { assistants: { some: { userId: actor.id } } },
    ],
  };
}

export function teamSupervisorWhere(actor: CurrentActor): Prisma.ProjectTeamWhereInput {
  if (actor.role === "ADMIN") return {};
  return {
    OR: [
      ...managerClause(actor).map((project) => ({ project })),
      { project: { assistants: { some: { userId: actor.id } } } },
    ],
  };
}

export function topicSupervisorSql(actor: CurrentActor): Prisma.Sql {
  if (actor.role === "ADMIN") return Prisma.sql`TRUE`;
  const manager = managerSql(actor);
  return Prisma.sql`(
    ${manager} EXISTS (
      SELECT 1
      FROM "project_assistant"
      WHERE "project_assistant"."topicId" = "topic"."id"
        AND "project_assistant"."userId" = ${actor.id}
    )
  )`;
}

export function teamSupervisorSql(actor: CurrentActor): Prisma.Sql {
  if (actor.role === "ADMIN") return Prisma.sql`TRUE`;
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM "topic"
    LEFT JOIN "project_assistant"
      ON "project_assistant"."topicId" = "topic"."id"
      AND "project_assistant"."userId" = ${actor.id}
    WHERE "topic"."id" = "project_team"."projectId"
      AND (
        ${managerSql(actor)}
        "project_assistant"."id" IS NOT NULL
      )
  )`;
}
