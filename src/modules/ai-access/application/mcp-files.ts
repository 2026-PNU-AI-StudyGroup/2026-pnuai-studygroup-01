import { McpProjectNotFoundError, type McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import { MCP_FILE_LINK_TTL_MS, type McpFileLinkPayload } from "@/modules/ai-access/domain/mcp-file-link";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";

export type McpUploadPurpose = "REPORT" | "ARTIFACT";

export interface McpUploadStarter {
  /** 웹 업로드와 같은 검사(형식, 크기, 팀 권한)를 거쳐 업로드 자리를 만든다. */
  create(actor: CurrentActor, input: {
    teamId: string;
    purpose: McpUploadPurpose;
    originalName: string;
    contentType: string;
    size: number;
    sha256: string;
  }): Promise<{ uploadId: string }>;
}

export class McpFileService {
  constructor(
    private readonly reader: McpProjectReader,
    private readonly uploads: McpUploadStarter,
    private readonly sign: (payload: McpFileLinkPayload) => string,
  ) {}

  async createUpload(actor: CurrentActor, input: {
    projectId: string;
    purpose: McpUploadPurpose;
    fileName: string;
    contentType: string;
    size: number;
    sha256: string;
  }, now = Date.now()) {
    const record = (await this.reader.listAccessibleProjects(actor)).find((candidate) => candidate.projectId === input.projectId);
    if (!record) throw new McpProjectNotFoundError();
    const { uploadId } = await this.uploads.create(actor, {
      teamId: record.teamId,
      purpose: input.purpose,
      originalName: input.fileName,
      contentType: input.contentType,
      size: input.size,
      sha256: input.sha256.toLowerCase(),
    });
    const expiresAt = now + MCP_FILE_LINK_TTL_MS;
    const uploadUrl = this.sign({ kind: "upload", id: uploadId, userId: actor.id, expiresAt });
    return {
      uploadId,
      uploadUrl,
      expiresAt: new Date(expiresAt).toISOString(),
      command: `curl -sS -X PUT --data-binary @"${input.fileName}" "${uploadUrl}"`,
      next: "명령이 {\"status\":\"ready\"} 를 돌려주면 이 uploadId 를 다음 도구에 넘긴다.",
    };
  }

  downloadLink(actor: CurrentActor, input: { kind: "file" | "project" | "program"; id: string; teamIds?: string[] }, now = Date.now()) {
    const expiresAt = now + MCP_FILE_LINK_TTL_MS;
    const teams = input.kind === "program" && input.teamIds?.length ? input.teamIds.join(",") : undefined;
    return {
      url: this.sign({ kind: input.kind, id: input.id, userId: actor.id, expiresAt, ...(teams ? { teams } : {}) }),
      expiresAt: new Date(expiresAt).toISOString(),
      note: "15분 동안 열린다. 권한이 없으면 열 때 막힌다. 사용자에게 링크를 그대로 주거나 curl -o 로 받는다.",
    };
  }
}
