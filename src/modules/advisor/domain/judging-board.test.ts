import { describe, expect, it } from "vitest";

import { rankDescending, summarizeJudging } from "@/modules/advisor/domain/judging-board";

const criteria = [{ id: "c1", maxPoints: 20 }, { id: "c2", maxPoints: 15 }];
const at = (minute: number) => new Date(Date.UTC(2026, 11, 18, 3, minute));
const score = (criterionId: string, points: number, minute = 0) => ({ criterionId, points, updatedAt: at(minute) });

describe("summarizeJudging", () => {
  it("저장 안 한 위원은 0점, 평균은 위원 전원으로 나누고 savedAt 은 null", () => {
    const board = summarizeJudging({
      criteria,
      teams: [{ teamId: "t1" }],
      judges: [{ id: "a" }, { id: "b" }, { id: "c" }],
      evaluations: [
        { judgeId: "a", teamId: "t1", adjustedTotal: null, scores: [score("c1", 10, 5), score("c2", 5, 9)] },
        { judgeId: "b", teamId: "t1", adjustedTotal: null, scores: [score("c1", 9, 2)] },
      ],
      submissions: [{ judgeId: "a", submittedAt: at(30) }],
    });

    expect(board.rows[0].cells).toEqual([
      { judgeId: "a", total: 15, original: 15, adjusted: false },
      { judgeId: "b", total: 9, original: 9, adjusted: false },
      { judgeId: "c", total: 0, original: 0, adjusted: false },
    ]);
    expect(board.rows[0].average).toBe(8);
    expect(board.judges).toEqual([
      { judgeId: "a", savedAt: at(9), submittedAt: at(30), filled: 2, totalCells: 2 },
      { judgeId: "b", savedAt: at(2), submittedAt: null, filled: 1, totalCells: 2 },
      { judgeId: "c", savedAt: null, submittedAt: null, filled: 0, totalCells: 2 },
    ]);
  });

  it("조정값이 있으면 합계는 조정값, 원래 합은 따로 남는다", () => {
    const board = summarizeJudging({
      criteria,
      teams: [{ teamId: "t1" }],
      judges: [{ id: "a" }],
      evaluations: [{ judgeId: "a", teamId: "t1", adjustedTotal: 27, scores: [score("c1", 20), score("c2", 4)] }],
      submissions: [],
    });

    expect(board.rows[0].cells[0]).toEqual({ judgeId: "a", total: 27, original: 24, adjusted: true });
  });

  it("조정값만 있는 위원은 저장으로 세지 않는다", () => {
    const board = summarizeJudging({
      criteria,
      teams: [{ teamId: "t1" }],
      judges: [{ id: "a" }],
      evaluations: [{ judgeId: "a", teamId: "t1", adjustedTotal: 12, scores: [] }],
      submissions: [],
    });

    expect(board.rows[0].cells[0]).toMatchObject({ total: 12, original: 0, adjusted: true });
    expect(board.judges[0]).toMatchObject({ savedAt: null, filled: 0 });
  });

  it("같은 평균은 같은 순위, 다음 순위는 건너뛴다", () => {
    const totals = [30, 20, 20, 10];
    const board = summarizeJudging({
      criteria,
      teams: totals.map((_, index) => ({ teamId: `t${index}` })),
      judges: [{ id: "a" }],
      evaluations: totals.map((total, index) => ({ judgeId: "a", teamId: `t${index}`, adjustedTotal: total, scores: [] })),
      submissions: [],
    });

    expect(board.rows.map((row) => row.rank)).toEqual([1, 2, 2, 4]);
  });

  it("위원이 없으면 평균 0", () => {
    const board = summarizeJudging({ criteria, teams: [{ teamId: "t1" }], judges: [], evaluations: [], submissions: [] });
    expect(board.rows[0]).toMatchObject({ cells: [], average: 0, rank: 1 });
  });
});

describe("rankDescending", () => {
  it("입력 순서를 지키며 순위를 준다", () => {
    expect(rankDescending([10, 30, 20, 30])).toEqual([4, 1, 3, 1]);
  });
});
