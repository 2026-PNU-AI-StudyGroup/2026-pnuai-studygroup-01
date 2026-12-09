import { describe, expect, it } from "vitest";

import { McpProjectNotFoundError, type McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import { McpShowcaseService, type McpShowcaseWriter } from "@/modules/ai-access/application/mcp-showcase";
import type { McpProjectRecord } from "@/modules/ai-access/domain/mcp-project-view";

const student = { id: "student", role: "STUDENT" as const };

function setup(artifacts: McpProjectRecord["artifacts"] = []) {
  const record: McpProjectRecord = {
    projectId: "p1",
    teamId: "t1",
    title: "사다리타기",
    description: "",
    programId: "prog1",
    programName: "해커톤",
    executionStartsAt: new Date("2026-12-01T00:00:00Z"),
    executionEndsAt: new Date("2026-12-31T00:00:00Z"),
    serviceUrl: null,
    thumbnailPath: null,
    showcaseIntro: null,
    artifacts,
    reports: [],
    advisorFeedbackCount: 0,
  };
  const calls: unknown[][] = [];
  const reader: McpProjectReader = {
    findActiveUser: async () => student,
    listAccessibleProjects: async () => [structuredClone(record)],
  };
  const writer: McpShowcaseWriter = {
    setIntro: async (_actor, _teamId, intro) => { calls.push(["intro", intro]); record.showcaseIntro = intro; },
    setVideo: async (_actor, _teamId, url) => { calls.push(["video", url]); },
    setServiceUrl: async (_actor, _teamId, url) => { calls.push(["service", url]); record.serviceUrl = url || null; },
    replaceGithub: async (_actor, teamId, url, oldIds) => {
      calls.push(["github", teamId, url, oldIds]);
      record.artifacts = [...record.artifacts.filter((artifact) => !oldIds.includes(artifact.id)), { id: "new", type: "SOURCE_CODE", title: "GitHub 저장소", externalUrl: url, fileId: null }];
      return { thumbnailFilled: true };
    },
    importThumbnail: async (_actor, teamId, repoUrl) => { calls.push(["thumbnail", teamId, repoUrl]); },
    setThumbnailFile: async (_actor, teamId, uploadId) => { calls.push(["thumbnailFile", teamId, uploadId]); },
  };
  return { service: new McpShowcaseService(reader, writer), calls };
}

describe("McpShowcaseService", () => {
  it("바꾼 칸의 이전 값과 새 값을 돌려준다", async () => {
    const { service } = setup();
    await expect(service.update(student, "p1", "intro", "## 소개")).resolves.toEqual({ projectId: "p1", field: "intro", before: null, after: "## 소개" });
  });

  it("GitHub 링크는 첫 소스 코드 링크만 바꾸고 다른 저장소는 둔다", async () => {
    const { service, calls } = setup([
      { id: "front", type: "SOURCE_CODE", title: "front", externalUrl: "https://github.com/a/front", fileId: null },
      { id: "back", type: "SOURCE_CODE", title: "back", externalUrl: "https://github.com/a/back", fileId: null },
    ]);
    const result = await service.update(student, "p1", "githubUrl", " https://github.com/a/new ");
    expect(calls).toEqual([["github", "t1", "https://github.com/a/new", ["front"]]]);
    expect(result.before).toBe("https://github.com/a/front");
    expect(result.note).toContain("README");
  });

  it("같은 GitHub 링크면 아무것도 하지 않는다", async () => {
    const { service, calls } = setup([{ id: "a", type: "SOURCE_CODE", title: "repo", externalUrl: "https://github.com/a/b", fileId: null }]);
    await service.update(student, "p1", "githubUrl", "https://github.com/a/b");
    expect(calls).toEqual([]);
  });

  it("다룰 수 없는 프로젝트는 쓰기 전에 막는다", async () => {
    const { service, calls } = setup();
    await expect(service.update(student, "other", "intro", "x")).rejects.toBeInstanceOf(McpProjectNotFoundError);
    expect(calls).toEqual([]);
  });

  it("GitHub 링크가 없으면 대표 이미지를 가져오지 않는다", async () => {
    const { service, calls } = setup();
    await expect(service.setThumbnailFromGithub(student, "p1")).rejects.toThrow("GitHub 링크가 없습니다");
    expect(calls).toEqual([]);
  });
});
