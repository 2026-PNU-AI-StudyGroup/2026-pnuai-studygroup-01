import type { McpTeamWorkPort } from "@/modules/ai-access/application/mcp-team-work";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { NotificationService } from "@/modules/notification/application/manage-notifications";
import { PrismaNotificationRepository } from "@/modules/notification/infrastructure/prisma-notification-repository";
import { ReportFeedbackService, ReportQueryService, ReportSubmissionService } from "@/modules/report/application/manage-reports";
import { PrismaReportFeedbackRepository } from "@/modules/report/infrastructure/prisma-report-feedback-repository";
import { PrismaReportQueryRepository } from "@/modules/report/infrastructure/prisma-report-query-repository";
import { PrismaReportSubmissionRepository } from "@/modules/report/infrastructure/prisma-report-submission-repository";
import { TeamDiscussionService, TeamTaskService, TeamWorkspaceQueryService } from "@/modules/team/application/manage-team-workspace";
import { PrismaTeamDiscussionRepository } from "@/modules/team/infrastructure/prisma-team-discussion-repository";
import { PrismaTeamTaskRepository } from "@/modules/team/infrastructure/prisma-team-task-repository";
import { PrismaTeamWorkspaceQueryRepository } from "@/modules/team/infrastructure/prisma-team-workspace-query-repository";
import type { PrismaClient } from "@/generated/prisma/client";

/** 웹 화면의 서버 액션과 같은 서비스를 같은 저장소로 부른다. */
export class ExistingTeamWork implements McpTeamWorkPort {
  constructor(private readonly client: PrismaClient) {}

  reports(actor: CurrentActor, teamId: string) {
    return new ReportQueryService(new PrismaReportQueryRepository(this.client)).get(actor, teamId);
  }

  submitReport(actor: CurrentActor, input: { teamId: string; reportId: string; uploadId: string; description: string }) {
    return new ReportSubmissionService(new PrismaReportSubmissionRepository(this.client)).submit(actor, {
      teamId: input.teamId,
      reportId: input.reportId,
      fileId: input.uploadId,
      description: input.description,
    });
  }

  async addReportFeedback(actor: CurrentActor, input: { reportId: string; body: string }) {
    await new ReportFeedbackService(new PrismaReportFeedbackRepository(this.client)).add(actor, input);
  }

  workspace(actor: CurrentActor, projectId: string) {
    return new TeamWorkspaceQueryService(new PrismaTeamWorkspaceQueryRepository(this.client)).get(actor, projectId);
  }

  createTask(actor: CurrentActor, input: { teamId: string; title: string; dueAt: Date; assigneeIds: string[] }) {
    return new TeamTaskService(new PrismaTeamTaskRepository(this.client)).createTask(actor, input);
  }

  async setTaskDone(actor: CurrentActor, taskId: string, done: boolean) {
    const tasks = new TeamTaskService(new PrismaTeamTaskRepository(this.client));
    await (done ? tasks.completeTask(actor, taskId) : tasks.reopenTask(actor, taskId));
  }

  postDiscussion(actor: CurrentActor, input: { teamId: string; content: string }) {
    return new TeamDiscussionService(new PrismaTeamDiscussionRepository(this.client)).createDiscussionPost(actor, input);
  }

  async notifications(actor: CurrentActor) {
    return (await new NotificationService(new PrismaNotificationRepository(this.client)).list(actor.id, 1)).items;
  }
}
