import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import {
  describeProject,
  summarizeProject,
  type McpProjectRecord,
} from "@/modules/ai-access/domain/mcp-project-view";

export interface McpProjectReader {
  /** 활성 학생이면 그 사람을, 아니면 null. */
  findActiveStudent(userId: string): Promise<CurrentActor | null>;
  /** 이 학생이 지금 팀원인 프로젝트 가운데 AI 연결이 켜진 프로그램의 것. */
  listAccessibleProjects(userId: string): Promise<McpProjectRecord[]>;
}

export class McpAccessDeniedError extends Error {
  constructor() {
    super("AIPMS MCP 는 활성 학생 계정만 쓸 수 있습니다.");
  }
}

export class McpProjectNotFoundError extends Error {
  constructor() {
    super("프로젝트를 찾을 수 없습니다. list_my_projects 로 다룰 수 있는 프로젝트를 먼저 확인하세요. 프로그램 관리자가 AI 연결을 켜야 보입니다.");
  }
}

export class McpProjectService {
  constructor(
    private readonly reader: McpProjectReader,
    private readonly baseUrl: string,
  ) {}

  async resolveStudent(userId: string): Promise<CurrentActor> {
    const student = await this.reader.findActiveStudent(userId);
    if (!student) throw new McpAccessDeniedError();
    return student;
  }

  async listMyProjects(actor: CurrentActor, now: Date) {
    const records = await this.reader.listAccessibleProjects(actor.id);
    return records.map((record) => summarizeProject(record, now, this.baseUrl));
  }

  async getProject(actor: CurrentActor, projectId: string, now: Date) {
    const records = await this.reader.listAccessibleProjects(actor.id);
    const record = records.find((candidate) => candidate.projectId === projectId);
    if (!record) throw new McpProjectNotFoundError();
    return describeProject(record, now, this.baseUrl);
  }
}
