import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { AiConnectionService } from "@/modules/ai-access/application/ai-connections";
import { McpProjectService } from "@/modules/ai-access/application/mcp-projects";
import { PrismaAiConnectionStore } from "@/modules/ai-access/infrastructure/prisma-ai-connection-store";
import { PrismaMcpProjectReader } from "@/modules/ai-access/infrastructure/prisma-mcp-project-reader";
import { auth, MCP_RESOURCE } from "@/modules/identity/infrastructure/auth";
import { createUserQuota } from "@/shared/infrastructure/rate-limit/user-quota";

const baseUrl = MCP_RESOURCE.replace(/\/api\/mcp$/, "");
const service = new McpProjectService(new PrismaMcpProjectReader(), baseUrl);
const connections = new AiConnectionService(new PrismaAiConnectionStore());
const takeMcpQuota = createUserQuota(60_000, 30);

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
  const server = new McpServer(
    { name: "aipms", version: "1.0.0" },
    {
      instructions:
        "부산대학교 AIPMS(프로젝트 관리 시스템) 연결입니다. 학생은 본인이 팀원인 프로젝트를, 관리자는 AI 연결이 켜진 프로그램의 프로젝트 전체를 읽습니다. " +
        "먼저 list_my_projects 로 프로젝트와 빈 칸, 다가오는 마감을 확인하세요.",
    },
  );

  async function run<T>(work: (actor: Awaited<ReturnType<typeof service.resolveActor>>) => Promise<T>) {
    try {
      if (!takeMcpQuota(userId)) throw new Error("요청이 너무 잦습니다. 1분 뒤에 다시 시도하세요.");
      if (!(await connections.isConnected(userId, clientId))) {
        throw new Error("연결이 끊겼습니다. AI 도구에서 AIPMS 연결을 다시 하세요.");
      }
      const actor = await service.resolveActor(userId);
      return json(await work(actor));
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
