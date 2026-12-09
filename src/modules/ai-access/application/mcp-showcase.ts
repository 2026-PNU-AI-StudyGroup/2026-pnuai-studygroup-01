import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { McpProjectNotFoundError, type McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import type { McpProjectRecord } from "@/modules/ai-access/domain/mcp-project-view";

export type ShowcaseTextField = "intro" | "videoUrl" | "githubUrl" | "serviceUrl";

/** 웹 결과물 화면이 쓰는 저장 경로를 그대로 부른다. 권한, 수행 기간, 형식 검사는 그 안에서 한다. */
export interface McpShowcaseWriter {
  setIntro(actor: CurrentActor, teamId: string, intro: string): Promise<void>;
  setVideo(actor: CurrentActor, teamId: string, url: string): Promise<void>;
  /** 기존 소스 코드 링크를 지우고 새 GitHub 링크를 단다. 대표 이미지가 비면 README 그림으로 채운다. */
  replaceGithub(actor: CurrentActor, teamId: string, url: string, oldArtifactIds: string[]): Promise<{ thumbnailFilled: boolean }>;
  setServiceUrl(actor: CurrentActor, teamId: string, url: string): Promise<void>;
  /** README 첫 그림을 대표 이미지로. 실패하면 사람이 읽을 이유를 담아 던진다. */
  importThumbnail(actor: CurrentActor, teamId: string, repoUrl: string): Promise<void>;
  /** create_upload 로 올린 그림을 대표 이미지로. */
  setThumbnailFile(actor: CurrentActor, teamId: string, uploadId: string): Promise<void>;
}

export class McpShowcaseService {
  constructor(
    private readonly reader: McpProjectReader,
    private readonly writer: McpShowcaseWriter,
  ) {}

  /** 한 칸을 바꾸고 바꾸기 전과 뒤를 돌려준다. AI 가 사용자에게 무엇이 바뀌었는지 그대로 보여 줄 수 있게. */
  async update(actor: CurrentActor, projectId: string, field: ShowcaseTextField, value: string) {
    const record = await this.find(actor, projectId);
    const before = currentValue(record, field);
    let note: string | undefined;
    if (field === "intro") await this.writer.setIntro(actor, record.teamId, value);
    if (field === "videoUrl") await this.writer.setVideo(actor, record.teamId, value);
    if (field === "serviceUrl") await this.writer.setServiceUrl(actor, record.teamId, value);
    if (field === "githubUrl" && before !== value.trim()) {
      // 저장소를 여럿 단 팀도 있다. 화면 머리에 나오는 첫 링크만 바꾸고 나머지는 둔다.
      // shortcut: 새 링크는 목록 끝에 붙어 저장소가 여럿이면 첫 자리를 다른 저장소가 차지한다, 그런 팀이 나오면 순서도 옮긴다.
      const primary = record.artifacts.find((artifact) => artifact.type === "SOURCE_CODE");
      const { thumbnailFilled } = await this.writer.replaceGithub(actor, record.teamId, value.trim(), primary ? [primary.id] : []);
      if (thumbnailFilled) note = "대표 이미지가 비어 있어 README 첫 그림으로 채웠습니다.";
    }
    const after = currentValue(await this.find(actor, projectId), field);
    return { projectId, field, before, after, ...(note ? { note } : {}) };
  }

  async setThumbnailFromGithub(actor: CurrentActor, projectId: string) {
    const record = await this.find(actor, projectId);
    const repoUrl = currentValue(record, "githubUrl");
    if (!repoUrl) throw new Error("GitHub 링크가 없습니다. 먼저 update_showcase 로 githubUrl 을 넣으세요.");
    await this.writer.importThumbnail(actor, record.teamId, repoUrl);
    return { projectId, field: "thumbnail", hadThumbnail: Boolean(record.thumbnailPath), source: repoUrl };
  }

  async setThumbnailFile(actor: CurrentActor, projectId: string, uploadId: string) {
    const record = await this.find(actor, projectId);
    await this.writer.setThumbnailFile(actor, record.teamId, uploadId);
    return { projectId, field: "thumbnail", hadThumbnail: Boolean(record.thumbnailPath), uploadId };
  }

  private async find(actor: CurrentActor, projectId: string) {
    const record = (await this.reader.listAccessibleProjects(actor)).find((candidate) => candidate.projectId === projectId);
    if (!record) throw new McpProjectNotFoundError();
    return record;
  }
}

function currentValue(record: McpProjectRecord, field: ShowcaseTextField): string | null {
  const link = (type: string) => record.artifacts.find((artifact) => artifact.type === type)?.externalUrl ?? null;
  if (field === "intro") return record.showcaseIntro?.trim() || null;
  if (field === "videoUrl") return link("PRESENTATION_VIDEO");
  if (field === "githubUrl") return link("SOURCE_CODE");
  return record.serviceUrl;
}
