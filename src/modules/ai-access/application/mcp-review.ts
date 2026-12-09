import type { McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import type { McpTeamWorkPort } from "@/modules/ai-access/application/mcp-team-work";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import type { ApprovalDecision } from "@/modules/report/domain/report-policy";
import type {
  ProfessorTopicApplicationListItem,
  ProfessorTopicApplicationStatus,
  ProfessorTopicApplicationSummary,
} from "@/modules/topic-application/application/topic-application-ports";

/** 교수 화면의 받은 지원서, 보고서 승인과 같은 서비스를 부른다. */
export interface McpReviewPort {
  listApplications(actor: CurrentActor, status?: ProfessorTopicApplicationStatus): Promise<ProfessorTopicApplicationListItem[]>;
  getApplication(actor: CurrentActor, applicationId: string): Promise<ProfessorTopicApplicationSummary>;
  decideApplication(actor: CurrentActor, applicationId: string, accept: boolean, comment: string): Promise<void>;
  /** AI 연결이 켜진 프로그램의 주제만 남긴다. */
  aiEnabledTopicIds(topicIds: string[]): Promise<Set<string>>;
  decideReport(actor: CurrentActor, input: { reportVersionId: string; decision: ApprovalDecision; comment: string }): Promise<void>;
}

export class McpReviewService {
  constructor(
    private readonly reader: McpProjectReader,
    private readonly teamWork: McpTeamWorkPort,
    private readonly port: McpReviewPort,
    private readonly baseUrl: string,
  ) {}

  async listApplications(actor: CurrentActor, status: ProfessorTopicApplicationStatus | undefined) {
    const items = await this.port.listApplications(actor, status);
    const allowed = await this.port.aiEnabledTopicIds([...new Set(items.map((item) => item.topicId))]);
    return items.filter((item) => allowed.has(item.topicId)).map((item) => ({
      applicationId: item.id,
      topic: item.topicTitle,
      status: item.status,
      student: item.studentName,
      kind: item.applicationKind,
      teamMemberCount: item.teamMemberCount,
      appliedAt: item.createdAt.toISOString(),
    }));
  }

  async getApplication(actor: CurrentActor, applicationId: string) {
    const application = await this.visibleApplication(actor, applicationId);
    // 이메일은 AI 도구로 넘기지 않는다. 판단에 필요한 내용만 준다.
    return {
      applicationId: application.id,
      topic: application.topicTitle,
      status: application.status,
      student: application.studentName,
      kind: application.applicationKind,
      teamMembers: application.teamMembers.map((member) => ({ name: member.name, role: member.role })),
      message: application.message,
      skills: application.skills,
      desiredRole: application.desiredRole,
      availability: application.availability,
      answers: application.answers.map((answer) => ({ question: answer.label, answer: answer.value })),
      reviewComment: application.reviewComment,
      decidedBy: application.decidedByName,
      ifAccepted: application.decisionImpact,
      appliedAt: application.createdAt.toISOString(),
      url: `${this.baseUrl}/professor/applications/${application.id}`,
    };
  }

  async decideApplication(actor: CurrentActor, input: { applicationId: string; decision: "ACCEPT" | "REJECT"; comment: string }) {
    const application = await this.visibleApplication(actor, input.applicationId);
    await this.port.decideApplication(actor, input.applicationId, input.decision === "ACCEPT", input.comment);
    return { applicationId: input.applicationId, topic: application.topicTitle, student: application.studentName, before: application.status, after: input.decision === "ACCEPT" ? "ACCEPTED" : "REJECTED" };
  }

  /** 아직 승인하지 않은 최신 보고서 버전. 담당하는 팀 전체를 돈다. */
  async reviewQueue(actor: CurrentActor) {
    const records = (await this.reader.listAccessibleProjects(actor))
      .filter((record) => record.reports.some((report) => report.submittedVersions > 0));
    const queue = [];
    for (const record of records) {
      const workspace = await this.teamWork.reports(actor, record.teamId);
      for (const report of workspace.reports) {
        const latest = report.versions.reduce<(typeof report.versions)[number] | undefined>(
          (found, version) => (!found || version.version > found.version ? version : found),
          undefined,
        );
        if (!latest || latest.decision) continue;
        queue.push({
          projectId: record.projectId,
          project: record.title,
          reportId: report.id,
          report: report.title,
          reportVersionId: latest.id,
          version: latest.version,
          fileId: latest.fileId,
          fileName: latest.fileName,
          description: latest.description,
          submittedAt: latest.submittedAt.toISOString(),
          submitter: latest.submitterName,
        });
      }
    }
    return queue.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  }

  async decideReport(actor: CurrentActor, input: { projectId: string; reportVersionId: string; decision: ApprovalDecision; comment: string }) {
    if (input.decision === "REVISION_REQUESTED" && !input.comment.trim()) throw new Error("수정 요청에는 무엇을 고칠지 의견(comment)을 적어 주세요.");
    const record = (await this.reader.listAccessibleProjects(actor)).find((candidate) => candidate.projectId === input.projectId);
    const report = record && (await this.teamWork.reports(actor, record.teamId)).reports
      .find((candidate) => candidate.versions.some((version) => version.id === input.reportVersionId));
    if (!record || !report) throw new Error("담당하는 프로젝트에 그 보고서 버전이 없습니다. list_review_queue 로 reportVersionId 를 확인하세요.");
    await this.port.decideReport(actor, { reportVersionId: input.reportVersionId, decision: input.decision, comment: input.comment });
    return { projectId: input.projectId, report: report.title, reportVersionId: input.reportVersionId, decision: input.decision };
  }

  private async visibleApplication(actor: CurrentActor, applicationId: string) {
    const application = await this.port.getApplication(actor, applicationId);
    if (!(await this.port.aiEnabledTopicIds([application.topicId])).has(application.topicId)) {
      throw new Error("AI 연결이 켜진 프로그램의 지원서만 다룰 수 있습니다.");
    }
    return application;
  }
}
