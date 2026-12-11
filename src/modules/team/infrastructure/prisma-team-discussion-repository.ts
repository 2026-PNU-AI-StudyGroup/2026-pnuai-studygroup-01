import { randomUUID } from "node:crypto";
import { activeProfessorAccessEmails, supervisedProjectSelect } from "@/modules/identity/infrastructure/professor-access-lookup";
import { directSupervisorIds } from "@/modules/project-assistant/domain/direct-supervisor";

import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { createDiscussionNotifications } from "@/modules/notification/infrastructure/notification-events";
import type { DiscussionPostWriter } from "@/modules/team/application/team-workspace-ports";
import { enqueueTranslations } from "@/modules/translation/application/translation-queue";
import { teamActorSql } from "@/modules/team/infrastructure/prisma-team-workspace-authorization";

export class PrismaTeamDiscussionRepository
  implements DiscussionPostWriter
{
  constructor(private readonly client: PrismaClient) {}

  createDiscussionPost(input: {
    teamId: string;
    actor: CurrentActor;
    content: string;
  }): Promise<{ id: string } | null> {
    const id = randomUUID();
    const createdAt = new Date();
    return this.client.$transaction(async (transaction) => {
      const rows = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        INSERT INTO "discussion_post" ("id", "projectTeamId", "authorId", "content", "createdAt")
        SELECT ${id}, "project_team"."id", ${input.actor.id}, ${input.content}, ${createdAt}
        FROM "project_team"
        WHERE "project_team"."id" = ${input.teamId}
          AND EXISTS (
            SELECT 1 FROM "topic"
            JOIN "project_program" ON "project_program"."id" = "topic"."programId"
            WHERE "topic"."id" = "project_team"."projectId"
              AND "topic"."status" = 'ACTIVE'
              AND "project_program"."endsAt" > ${createdAt}
          )
          AND ${teamActorSql(input.actor)}
        RETURNING "id"
      `);
      if (!rows[0]) return null;
      await enqueueTranslations(transaction, [input.content]);

      const team = await transaction.projectTeam.findUniqueOrThrow({
        where: { id: input.teamId },
        select: { project: { select: { id: true, ...supervisedProjectSelect } } },
      });
      const [members, assistants, author] = await Promise.all([
        transaction.projectTeamMembership.findMany({
          where: { projectTeamId: input.teamId, endedAt: null },
          select: { userId: true },
        }),
        transaction.projectAssistant.findMany({
          where: { topicId: team.project.id },
          select: { userId: true },
        }),
        transaction.user.findUniqueOrThrow({
          where: { id: input.actor.id },
          select: { name: true },
        }),
      ]);
      // 담당자가 지도교수일 때만 알린다. 학생 등록 프로젝트를 관리자 경로로 승인하면
      // 승인한 관리자가 managerId 로 박혀서, 자기가 승인한 모든 팀의 대화 알림을 다 받게 된다.
      // managerId 를 지도교수로만 해석하는 것은 project-supervisor-authorization 과 같은 규칙이다.
      const supervisorIds = directSupervisorIds(team.project, await activeProfessorAccessEmails(transaction));
      const recipientIds = [...new Set([
        ...supervisorIds,
        ...members.map(({ userId }) => userId),
        ...assistants.map(({ userId }) => userId),
      ])].filter((userId) => userId !== input.actor.id);
      const messagePreview = input.content.replace(/\s+/g, " ").slice(0, 160);
      await createDiscussionNotifications(
        transaction,
        recipientIds.map((recipientId) => ({
          recipientId,
          title: "새 팀 대화 메시지가 도착했습니다",
          body: `${author.name} · ${messagePreview}`,
          titleEn: "New team discussion message",
          bodyEn: `${author.name} · ${messagePreview}`,
          href: `/projects/${team.project.id}/discussion`,
          dedupeKey: `discussion:${id}:${recipientId}`,
          createdAt,
        })),
      );

      return rows[0];
    });
  }
}
