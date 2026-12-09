import { describe, expect, it } from "vitest";

import { McpAdminService, type McpAdminPort } from "@/modules/ai-access/application/mcp-admin";
import type { McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import type { McpProjectRecord } from "@/modules/ai-access/domain/mcp-project-view";
import type { ProgramVotingResults } from "@/modules/project-voting/application/manage-project-voting";
import type { TopicApprovalRequestSummary } from "@/modules/topic-approval/application/manage-topic-approvals";

const admin = { id: "admin", role: "ADMIN" as const };
const now = new Date("2026-12-10T00:00:00Z");
const record = (projectId: string, reports: McpProjectRecord["reports"], extra: Partial<McpProjectRecord> = {}) => ({
  projectId, teamId: `t-${projectId}`, title: projectId, description: "", programId: "on", programName: "해커톤",
  executionStartsAt: now, executionEndsAt: now, serviceUrl: "https://a.test", thumbnailPath: "x.png", showcaseIntro: "소개",
  artifacts: [
    { id: "g", type: "SOURCE_CODE", title: "", externalUrl: "https://github.com/a/b", fileId: null },
    { id: "v", type: "PRESENTATION_VIDEO", title: "", externalUrl: "https://youtu.be/x", fileId: null },
  ],
  reports, advisorFeedbackCount: 0, ...extra,
}) as McpProjectRecord;
const approval = (id: string, programId: string) => ({
  id, programId, topicTitle: id, description: "", programName: "", requesterName: "가", requestedProfessorName: null, status: "PENDING", reviewComment: "", createdAt: now,
  projectTeam: { name: "팀", members: [{ id: "m", name: "가", role: "LEADER", contact: { email: "a@pusan.ac.kr" } }] },
}) as unknown as TopicApprovalRequestSummary;
const report = (submittedVersions: number) => ({ id: "r", title: "중간", dueAt: new Date("2026-12-01T00:00:00Z"), required: true, submissionEnabled: true, submittedVersions, feedbackCount: 0 });

function setup() {
  const calls: unknown[][] = [];
  const reader: McpProjectReader = {
    findActiveUser: async () => admin,
    listAccessibleProjects: async () => [record("late", [report(0)]), record("fine", [report(1)], { showcaseIntro: null })],
  };
  const port: McpAdminPort = {
    aiEnabledProgramIds: async (ids) => new Set(ids.filter((id) => id === "on")),
    listApprovals: async () => [approval("a1", "on"), approval("a2", "off")],
    decideApproval: async (_actor, input) => { calls.push(["decide", input]); },
    voteResults: async () => ({
      programName: "해커톤", phase: "CLOSED", totalVotes: 3, participantCount: 2,
      results: [{ rank: 1, title: "A", teamName: "팀", divisionName: null, voteCount: 3, voters: [{ email: "v@pusan.ac.kr" }] }],
    }) as unknown as ProgramVotingResults,
    saveDraft: (_actor, draft) => { calls.push(["draft", draft]); return "d1"; },
  };
  return { service: new McpAdminService(reader, port, "https://aipms.test"), calls };
}

describe("McpAdminService", () => {
  it("마감 지난 미제출 필수 보고서와 빈 쇼케이스 칸을 프로그램별로 모은다", async () => {
    const [program] = await setup().service.statusOverview(admin, undefined, now);
    expect(program).toMatchObject({ programId: "on", teams: 2 });
    expect(program.overdueReports).toEqual([{ projectId: "late", project: "late", report: "중간", dueAt: "2026-12-01T00:00:00.000Z" }]);
    expect(program.showcaseGaps).toEqual([{ projectId: "fine", project: "fine", missing: ["intro"] }]);
  });

  it("승인 요청은 AI 연결 켠 프로그램만, 연락처 없이 주고 그 밖의 요청은 처리하지 않는다", async () => {
    const { service, calls } = setup();
    const list = await service.listApprovals(admin, "PENDING");
    expect(list.map((item) => item.requestId)).toEqual(["a1"]);
    expect(JSON.stringify(list)).not.toContain("pusan.ac.kr");
    await expect(service.decideApproval(admin, { requestId: "a2", decision: "APPROVE", comment: "" })).rejects.toThrow("list_project_approvals");
    await service.decideApproval(admin, { requestId: "a1", decision: "REJECT", comment: "범위" });
    expect(calls).toEqual([["decide", { requestId: "a1", decision: "REJECT", reviewComment: "범위" }]]);
  });

  it("투표 집계에 투표자를 넣지 않고, 공지는 대상을 바꿔 초안 링크만 준다", async () => {
    const { service, calls } = setup();
    expect(JSON.stringify(await service.voteResults(admin, "on"))).not.toContain("pusan.ac.kr");
    await expect(service.voteResults(admin, "off")).rejects.toThrow("AI 연결");
    expect((await service.draftAnnouncement(admin, { scope: "PROJECT", id: "late", title: "t", content: "c" })).url).toBe("https://aipms.test/announcements/new?draft=d1");
    expect(calls).toEqual([["draft", { title: "t", content: "c", target: "team:t-late" }]]);
  });
});
