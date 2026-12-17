import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/advisor/_actions/rubric-finalize-actions", () => ({ finalizeRubricAction: vi.fn(), reopenRubricAction: vi.fn() }));

import { SheetSummaryTable } from "@/app/advisor/sheet/[rubricId]/_components/sheet-summary-table";
import type { ScoringSheet } from "@/modules/advisor/domain/sheet-summary";

const cell = (judgeId: string, teamId: string, criterionId: string, points: number) => ({ judgeId, teamId, criterionId, points, pointsAtDeadline: null, changedAfterDeadline: false });

function makeSheet(overrides: Partial<ScoringSheet> = {}): ScoringSheet {
  return {
    rubric: { id: "r1", title: "채점표", gradingDueAt: new Date("2026-01-01"), finalizedAt: null, programId: "p1", programName: "사업", programEndsAt: new Date("2999-01-01"), criteria: [{ id: "c1", label: "완성도", maxPoints: 10 }, { id: "c2", label: "발표", maxPoints: 10 }] },
    phase: "MEETING",
    viewer: { id: "admin", isJudge: false, isAdmin: true, canSeeOthers: true, canFinalize: true },
    teams: [
      { teamId: "ta", topicId: "xa", number: 1, name: "가팀", projectTitle: "" },
      { teamId: "tb", topicId: "xb", number: 2, name: "나팀", projectTitle: "" },
    ],
    judges: [{ id: "j1", name: "김위원" }, { id: "j2", name: "이위원" }],
    cells: [
      cell("j1", "ta", "c1", 5), cell("j1", "ta", "c2", 5), cell("j2", "ta", "c1", 5), cell("j2", "ta", "c2", 5),
      cell("j1", "tb", "c1", 9), cell("j1", "tb", "c2", 9), cell("j2", "tb", "c1", 4), cell("j2", "tb", "c2", 1),
    ],
    notes: [],
    ...overrides,
  };
}

describe("SheetSummaryTable", () => {
  it("평균 높은 팀부터 보인다", () => {
    render(<SheetSummaryTable sheet={makeSheet()} now={new Date("2026-06-01")} />);
    // 가팀 10, 나팀 (18+5)/2=11.5
    const heads = screen.getAllByRole("rowheader").map((node) => node.textContent);
    expect(heads).toEqual(["2 나팀", "1 가팀"]);
  });

  it("다 채우지 않은 위원은 진행 칸 수로 보인다", () => {
    render(<SheetSummaryTable sheet={makeSheet({ cells: [cell("j1", "ta", "c1", 5)] })} now={new Date("2026-06-01")} />);
    expect(screen.getAllByText("1/2").length).toBeGreaterThan(0);
  });

  it("차이가 크면 표시한다", () => {
    render(<SheetSummaryTable sheet={makeSheet()} now={new Date("2026-06-01")} />);
    expect(screen.getByText("차이 큼 13")).toBeTruthy();
  });

  it("위원에게는 확정 버튼이 없다", () => {
    render(<SheetSummaryTable sheet={makeSheet({ viewer: { id: "j1", isJudge: true, isAdmin: false, canSeeOthers: true, canFinalize: false } })} now={new Date("2026-06-01")} />);
    expect(screen.queryByText("점수 확정")).toBeNull();
    expect(screen.queryByText("확정 취소")).toBeNull();
    expect(screen.queryByRole("link", { name: "집계표" })).toBeNull();
  });

  it("관리자는 회의 중에 점수 확정 버튼을 본다", () => {
    render(<SheetSummaryTable sheet={makeSheet()} now={new Date("2026-06-01")} />);
    expect(screen.getByText("점수 확정")).toBeTruthy();
  });
});
