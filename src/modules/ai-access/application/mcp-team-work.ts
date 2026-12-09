import { McpProjectNotFoundError, type McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import type { ReportWorkspace } from "@/modules/report/application/report-ports";
import type { TeamWorkspace } from "@/modules/team/application/team-workspace-ports";

/** 웹 보고서 탭, 팀 탭, 알림 화면이 쓰는 서비스를 그대로 부른다. 권한과 기간 검사는 그 안에서 한다. */
export interface McpTeamWorkPort {
  reports(actor: CurrentActor, teamId: string): Promise<ReportWorkspace>;
  submitReport(actor: CurrentActor, input: { teamId: string; reportId: string; uploadId: string; description: string }): Promise<{ version: number }>;
  addReportFeedback(actor: CurrentActor, input: { reportId: string; body: string }): Promise<void>;
  workspace(actor: CurrentActor, projectId: string): Promise<TeamWorkspace>;
  createTask(actor: CurrentActor, input: { teamId: string; title: string; dueAt: Date; assigneeIds: string[] }): Promise<{ id: string }>;
  setTaskDone(actor: CurrentActor, taskId: string, done: boolean): Promise<void>;
  postDiscussion(actor: CurrentActor, input: { teamId: string; content: string }): Promise<{ id: string }>;
  notifications(actor: CurrentActor): Promise<Array<{ title: string; body?: string | null; href?: string | null; readAt?: Date | null; createdAt: Date }>>;
}

export class McpTeamWorkService {
  constructor(
    private readonly reader: McpProjectReader,
    private readonly port: McpTeamWorkPort,
    private readonly baseUrl: string,
  ) {}

  async getReports(actor: CurrentActor, projectId: string) {
    const record = await this.find(actor, projectId);
    const workspace = await this.port.reports(actor, record.teamId);
    return workspace.reports.map((report) => ({
      reportId: report.id,
      title: report.title,
      dueAt: report.dueAt.toISOString(),
      required: report.required,
      submissionEnabled: report.submissionEnabled,
      versions: report.versions.map((version) => ({
        reportVersionId: version.id,
        version: version.version,
        fileId: version.fileId,
        fileName: version.fileName,
        description: version.description,
        submittedAt: version.submittedAt.toISOString(),
        submitter: version.submitterName,
        decision: version.decision
          ? { decision: version.decision.decision, comment: version.decision.comment, reviewer: version.decision.reviewerName, decidedAt: version.decision.decidedAt.toISOString() }
          : null,
      })),
      feedback: report.feedback.map((item) => ({ author: item.authorName, role: item.authorRole, body: item.body, createdAt: item.createdAt.toISOString() })),
    }));
  }

  async submitReport(actor: CurrentActor, input: { projectId: string; reportId: string; uploadId: string; description: string }) {
    const record = await this.find(actor, input.projectId);
    await this.reportOf(actor, record.teamId, input.reportId);
    const { version } = await this.port.submitReport(actor, { teamId: record.teamId, reportId: input.reportId, uploadId: input.uploadId, description: input.description });
    return { projectId: input.projectId, reportId: input.reportId, version, url: `${this.baseUrl}/projects/${input.projectId}/reports` };
  }

  async addReportFeedback(actor: CurrentActor, input: { projectId: string; reportId: string; body: string }) {
    const record = await this.find(actor, input.projectId);
    await this.reportOf(actor, record.teamId, input.reportId);
    await this.port.addReportFeedback(actor, { reportId: input.reportId, body: input.body });
    return { projectId: input.projectId, reportId: input.reportId, added: true };
  }

  async getTeam(actor: CurrentActor, projectId: string) {
    await this.find(actor, projectId);
    const workspace = await this.port.workspace(actor, projectId);
    // 연락처는 넘기지 않는다. 이름과 역할만으로 할 일 담당자를 고를 수 있다.
    return {
      projectId,
      teamName: workspace.name,
      professor: workspace.professorName,
      members: workspace.members.map((member) => ({ userId: member.id, name: member.name, role: member.role })),
      tasks: workspace.tasks.map((task) => ({
        taskId: task.id,
        title: task.title,
        dueAt: task.dueAt.toISOString(),
        status: task.status,
        assignees: task.assignees.map((assignee) => assignee.name),
      })),
      recentDiscussion: workspace.discussionPosts.map((post) => ({ author: post.authorName, role: post.authorRole, content: post.content, createdAt: post.createdAt.toISOString() })),
      url: `${this.baseUrl}/projects/${projectId}/tasks`,
    };
  }

  async addTask(actor: CurrentActor, input: { projectId: string; title: string; dueAt: string; assigneeIds?: string[] }) {
    const record = await this.find(actor, input.projectId);
    const dueAt = new Date(input.dueAt);
    if (Number.isNaN(dueAt.getTime())) throw new Error("마감일을 ISO 날짜(예: 2026-12-20T18:00:00+09:00)로 주세요.");
    const { id } = await this.port.createTask(actor, { teamId: record.teamId, title: input.title, dueAt, assigneeIds: input.assigneeIds ?? [] });
    return { projectId: input.projectId, taskId: id, title: input.title, dueAt: dueAt.toISOString() };
  }

  async setTaskDone(actor: CurrentActor, input: { projectId: string; taskId: string; done: boolean }) {
    await this.find(actor, input.projectId);
    const workspace = await this.port.workspace(actor, input.projectId);
    const task = workspace.tasks.find((candidate) => candidate.id === input.taskId);
    if (!task) throw new Error("이 프로젝트에 그 할 일이 없습니다. get_team 으로 taskId 를 확인하세요.");
    await this.port.setTaskDone(actor, input.taskId, input.done);
    return { projectId: input.projectId, taskId: input.taskId, title: task.title, before: task.status, after: input.done ? "DONE" : "TODO" };
  }

  async postDiscussion(actor: CurrentActor, input: { projectId: string; content: string }) {
    const record = await this.find(actor, input.projectId);
    const { id } = await this.port.postDiscussion(actor, { teamId: record.teamId, content: input.content });
    return { projectId: input.projectId, postId: id, url: `${this.baseUrl}/projects/${input.projectId}/discussion` };
  }

  async notifications(actor: CurrentActor) {
    const items = await this.port.notifications(actor);
    return items.map((item) => ({
      title: item.title,
      ...(item.body ? { body: item.body } : {}),
      ...(item.href ? { url: new URL(item.href, this.baseUrl).toString() } : {}),
      read: Boolean(item.readAt),
      createdAt: item.createdAt.toISOString(),
    }));
  }

  private async reportOf(actor: CurrentActor, teamId: string, reportId: string) {
    const report = (await this.port.reports(actor, teamId)).reports.find((candidate) => candidate.id === reportId);
    if (!report) throw new Error("이 프로젝트에 그 보고서가 없습니다. get_reports 로 reportId 를 확인하세요.");
    return report;
  }

  private async find(actor: CurrentActor, projectId: string) {
    const record = (await this.reader.listAccessibleProjects(actor)).find((candidate) => candidate.projectId === projectId);
    if (!record) throw new McpProjectNotFoundError();
    return record;
  }
}
