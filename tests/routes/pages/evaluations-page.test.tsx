import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TeamEvaluationsPage from "@/app/projects/[projectId]/evaluations/page";

const { loadActiveTeamWorkspace, db } = vi.hoisted(() => ({
  loadActiveTeamWorkspace: vi.fn(),
  db: {
    projectTeamRubricEvaluation: { findMany: vi.fn() },
    advisorFeedback: { findMany: vi.fn() },
    advisorEvaluation: { findMany: vi.fn() },
    topic: { findUnique: vi.fn(), count: vi.fn() },
  },
}));

vi.mock("@/app/projects/[projectId]/_lib/team-workspace-data", () => ({ loadActiveTeamWorkspace }));
vi.mock("@/modules/translation/infrastructure/localized-metadata", () => ({ getLocalizedMetadata: vi.fn() }));
vi.mock("@/app/projects/[projectId]/_components/evaluation-score-form", () => ({ EvaluationScoreForm: () => null }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: db }));

const actor = { id: "prof-1", name: "김도윤", email: "p@pusan.ac.kr", role: "PROFESSOR" as const };
const workspace = { id: "team-1", topicId: "topic-1", status: "IN_PROGRESS", access: { canSupervise: true } };
const dueAt = new Date("2026-12-10T00:00:00Z");

describe("TeamEvaluationsPage 외부 심사위원 점수", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    loadActiveTeamWorkspace.mockResolvedValue({ actor, workspace });
    db.projectTeamRubricEvaluation.findMany.mockResolvedValue([{
      id: "e1", legacyMemberVisible: null, scores: [],
      rubric: { id: "r1", finalizedAt: null, title: "심사", gradingDueAt: dueAt, audience: "STAFF_ONLY", archivedAt: null, legacy: false, criteria: [] },
    }]);
    db.advisorFeedback.findMany.mockResolvedValue([]);
    db.topic.findUnique.mockResolvedValue({ program: { endsAt: new Date("2026-12-31T00:00:00Z") } });
    db.topic.count.mockResolvedValue(1);
    // where 의 rubricId notIn 을 실제 조회처럼 적용한다
    db.advisorEvaluation.findMany.mockImplementation(async ({ where }: { where: { rubricId: { notIn: string[] } } }) =>
      where.rubricId.notIn.includes("r1") ? [] : [{ id: "a1", advisor: { name: "외부위원" }, scores: [{ points: 7 }], adjustedTotal: 9 }]);
  });
  afterEach(() => { vi.useRealTimers(); });

  it("채점 중에는 심사위원을 겸한 지도교수에게 다른 위원 점수를 숨긴다", async () => {
    vi.setSystemTime(new Date("2026-12-05T00:00:00Z"));
    render(await TeamEvaluationsPage({ params: Promise.resolve({ projectId: "topic-1" }) }));
    expect(screen.queryByText("외부 심사위원 점수")).toBeNull();
  });

  it("심사위원이 아닌 지도교수는 채점 중에도 심사위원 점수를 본다", async () => {
    vi.setSystemTime(new Date("2026-12-05T00:00:00Z"));
    db.topic.count.mockResolvedValue(0);
    render(await TeamEvaluationsPage({ params: Promise.resolve({ projectId: "topic-1" }) }));
    expect(screen.getByText("외부 심사위원 점수")).toBeTruthy();
  });

  it("마감이 지나면 지도교수에게 심사위원 점수를 보여 준다", async () => {
    vi.setSystemTime(new Date("2026-12-11T00:00:00Z"));
    render(await TeamEvaluationsPage({ params: Promise.resolve({ projectId: "topic-1" }) }));
    expect(screen.getByText("외부 심사위원 점수")).toBeTruthy();
    expect(screen.getByText("9")).toBeTruthy();
  });
});
