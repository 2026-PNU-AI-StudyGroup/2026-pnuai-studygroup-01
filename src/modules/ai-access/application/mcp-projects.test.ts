import { describe, expect, it } from "vitest";

import { McpAccessDeniedError, McpProjectNotFoundError, McpProjectService, type McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import type { McpProjectRecord } from "@/modules/ai-access/domain/mcp-project-view";

const now = new Date("2026-12-09T00:00:00Z");

function record(overrides: Partial<McpProjectRecord> = {}): McpProjectRecord {
  return {
    projectId: "p1",
    teamId: "t1",
    title: "사다리타기",
    description: "설명",
    programId: "prog1",
    programName: "해커톤",
    executionStartsAt: new Date("2026-12-01T00:00:00Z"),
    executionEndsAt: new Date("2026-12-31T00:00:00Z"),
    serviceUrl: null,
    thumbnailPath: null,
    showcaseIntro: " ",
    artifacts: [{ id: "a1", type: "SOURCE_CODE", title: "repo", externalUrl: "https://github.com/a/b", fileId: null }],
    reports: [
      { id: "late", title: "결과", dueAt: new Date("2026-12-20T00:00:00Z"), required: true, submissionEnabled: true, submittedVersions: 0, feedbackCount: 1 },
      { id: "soon", title: "중간", dueAt: new Date("2026-12-10T00:00:00Z"), required: true, submissionEnabled: true, submittedVersions: 0, feedbackCount: 0 },
      { id: "done", title: "착수", dueAt: new Date("2026-12-12T00:00:00Z"), required: true, submissionEnabled: true, submittedVersions: 1, feedbackCount: 2 },
      { id: "past", title: "지난", dueAt: new Date("2026-12-01T00:00:00Z"), required: true, submissionEnabled: true, submittedVersions: 0, feedbackCount: 0 },
    ],
    advisorFeedbackCount: 1,
    ...overrides,
  };
}

function reader(overrides: Partial<McpProjectReader> = {}): McpProjectReader {
  return {
    findActiveUser: async (userId) => (userId === "student" ? { id: "student", role: "STUDENT" } : userId === "admin" ? { id: "admin", role: "ADMIN" } : null),
    listAccessibleProjects: async () => [record()],
    ...overrides,
  };
}

describe("McpProjectService", () => {
  const service = new McpProjectService(reader(), "https://aipms.test");

  it("활성 학생이나 관리자가 아니면 거절한다", async () => {
    await expect(service.resolveActor("professor")).rejects.toBeInstanceOf(McpAccessDeniedError);
    await expect(service.resolveActor("admin")).resolves.toEqual({ id: "admin", role: "ADMIN" });
  });

  it("빈 쇼케이스 칸, 안 낸 보고서 마감 순서, 피드백 수를 요약한다", async () => {
    const [summary] = await service.listMyProjects({ id: "student", role: "STUDENT" }, now);
    expect(summary.url).toBe("https://aipms.test/projects/p1");
    expect(summary.missingShowcaseFields).toEqual(["intro", "thumbnail", "videoUrl", "serviceUrl"]);
    expect(summary.upcomingReports.map((report) => report.reportId)).toEqual(["soon", "late"]);
    expect(summary.feedbackCount).toBe(4);
  });

  it("다룰 수 없는 프로젝트는 찾을 수 없다고 한다", async () => {
    await expect(service.getProject({ id: "student", role: "STUDENT" }, "other", now)).rejects.toBeInstanceOf(McpProjectNotFoundError);
  });

  it("프로젝트 자세히 보기는 보고서 제출 여부를 담는다", async () => {
    const project = await service.getProject({ id: "student", role: "STUDENT" }, "p1", now);
    expect(project.reports.find((report) => report.reportId === "done")?.submitted).toBe(true);
    expect(project.showcase.hasThumbnail).toBe(false);
  });
});
