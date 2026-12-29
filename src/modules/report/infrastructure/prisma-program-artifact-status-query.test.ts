import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { programArtifactStatus } from "@/modules/report/infrastructure/prisma-program-artifact-status-query";

describe("programArtifactStatus", () => {
  it("팀마다 결과물 칸을 세고 빈 칸이 많은 팀부터 놓는다", async () => {
    const teams = [{
      id: "team-1",
      name: "다 낸 팀",
      showcaseIntro: "소개합니다",
      project: { id: "topic-1", title: "가 프로젝트", thumbnailPath: "/files/a" },
      artifacts: [
        { type: "IMAGE", fileId: "f1", externalUrl: null },
        { type: "IMAGE", fileId: "f2", externalUrl: null },
        { type: "PRESENTATION_VIDEO", fileId: null, externalUrl: "https://youtu.be/x" },
        { type: "SOURCE_CODE", fileId: null, externalUrl: "https://github.com/x" },
      ],
    }, {
      id: "team-2",
      name: "빈 팀",
      showcaseIntro: "   ",
      project: { id: "topic-2", title: "나 프로젝트", thumbnailPath: null },
      artifacts: [{ type: "PRESENTATION_VIDEO", fileId: null, externalUrl: null }],
    }];
    const client = { projectTeam: { findMany: vi.fn(async () => teams) } } as unknown as PrismaClient;

    const rows = await programArtifactStatus(client, "program-1");

    expect(rows).toEqual([
      { teamId: "team-2", projectId: "topic-2", projectTitle: "나 프로젝트", teamName: "빈 팀", thumbnail: false, intro: false, photos: 0, video: false, documents: 0, missing: 5 },
      { teamId: "team-1", projectId: "topic-1", projectTitle: "가 프로젝트", teamName: "다 낸 팀", thumbnail: true, intro: true, photos: 2, video: true, documents: 1, missing: 0 },
    ]);
  });
});
