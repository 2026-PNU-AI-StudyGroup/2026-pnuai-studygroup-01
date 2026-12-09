import type { Prisma } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { teamActorWhere } from "@/modules/team/infrastructure/prisma-team-workspace-authorization";
import type { McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import { prisma } from "@/shared/infrastructure/database/prisma";

// 관리자는 전부, 교수는 담당하거나 조교로 맡은 팀(웹 작업 공간과 같은 조건), 학생은 지금 팀원인 팀.
export function mcpTeamAccessWhere(actor: CurrentActor): Prisma.ProjectTeamWhereInput {
  if (actor.role === "ADMIN") return {};
  if (actor.role === "PROFESSOR") return teamActorWhere(actor);
  return { memberships: { some: { userId: actor.id, endedAt: null } } };
}

export class PrismaMcpProjectReader implements McpProjectReader {
  async findActiveUser(userId: string) {
    const user = await prisma.user.findFirst({
      where: { id: userId, role: { in: ["STUDENT", "PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" },
      select: { id: true, role: true },
    });
    return user ? { id: user.id, role: user.role } : null;
  }

  async listAccessibleProjects(actor: CurrentActor) {
    const teams = await prisma.projectTeam.findMany({
      where: {
        ...mcpTeamAccessWhere(actor),
        project: { program: { aiAccessEnabled: true } },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        showcaseIntro: true,
        project: {
          select: {
            id: true,
            title: true,
            description: true,
            serviceUrl: true,
            thumbnailPath: true,
            program: { select: { id: true, name: true, executionStartsAt: true, executionEndsAt: true } },
          },
        },
        artifacts: { orderBy: { position: "asc" }, select: { id: true, type: true, title: true, externalUrl: true, fileId: true } },
        reports: {
          orderBy: { dueAt: "asc" },
          select: {
            id: true,
            titleSnapshot: true,
            dueAt: true,
            required: true,
            submissionEnabled: true,
            _count: { select: { versions: true, feedback: true } },
          },
        },
        _count: { select: { advisorFeedbacks: true } },
      },
    });

    return teams.map((team) => ({
      projectId: team.project.id,
      teamId: team.id,
      title: team.project.title,
      description: team.project.description,
      programId: team.project.program.id,
      programName: team.project.program.name,
      executionStartsAt: team.project.program.executionStartsAt,
      executionEndsAt: team.project.program.executionEndsAt,
      serviceUrl: team.project.serviceUrl,
      thumbnailPath: team.project.thumbnailPath,
      showcaseIntro: team.showcaseIntro,
      artifacts: team.artifacts,
      reports: team.reports.map((report) => ({
        id: report.id,
        title: report.titleSnapshot,
        dueAt: report.dueAt,
        required: report.required,
        submissionEnabled: report.submissionEnabled,
        submittedVersions: report._count.versions,
        feedbackCount: report._count.feedback,
      })),
      advisorFeedbackCount: team._count.advisorFeedbacks,
    }));
  }
}
