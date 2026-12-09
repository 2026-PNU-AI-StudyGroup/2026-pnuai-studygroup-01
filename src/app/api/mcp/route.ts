import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { AiConnectionService } from "@/modules/ai-access/application/ai-connections";
import { uploadService } from "@/app/api/uploads/_lib/upload-service";
import { McpFileService } from "@/modules/ai-access/application/mcp-files";
import { McpProjectService } from "@/modules/ai-access/application/mcp-projects";
import { McpShowcaseService } from "@/modules/ai-access/application/mcp-showcase";
import { ExistingShowcaseWriter } from "@/modules/ai-access/infrastructure/existing-showcase-writer";
import { PrismaAiConnectionStore } from "@/modules/ai-access/infrastructure/prisma-ai-connection-store";
import { signMcpFileLink } from "@/modules/ai-access/domain/mcp-file-link";
import { PrismaMcpProjectReader } from "@/modules/ai-access/infrastructure/prisma-mcp-project-reader";
import { auth, MCP_RESOURCE } from "@/modules/identity/infrastructure/auth";
import { createUserQuota } from "@/shared/infrastructure/rate-limit/user-quota";

const baseUrl = MCP_RESOURCE.replace(/\/api\/mcp$/, "");
const reader = new PrismaMcpProjectReader();
const service = new McpProjectService(reader, baseUrl);
const showcase = new McpShowcaseService(reader, new ExistingShowcaseWriter());
const files = new McpFileService(
  reader,
  { create: (actor, input) => uploadService().create(actor, { ...input, consumer: input.purpose }) },
  (payload) => signMcpFileLink(fileLinkSecret(), baseUrl, payload),
);
const connections = new AiConnectionService(new PrismaAiConnectionStore());
const takeMcpQuota = createUserQuota(60_000, 30);

// auth.$context 는 비동기라 서명 키는 모듈을 읽을 때 환경 변수에서 바로 꺼낸다. better-auth 도 같은 값을 쓴다.
function fileLinkSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET 이 없습니다.");
  return secret;
}

function json(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "요청을 처리하지 못했습니다.";
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

const handler = createMcpHandler((context) => {
  const userId = String(context?.authInfo?.extra?.userId ?? "");
  const clientId = context?.authInfo?.clientId ?? "";
  const canWrite = (context?.authInfo?.scopes ?? []).includes("projects:write");
  const server = new McpServer(
    { name: "aipms", version: "1.0.0" },
    {
      instructions:
        "부산대학교 AIPMS(프로젝트 관리 시스템) 연결입니다. 학생은 본인이 팀원인 프로젝트를, 교수는 담당하는 프로젝트를, 관리자는 AI 연결이 켜진 프로그램의 프로젝트 전체를 다룹니다. " +
        "먼저 list_my_projects 로 프로젝트와 빈 칸, 다가오는 마감을 확인하세요. " +
        "파일은 create_upload 로 받은 링크에 curl 로 올리고, 내려받기는 get_download_link 의 링크로 받습니다. " +
        "쇼케이스를 바꾸기 전에는 넣을 내용을 사용자에게 먼저 보여 주고 확인을 받으세요. 바꾼 뒤에는 돌려받은 before 와 after 를 알려 주세요.",
    },
  );

  async function run<T>(work: (actor: Awaited<ReturnType<typeof service.resolveActor>>) => Promise<T>, write = false) {
    try {
      if (write && !canWrite) throw new Error("쓰기 권한(projects:write)이 없는 연결입니다. AI 도구에서 AIPMS 연결을 다시 하세요.");
      if (!takeMcpQuota(userId)) throw new Error("요청이 너무 잦습니다. 1분 뒤에 다시 시도하세요.");
      if (!(await connections.isConnected(userId, clientId))) {
        throw new Error("연결이 끊겼습니다. AI 도구에서 AIPMS 연결을 다시 하세요.");
      }
      const actor = await service.resolveActor(userId);
      const result = await work(actor);
      if (write) {
        revalidatePath("/projects", "layout");
        revalidatePath("/topics", "layout");
      }
      return json(result);
    } catch (error) {
      return failure(error);
    }
  }

  server.registerTool(
    "list_my_projects",
    {
      title: "내 프로젝트 보기",
      description:
        "내가 다룰 수 있는 AIPMS 프로젝트 목록(학생은 내 팀, 관리자는 AI 연결이 켜진 프로그램 전체). 프로젝트마다 비어 있는 쇼케이스 칸(missingShowcaseFields), 아직 안 낸 보고서 마감(upcomingReports), 받은 피드백 수를 준다.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => run((actor) => service.listMyProjects(actor, new Date())),
  );

  server.registerTool(
    "get_project",
    {
      title: "프로젝트 자세히 보기",
      description: "한 프로젝트의 현재 쇼케이스 내용, 결과물, 보고서 목록과 제출 여부, 칸별 규칙.",
      inputSchema: z.object({ projectId: z.string().describe("list_my_projects 가 준 projectId") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ projectId }) => run((actor) => service.getProject(actor, projectId, new Date())),
  );

  server.registerTool(
    "update_showcase",
    {
      title: "쇼케이스 한 칸 채우기",
      description:
        "프로젝트 쇼케이스의 한 칸을 바꾼다. field: intro(소개 글, 마크다운), videoUrl(시연 영상 YouTube 주소), githubUrl(GitHub 저장소 주소, 대표 이미지가 비면 README 첫 그림으로 채움), serviceUrl(서비스 링크, 빈 문자열이면 지움). " +
        "기존 내용을 덮어쓰므로 부르기 전에 넣을 내용을 사용자에게 보여 주고 확인을 받는다. 돌려주는 before, after 로 무엇이 바뀌었는지 알린다. 수행 기간 안에서만 바꿀 수 있다.",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        field: z.enum(["intro", "videoUrl", "githubUrl", "serviceUrl"]),
        value: z.string().max(50_000).describe("새 값"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ projectId, field, value }) => run((actor) => showcase.update(actor, projectId, field, value), true),
  );

  server.registerTool(
    "set_thumbnail_from_github",
    {
      title: "README 그림을 대표 이미지로",
      description: "프로젝트에 단 GitHub 저장소 README 의 첫 그림을 대표 이미지로 바꾼다. 이미 있는 대표 이미지를 덮어쓰므로 사용자에게 먼저 묻는다.",
      inputSchema: z.object({ projectId: z.string().describe("list_my_projects 가 준 projectId") }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    ({ projectId }) => run((actor) => showcase.setThumbnailFromGithub(actor, projectId), true),
  );

  server.registerTool(
    "create_upload",
    {
      title: "파일 올릴 링크 받기",
      description:
        "프로젝트에 파일을 올릴 15분짜리 링크를 받는다. 먼저 파일의 크기(byte)와 sha256 을 구한다(예: sha256sum, Get-FileHash). " +
        "돌려받은 command 로 파일을 PUT 하면 {\"status\":\"ready\"} 가 온다. 그 uploadId 를 set_thumbnail 같은 다음 도구에 넘긴다. " +
        "purpose: ARTIFACT(대표 이미지, 결과물 사진과 파일), REPORT(보고서 파일). 명령을 실행할 수 없는 AI 앱에서는 쓸 수 없다.",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        purpose: z.enum(["ARTIFACT", "REPORT"]),
        fileName: z.string().min(1).max(255).describe("파일 이름(확장자 포함)"),
        contentType: z.string().min(1).max(200).describe("MIME 형식, 예: image/png, application/pdf"),
        size: z.number().int().positive().describe("파일 크기(byte)"),
        sha256: z.string().regex(/^[0-9a-fA-F]{64}$/).describe("파일 sha256(16진수 64자)"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => files.createUpload(actor, input), true),
  );

  server.registerTool(
    "set_thumbnail",
    {
      title: "올린 그림을 대표 이미지로",
      description: "create_upload(purpose ARTIFACT)로 올린 그림을 대표 이미지로 바꾼다. JPG, PNG, WebP, 20MB까지. 이미 있는 대표 이미지를 덮어쓰므로 사용자에게 먼저 묻는다.",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        uploadId: z.string().uuid().describe("create_upload 가 준 uploadId"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ projectId, uploadId }) => run((actor) => showcase.setThumbnailFile(actor, projectId, uploadId), true),
  );

  server.registerTool(
    "get_download_link",
    {
      title: "내려받기 링크 받기",
      description:
        "15분짜리 내려받기 링크를 만든다. kind: file(get_project 의 fileId 하나), project(한 프로젝트의 보고서와 결과물 전체 zip), program(관리자만, 프로그램 전체 zip, teamIds 로 팀을 고를 수 있음). " +
        "권한은 링크를 열 때 웹과 같은 규칙으로 다시 확인한다.",
      inputSchema: z.object({
        kind: z.enum(["file", "project", "program"]),
        id: z.string().describe("file 이면 fileId, project 면 projectId, program 이면 programId"),
        teamIds: z.array(z.string()).max(200).optional().describe("program 에서 고를 팀 id"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => run(async (actor) => files.downloadLink(actor, input)),
  );

  return server;
});

export const POST = requireMcpAuth(
  auth,
  (request, claims) =>
    handler.fetch(request, {
      authInfo: {
        token: "",
        clientId: String(claims.azp ?? claims.client_id ?? ""),
        scopes: String(claims.scope ?? "").split(" ").filter(Boolean),
        extra: { userId: claims.sub },
      },
    }),
  { resource: MCP_RESOURCE },
);
