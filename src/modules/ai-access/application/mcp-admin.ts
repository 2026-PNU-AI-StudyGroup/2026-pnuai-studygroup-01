import type { McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import { McpProjectNotFoundError } from "@/modules/ai-access/application/mcp-projects";
import { missingShowcaseFields } from "@/modules/ai-access/domain/mcp-project-view";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import type { ProgramVotingResults } from "@/modules/project-voting/application/manage-project-voting";
import type { TopicApprovalRequestSummary } from "@/modules/topic-approval/application/manage-topic-approvals";

export type AnnouncementDraft = { title: string; content: string; target: string };

/** 관리 화면이 쓰는 서비스를 부른다. 권한 검사는 그 안에서 한다. */
export interface McpAdminPort {
  aiEnabledProgramIds(programIds: string[]): Promise<Set<string>>;
  listApprovals(actor: CurrentActor, status?: "PENDING" | "APPROVED" | "REJECTED"): Promise<TopicApprovalRequestSummary[]>;
  decideApproval(actor: CurrentActor, input: { requestId: string; decision: "APPROVE" | "REJECT"; reviewComment: string }): Promise<void>;
  voteResults(actor: CurrentActor, programId: string): Promise<ProgramVotingResults | null>;
  /** 초안을 잠시 맡기고 작성 화면에서 꺼낼 id 를 돌려준다. */
  saveDraft(actor: CurrentActor, draft: AnnouncementDraft): string;
}

export class McpAdminService {
  constructor(
    private readonly reader: McpProjectReader,
    private readonly port: McpAdminPort,
    private readonly baseUrl: string,
  ) {}

  /** 프로그램별로 늦은 보고서와 빈 쇼케이스 칸이 있는 팀을 모은다. 관리자는 전체, 교수는 담당 팀. */
  async statusOverview(actor: CurrentActor, programId: string | undefined, now: Date) {
    const records = (await this.reader.listAccessibleProjects(actor)).filter((record) => !programId || record.programId === programId);
    const programs = new Map<string, { programId: string; program: string; teams: number; overdueReports: unknown[]; showcaseGaps: unknown[] }>();
    for (const record of records) {
      const entry = programs.get(record.programId) ?? { programId: record.programId, program: record.programName, teams: 0, overdueReports: [], showcaseGaps: [] };
      entry.teams += 1;
      for (const report of record.reports) {
        if (report.required && report.submissionEnabled && report.submittedVersions === 0 && report.dueAt < now) {
          entry.overdueReports.push({ projectId: record.projectId, project: record.title, report: report.title, dueAt: report.dueAt.toISOString() });
        }
      }
      const missing = missingShowcaseFields(record);
      if (missing.length) entry.showcaseGaps.push({ projectId: record.projectId, project: record.title, missing });
      programs.set(record.programId, entry);
    }
    return [...programs.values()];
  }

  async listApprovals(actor: CurrentActor, status: "PENDING" | "APPROVED" | "REJECTED" | undefined) {
    const items = await this.port.listApprovals(actor, status);
    const allowed = await this.port.aiEnabledProgramIds([...new Set(items.map((item) => item.programId))]);
    // 팀원 연락처는 넘기지 않는다.
    return items.filter((item) => allowed.has(item.programId)).map((item) => ({
      requestId: item.id,
      project: item.topicTitle,
      description: item.description,
      program: item.programName,
      requester: item.requesterName,
      requestedProfessor: item.requestedProfessorName,
      status: item.status,
      team: item.projectTeam ? { name: item.projectTeam.name, members: item.projectTeam.members.map((member) => ({ name: member.name, role: member.role })) } : null,
      reviewComment: item.reviewComment,
      requestedAt: item.createdAt.toISOString(),
    }));
  }

  async decideApproval(actor: CurrentActor, input: { requestId: string; decision: "APPROVE" | "REJECT"; comment: string }) {
    const item = (await this.port.listApprovals(actor, "PENDING")).find((candidate) => candidate.id === input.requestId);
    if (!item || !(await this.port.aiEnabledProgramIds([item.programId])).has(item.programId)) {
      throw new Error("처리할 수 있는 승인 대기 요청이 아닙니다. list_project_approvals 로 requestId 를 확인하세요.");
    }
    await this.port.decideApproval(actor, { requestId: input.requestId, decision: input.decision, reviewComment: input.comment });
    return { requestId: input.requestId, project: item.topicTitle, before: "PENDING", after: input.decision === "APPROVE" ? "APPROVED" : "REJECTED" };
  }

  async voteResults(actor: CurrentActor, programId: string) {
    if (!(await this.port.aiEnabledProgramIds([programId])).has(programId)) throw new Error("AI 연결이 켜진 프로그램만 볼 수 있습니다.");
    const results = await this.port.voteResults(actor, programId);
    if (!results) throw new Error("투표가 없는 프로그램입니다.");
    // 누가 누구에게 투표했는지는 넘기지 않는다. 순위와 표 수만 준다.
    return {
      program: results.programName,
      phase: results.phase,
      totalVotes: results.totalVotes,
      participantCount: results.participantCount,
      results: results.results.map((result) => ({ rank: result.rank, project: result.title, team: result.teamName, division: result.divisionName, votes: result.voteCount })),
    };
  }

  async draftAnnouncement(actor: CurrentActor, input: { scope: "ALL" | "PROGRAM" | "PROJECT"; id?: string; title: string; content: string }) {
    let target = "";
    if (input.scope === "PROGRAM") {
      if (!input.id || !(await this.port.aiEnabledProgramIds([input.id])).has(input.id)) throw new Error("AI 연결이 켜진 프로그램의 programId 를 주세요.");
      target = `program:${input.id}`;
    } else if (input.scope === "PROJECT") {
      const record = (await this.reader.listAccessibleProjects(actor)).find((candidate) => candidate.projectId === input.id);
      if (!record) throw new McpProjectNotFoundError();
      target = `team:${record.teamId}`;
    }
    const id = this.port.saveDraft(actor, { title: input.title, content: input.content, target });
    return {
      url: `${this.baseUrl}/announcements/new?draft=${id}`,
      note: "아직 게시되지 않았다. 사용자가 링크를 열어 내용과 대상을 확인하고 직접 게시한다. 30분 안에 열어야 한다.",
    };
  }
}
