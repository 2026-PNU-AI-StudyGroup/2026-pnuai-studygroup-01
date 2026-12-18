import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { findAdvisorReview, reviewProgress } from "@/modules/advisor/infrastructure/prisma-advisor-workspace-query";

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

describe("findAdvisorReview", () => {
  it("이 위원이 최종 제출한 채점표에 제출 표시를 붙인다", async () => {
    const rubric = (id: string) => ({ rubric: { id, title: id, gradingDueAt: new Date(), finalizedAt: null, criteria: [] } });
    const client = {
      projectTeamRubricEvaluation: { findMany: vi.fn().mockResolvedValue([rubric("r1"), rubric("r2")]) },
      advisorEvaluation: { findMany: vi.fn().mockResolvedValue([]) },
      advisorFeedback: { findMany: vi.fn().mockResolvedValue([]) },
      judgeRubricSubmission: { findMany: vi.fn().mockResolvedValue([{ rubricId: "r2" }]) },
    } as unknown as PrismaClient;

    const review = await findAdvisorReview(client, "judge-1", "team-1");

    expect(review.rubrics.map(({ id, submitted }) => [id, submitted])).toEqual([["r1", false], ["r2", true]]);
    expect(client.judgeRubricSubmission.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { judgeId: "judge-1", rubricId: { in: ["r1", "r2"] } } }));
  });
});
