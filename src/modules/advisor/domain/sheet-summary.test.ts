import { describe, expect, it } from "vitest";

import { summarizeSheet } from "@/modules/advisor/domain/sheet-summary";
import type { SheetCell } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";

const criteria = [
  { id: "c1", label: "a", maxPoints: 50 },
  { id: "c2", label: "b", maxPoints: 50 },
];
const rubric = { id: "r", title: "t", gradingDueAt: new Date(), finalizedAt: null, programId: "p", programName: "P", programEndsAt: new Date(), criteria };
const teams = [{ teamId: "t1", topicId: "x", number: 1, name: "n", projectTitle: "T" }];
const judges = [{ id: "j1", name: "A" }, { id: "j2", name: "B" }, { id: "j3", name: "C" }];
const cell = (judgeId: string, criterionId: string, points: number, extra: Partial<SheetCell> = {}): SheetCell => ({
  judgeId, teamId: "t1", criterionId, points, pointsAtDeadline: null, changedAfterDeadline: false, ...extra,
});
const both = (judgeId: string, a: number, b: number) => [cell(judgeId, "c1", a), cell(judgeId, "c2", b)];
const run = (cells: SheetCell[]) => summarizeSheet({ rubric, teams, judges, cells })[0];

describe("summarizeSheet", () => {
  it("모든 칸을 채운 위원만 평균에 넣는다", () => {
    const row = run([...both("j1", 40, 40), ...both("j2", 30, 30), cell("j3", "c1", 50)]);
    expect(row.average).toBe(70);
    expect(row.totals.find((entry) => entry.judgeId === "j3")).toMatchObject({ total: null, filled: 1 });
  });

  it("만점 100 에서 차이 20 이면 차이 큼이다", () => {
    const row = run([...both("j1", 40, 40), ...both("j2", 30, 30)]);
    expect(row.gap).toBe(20);
    expect(row.gapLarge).toBe(true);
  });

  it("차이 19 는 차이 큼이 아니다", () => {
    const row = run([...both("j1", 40, 40), ...both("j2", 30, 31)]);
    expect(row.gap).toBe(19);
    expect(row.gapLarge).toBe(false);
  });

  it("회의 중 바뀐 칸이 있으면 원래 합계를 낸다", () => {
    const row = run([cell("j1", "c1", 60, { pointsAtDeadline: 40, changedAfterDeadline: true }), cell("j1", "c2", 30)]);
    expect(row.totals[0]).toMatchObject({ total: 90, originalTotal: 70 });
  });

  it("빈 칸을 회의 중 채우면 원래 합계에서 0 으로 센다", () => {
    const row = run([cell("j1", "c1", 20, { pointsAtDeadline: null, changedAfterDeadline: true }), cell("j1", "c2", 30)]);
    expect(row.totals[0]).toMatchObject({ total: 50, originalTotal: 30 });
  });
});
