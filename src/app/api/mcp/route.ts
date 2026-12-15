import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { AiConnectionService } from "@/modules/ai-access/application/ai-connections";
import { uploadService } from "@/app/api/uploads/_lib/upload-service";
import { McpFileService } from "@/modules/ai-access/application/mcp-files";
import { McpProjectService } from "@/modules/ai-access/application/mcp-projects";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { McpAdminService } from "@/modules/ai-access/application/mcp-admin";
import { McpReviewService } from "@/modules/ai-access/application/mcp-review";
import { ExistingAdmin } from "@/modules/ai-access/infrastructure/existing-admin";
import { McpTeamWorkService } from "@/modules/ai-access/application/mcp-team-work";
import { ExistingReview } from "@/modules/ai-access/infrastructure/existing-review";
import { ExistingTeamWork } from "@/modules/ai-access/infrastructure/existing-team-work";
import { McpShowcaseService } from "@/modules/ai-access/application/mcp-showcase";
import { ExistingShowcaseWriter } from "@/modules/ai-access/infrastructure/existing-showcase-writer";
import { PrismaAiConnectionStore } from "@/modules/ai-access/infrastructure/prisma-ai-connection-store";
import { signMcpFileLink } from "@/modules/ai-access/domain/mcp-file-link";
import { PrismaMcpProjectReader } from "@/modules/ai-access/infrastructure/prisma-mcp-project-reader";
import { auth, MCP_RESOURCE } from "@/modules/identity/infrastructure/auth";
import { createUserQuota } from "@/shared/infrastructure/rate-limit/user-quota";

/** 서명 링크에 들어가는 id. 줄바꿈 같은 구분 문자를 막는다. */
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const baseUrl = MCP_RESOURCE.replace(/\/api\/mcp$/, "");
const reader = new PrismaMcpProjectReader();
const service = new McpProjectService(reader, baseUrl);
const showcase = new McpShowcaseService(reader, new ExistingShowcaseWriter());
const teamWorkPort = new ExistingTeamWork(prisma);
const teamWork = new McpTeamWorkService(reader, teamWorkPort, baseUrl);
const admin = new McpAdminService(reader, new ExistingAdmin(prisma), baseUrl);
const review = new McpReviewService(reader, teamWorkPort, new ExistingReview(prisma), baseUrl);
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
        "관리자는 get_status_overview 로 늦은 보고서와 빈 쇼케이스를 먼저 봅니다. 공지는 draft_announcement 로 초안 링크만 만들고 게시는 사람이 합니다. " +
        "교수는 list_applications 와 list_review_queue 로 처리할 일을 봅니다. 지원서 선정과 보고서 승인은 결과를 사용자에게 보여 주고 확인받은 뒤에만 합니다. " +
        "보고서 내기, 쇼케이스 바꾸기, 팀 게시판 글처럼 남에게 보이는 일은 하기 전에 내용을 사용자에게 보여 주고 확인을 받으세요. 쇼케이스를 바꾸기 전에는 넣을 내용을 사용자에게 먼저 보여 주고 확인을 받으세요. 바꾼 뒤에는 돌려받은 before 와 after 를 알려 주세요.",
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
        revalidatePath("/professor", "layout");
        revalidatePath("/dashboard");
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
        id: z.string().regex(ID_PATTERN).describe("file 이면 fileId, project 면 projectId, program 이면 programId"),
        teamIds: z.array(z.string().regex(ID_PATTERN)).max(200).optional().describe("program 에서 고를 팀 id"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => run(async (actor) => files.downloadLink(actor, input)),
  );

  server.registerTool(
    "get_reports",
    {
      title: "보고서와 피드백 보기",
      description: "프로젝트의 보고서마다 마감, 낸 버전(파일 fileId, 설명), 교수 승인 결과와 의견, 피드백 댓글을 준다. 파일은 get_download_link(kind file)로 받는다.",
      inputSchema: z.object({ projectId: z.string().describe("list_my_projects 가 준 projectId") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ projectId }) => run((actor) => teamWork.getReports(actor, projectId)),
  );

  server.registerTool(
    "submit_report",
    {
      title: "보고서 내기",
      description:
        "create_upload(purpose REPORT)로 올린 파일을 보고서의 새 버전으로 낸다. 낸 버전은 지울 수 없고 교수에게 바로 보인다. " +
        "어떤 보고서에 어떤 파일을 내는지 사용자에게 먼저 확인받는다. 수행 기간과 마감 안에서 팀원만 낼 수 있다.",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        reportId: z.string().describe("get_reports 가 준 reportId"),
        uploadId: z.string().uuid().describe("create_upload 가 준 uploadId"),
        description: z.string().max(2000).default("").describe("이번 버전 설명(바뀐 점 등)"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => teamWork.submitReport(actor, input), true),
  );

  server.registerTool(
    "add_report_feedback",
    {
      title: "보고서에 댓글 달기",
      description: "보고서 피드백 칸에 댓글을 단다. 교수의 피드백에 답하거나 질문할 때 쓴다. 남에게 보이므로 내용을 먼저 확인받는다.",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        reportId: z.string().describe("get_reports 가 준 reportId"),
        body: z.string().min(1).max(5000),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => teamWork.addReportFeedback(actor, input), true),
  );

  server.registerTool(
    "get_team",
    {
      title: "팀과 할 일 보기",
      description: "팀원(이름, 역할), 할 일(마감, 상태, 담당), 최근 팀 게시판 글을 준다. 연락처는 주지 않는다.",
      inputSchema: z.object({ projectId: z.string().describe("list_my_projects 가 준 projectId") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ projectId }) => run((actor) => teamWork.getTeam(actor, projectId)),
  );

  server.registerTool(
    "add_task",
    {
      title: "할 일 추가",
      description: "팀 할 일을 추가한다. 담당자는 get_team 의 members userId 로 고른다.",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        title: z.string().min(1).max(200),
        dueAt: z.string().describe("마감, ISO 날짜(예: 2026-12-20T18:00:00+09:00)"),
        assigneeIds: z.array(z.string()).max(20).optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => teamWork.addTask(actor, input), true),
  );

  server.registerTool(
    "set_task_done",
    {
      title: "할 일 완료 표시",
      description: "할 일을 완료로 표시하거나(done true) 다시 열린 상태로 되돌린다(done false).",
      inputSchema: z.object({
        projectId: z.string().describe("list_my_projects 가 준 projectId"),
        taskId: z.string().describe("get_team 이 준 taskId"),
        done: z.boolean(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (input) => run((actor) => teamWork.setTaskDone(actor, input), true),
  );

  server.registerTool(
    "post_team_discussion",
    {
      title: "팀 게시판에 글 쓰기",
      description: "팀 게시판에 글을 올린다. 팀원과 교수에게 보이고 알림이 가므로 내용을 먼저 확인받는다.",
      inputSchema: z.object({ projectId: z.string().describe("list_my_projects 가 준 projectId"), content: z.string().min(1).max(5000) }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => teamWork.postDiscussion(actor, input), true),
  );

  server.registerTool(
    "list_notifications",
    {
      title: "알림 보기",
      description: "최근 알림(피드백, 승인 결과, 마감, 팀 소식)을 준다. 읽음 표시는 바꾸지 않는다.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => run((actor) => teamWork.notifications(actor)),
  );

  server.registerTool(
    "list_applications",
    {
      title: "받은 지원서 보기",
      description: "교수(또는 관리자)가 맡은 주제에 들어온 지원서 목록. status 를 비우면 전부, PENDING 이면 아직 처리하지 않은 것만. 최근 50건.",
      inputSchema: z.object({ status: z.enum(["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"]).optional() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ status }) => run((actor) => review.listApplications(actor, status)),
  );

  server.registerTool(
    "get_application",
    {
      title: "지원서 자세히 보기",
      description: "지원서 내용(지원 동기, 기술, 질문 답변, 팀원), 선정하면 정원이 어떻게 바뀌는지(ifAccepted). 이메일은 주지 않는다.",
      inputSchema: z.object({ applicationId: z.string().uuid().describe("list_applications 가 준 applicationId") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ applicationId }) => run((actor) => review.getApplication(actor, applicationId)),
  );

  server.registerTool(
    "decide_application",
    {
      title: "지원서 선정, 미선정",
      description:
        "지원서를 선정(ACCEPT)하거나 미선정(REJECT)한다. 되돌릴 수 없고 학생에게 알림이 간다. 미선정은 사유(comment)가 꼭 있어야 한다. " +
        "지원서마다 결과와 의견을 사용자에게 보여 주고 확인받은 뒤에 부른다. 여러 건을 한 번에 몰아서 처리하지 않는다.",
      inputSchema: z.object({
        applicationId: z.string().uuid(),
        decision: z.enum(["ACCEPT", "REJECT"]),
        comment: z.string().max(2000).default("").describe("검토 의견. 미선정이면 사유"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => review.decideApplication(actor, input), true),
  );

  server.registerTool(
    "list_review_queue",
    {
      title: "승인 기다리는 보고서",
      description: "담당하는 팀에서 마지막으로 낸 버전이 아직 승인되지 않은 보고서 목록. 파일은 get_download_link(kind file, fileId)로 받아 읽는다.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => run((actor) => review.reviewQueue(actor)),
  );

  server.registerTool(
    "decide_report",
    {
      title: "보고서 승인, 수정 요청",
      description:
        "보고서 버전을 승인(APPROVED)하거나 수정 요청(REVISION_REQUESTED)한다. 수정 요청은 의견(comment)이 꼭 있어야 한다. 학생에게 알림이 가고 되돌릴 수 없다. " +
        "결과와 의견을 사용자에게 보여 주고 확인받은 뒤에 부른다.",
      inputSchema: z.object({
        projectId: z.string(),
        reportVersionId: z.string().uuid().describe("list_review_queue 나 get_reports 가 준 reportVersionId"),
        decision: z.enum(["APPROVED", "REVISION_REQUESTED"]),
        comment: z.string().max(2000).default(""),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => review.decideReport(actor, input), true),
  );

  server.registerTool(
    "get_status_overview",
    {
      title: "프로그램 현황",
      description: "프로그램별 팀 수, 마감이 지났는데 안 낸 필수 보고서, 쇼케이스가 비어 있는 프로젝트. 관리자는 AI 연결이 켜진 프로그램 전체, 교수는 담당 팀만.",
      inputSchema: z.object({ programId: z.string().optional().describe("한 프로그램만 볼 때. 비우면 전부") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ programId }) => run((actor) => admin.statusOverview(actor, programId, new Date())),
  );

  server.registerTool(
    "list_project_approvals",
    {
      title: "프로젝트 등록 승인 요청 보기",
      description: "학생이 등록한 프로젝트의 승인 요청(관리자, 지정 교수). status 를 비우면 전부, PENDING 이면 대기만. 최근 50건. 연락처는 주지 않는다.",
      inputSchema: z.object({ status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ status }) => run((actor) => admin.listApprovals(actor, status)),
  );

  server.registerTool(
    "decide_project_approval",
    {
      title: "프로젝트 등록 승인, 반려",
      description: "프로젝트 등록 요청을 승인(APPROVE)하거나 반려(REJECT)한다. 반려는 사유 필수. 되돌릴 수 없고 학생에게 알림이 간다. 요청마다 결과를 보여 주고 확인받은 뒤 한 건씩 처리한다.",
      inputSchema: z.object({
        requestId: z.string().describe("list_project_approvals 가 준 requestId"),
        decision: z.enum(["APPROVE", "REJECT"]),
        comment: z.string().max(1000).default("").describe("검토 의견. 반려면 사유"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    (input) => run((actor) => admin.decideApproval(actor, input), true),
  );

  server.registerTool(
    "get_vote_results",
    {
      title: "투표 집계",
      description: "관리자만. 프로그램 투표의 순위와 득표 수, 참여자 수. 누가 누구에게 투표했는지는 주지 않는다.",
      inputSchema: z.object({ programId: z.string().describe("get_status_overview 가 준 programId") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ programId }) => run((actor) => admin.voteResults(actor, programId)),
  );

  server.registerTool(
    "draft_announcement",
    {
      title: "공지 초안 만들기",
      description:
        "공지 초안을 맡기고 작성 화면 링크를 준다. 게시는 하지 않는다. 사용자가 링크를 열어 확인하고 직접 게시한다(30분 안). " +
        "scope: ALL(전체, 관리자만), PROGRAM(id 에 programId), PROJECT(id 에 projectId, 그 팀 공지).",
      inputSchema: z.object({
        scope: z.enum(["ALL", "PROGRAM", "PROJECT"]),
        id: z.string().optional(),
        title: z.string().min(1).max(200),
        content: z.string().min(1).max(20000).describe("마크다운 본문"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => run(async (actor) => admin.draftAnnouncement(actor, input), true),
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
