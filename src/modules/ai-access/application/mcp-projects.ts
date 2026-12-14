import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import {
  describeProject,
  summarizeProject,
  type McpProjectRecord,
} from "@/modules/ai-access/domain/mcp-project-view";

export interface McpProjectReader {
  /** 활성 학생, 교수, 관리자면 그 사람을, 아니면 null. */
  findActiveUser(userId: string): Promise<CurrentActor | null>;
  /** AI 연결이 켜진 프로그램의 프로젝트. 학생은 지금 팀원인 것만, 관리자는 전부. */
  listAccessibleProjects(actor: CurrentActor): Promise<McpProjectRecord[]>;
}

export class McpAccessDeniedError extends Error {
  constructor() {
    super("AIPMS MCP 는 활성 학생, 교수, 관리자 계정만 쓸 수 있습니다.");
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

  async resolveActor(userId: string): Promise<CurrentActor> {
    const actor = await this.reader.findActiveUser(userId);
    if (!actor) throw new McpAccessDeniedError();
    return actor;
  }

  async listMyProjects(actor: CurrentActor, now: Date) {
    const records = await this.reader.listAccessibleProjects(actor);
    return records.map((record) => summarizeProject(record, now, this.baseUrl));
  }

  async getProject(actor: CurrentActor, projectId: string, now: Date) {
    const records = await this.reader.listAccessibleProjects(actor);
    const record = records.find((candidate) => candidate.projectId === projectId);
    if (!record) throw new McpProjectNotFoundError();
    return describeProject(record, now, this.baseUrl);
  }
}
