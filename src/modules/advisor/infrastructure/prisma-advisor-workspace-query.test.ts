import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { reviewProgress } from "@/modules/advisor/infrastructure/prisma-advisor-workspace-query";

function clientWith(scores: number, criteria: number) {
  return {
    projectTeamRubricEvaluation: { groupBy: vi.fn().mockResolvedValue([{ projectTeamId: "team-1", _count: { _all: 1 } }]) },
    advisorEvaluation: { findMany: vi.fn().mockResolvedValue([{ projectTeamId: "team-1", _count: { scores }, rubric: { _count: { criteria } } }]) },
    advisorFeedback: { groupBy: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaClient;
}

describe("reviewProgress", () => {
  it("칸 하나만 적은 평가는 채점한 것으로 세지 않는다", async () => {
    const progress = await reviewProgress(clientWith(1, 4), "judge-1", ["team-1"]);
    expect(progress.get("team-1")?.scored).toBe(0);
  });

  it("모든 칸을 채우면 센다", async () => {
    const progress = await reviewProgress(clientWith(4, 4), "judge-1", ["team-1"]);
    expect(progress.get("team-1")?.scored).toBe(1);
  });
});
