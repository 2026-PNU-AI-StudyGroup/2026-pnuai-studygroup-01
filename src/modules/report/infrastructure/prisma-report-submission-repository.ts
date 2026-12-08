import { randomUUID } from "node:crypto";

import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { createReportActivityNotifications } from "@/modules/notification/infrastructure/notification-events";
import type { ReportSubmissionRejection, ReportSubmissionWriter } from "@/modules/report/application/report-ports";

export class PrismaReportSubmissionRepository
  implements ReportSubmissionWriter
{
  constructor(private readonly client: PrismaClient) {}

  submit(input: {
    teamId: string;
    reportId: string;
    actor: CurrentActor;
    fileId: string;
    description: string;
    submittedAt: Date;
  }): Promise<{ reportId: string; version: number } | { rejected: ReportSubmissionRejection }> {
    return this.client.$transaction(async (transaction) => {
      const programs = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "project_program"."id"
        FROM "project_program"
        JOIN "topic" ON "topic"."programId" = "project_program"."id"
        JOIN "project_team" ON "project_team"."projectId" = "topic"."id"
        JOIN "report" ON "report"."projectTeamId" = "project_team"."id"
        WHERE "project_team"."id" = ${input.teamId}
          AND "report"."id" = ${input.reportId}
          AND "topic"."status" = 'ACTIVE'
          AND ${input.submittedAt} < "project_program"."endsAt"
        FOR UPDATE OF "project_program"
      `);
      if (programs.length !== 1) return { rejected: "PROGRAM_CLOSED" as const };
      const authorized = await transaction.$queryRaw<Array<{
        id: string;
        managerId: string | null;
        projectId: string;
        name: string;
      }>>(Prisma.sql`
        SELECT "project_team"."id", "topic"."managerId", "project_team"."projectId", "project_team"."name"
        FROM "project_team"
        JOIN "topic" ON "topic"."id" = "project_team"."projectId"
        JOIN "project_program" ON "project_program"."id" = "topic"."programId"
        WHERE "project_team"."id" = ${input.teamId}
          AND "topic"."status" = 'ACTIVE'
          AND "project_team"."confirmedAt" IS NOT NULL
          AND ${input.submittedAt} < "project_program"."endsAt"
          AND (
            ${input.actor.role}::"UserRole" = 'ADMIN'
            OR (
              ${input.submittedAt} >= "project_program"."executionStartsAt"
              AND ${input.submittedAt} <= "project_program"."executionEndsAt"
              AND EXISTS (
                SELECT 1 FROM "project_team_membership"
                WHERE "projectTeamId" = "project_team"."id"
                  AND "userId" = ${input.actor.id}
                  AND "endedAt" IS NULL
              )
            )
          )
        FOR UPDATE OF "project_team"
      `);
      if (authorized.length !== 1) {
        // 어느 조건에 걸렸는지 다시 읽어 이유를 돌려준다.
        const [team] = await transaction.$queryRaw<Array<{ confirmed: boolean; inExecution: boolean; member: boolean }>>(Prisma.sql`
          SELECT
            "project_team"."confirmedAt" IS NOT NULL AS "confirmed",
            (${input.submittedAt} >= "project_program"."executionStartsAt" AND ${input.submittedAt} <= "project_program"."executionEndsAt") AS "inExecution",
            EXISTS (
              SELECT 1 FROM "project_team_membership"
              WHERE "projectTeamId" = "project_team"."id" AND "userId" = ${input.actor.id} AND "endedAt" IS NULL
            ) AS "member"
          FROM "project_team"
          JOIN "topic" ON "topic"."id" = "project_team"."projectId"
          JOIN "project_program" ON "project_program"."id" = "topic"."programId"
          WHERE "project_team"."id" = ${input.teamId}
        `);
        if (team && !team.confirmed) return { rejected: "TEAM_NOT_CONFIRMED" as const };
        const staff = input.actor.role === "ADMIN";
        if (team && !staff && !team.member) return { rejected: "NOT_MEMBER" as const };
        if (team && !staff && !team.inExecution) return { rejected: "OUTSIDE_EXECUTION" as const };
        return { rejected: "PROGRAM_CLOSED" as const };
      }
      const requirements = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "report"."id" FROM "report"
        JOIN "program_report_definition" ON "program_report_definition"."id" = "report"."definitionId"
        WHERE "report"."id" = ${input.reportId}
          AND "report"."projectTeamId" = ${input.teamId}
          AND "report"."submissionEnabled" = true
          AND "program_report_definition"."archivedAt" IS NULL
          AND (
            ${input.actor.role}::"UserRole" = 'ADMIN'
            OR ${input.submittedAt} <= "report"."dueAt"
          )
        FOR UPDATE OF "report"
      `);
      const report = requirements[0];
      if (!report) {
        const [open] = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT "report"."id" FROM "report"
          JOIN "program_report_definition" ON "program_report_definition"."id" = "report"."definitionId"
          WHERE "report"."id" = ${input.reportId}
            AND "report"."submissionEnabled" = true
            AND "program_report_definition"."archivedAt" IS NULL
        `);
        return { rejected: open ? "PAST_DUE" as const : "REPORT_CLOSED" as const };
      }
      const files = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "id" FROM "stored_file"
        WHERE "id" = ${input.fileId}
          AND "projectTeamId" = ${input.teamId}
          AND "ownerId" = ${input.actor.id}
          AND "purpose" = 'REPORT'
          AND "status" = 'READY'
        FOR UPDATE
      `);
      if (files.length !== 1) return { rejected: "FILE_NOT_READY" as const };

      const latest = await transaction.reportVersion.aggregate({
        where: { reportId: report.id },
        _max: { version: true },
      });
      const version = (latest._max.version ?? 0) + 1;
      const reportVersionId = randomUUID();
      await transaction.reportVersion.create({
        data: {
          id: reportVersionId,
          reportId: report.id,
          version,
          fileId: input.fileId,
          submitterId: input.actor.id,
          description: input.description,
          submittedAt: input.submittedAt,
        },
      });
      const assistants = await transaction.projectAssistant.findMany({
        where: { topicId: authorized[0].projectId },
        select: { userId: true },
      });
      const supervisorIds = [...new Set([
        ...(authorized[0].managerId ? [authorized[0].managerId] : []),
        ...assistants.map(({ userId }) => userId),
      ])];
      const reportSnapshot = await transaction.report.findUniqueOrThrow({
        where: { id: report.id },
        select: { titleSnapshot: true },
      });
      await createReportActivityNotifications(
        transaction,
        supervisorIds.map((recipientId) => ({
          dedupeKey: `report-submitted:${reportVersionId}:${recipientId}`,
          recipientId,
          title: `${authorized[0].name} 보고서가 제출되었습니다`,
          body: `${reportSnapshot.titleSnapshot} 버전 ${version}이 제출되었습니다. 최신 파일과 설명을 검토해 주세요.`,
          titleEn: "Report submitted",
          bodyEn: `Version ${version} of ${reportSnapshot.titleSnapshot} was submitted. Review the latest file and description in PMS.`,
          href: `/projects/${authorized[0].projectId}/reports`,
          createdAt: input.submittedAt,
        })),
      );
      return { reportId: report.id, version };
    });
  }
}
