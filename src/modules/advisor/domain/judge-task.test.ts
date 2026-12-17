import { describe, expect, it } from "vitest";

import { nextJudgeTask, type JudgeRubricStatus } from "./judge-task";

const now = new Date("2026-12-20T03:00:00Z"); // 서울 12-20 정오
const rubric = (patch: Partial<JudgeRubricStatus>): JudgeRubricStatus => ({
  rubricId: "r1", title: "최종 발표", gradingDueAt: new Date("2026-12-20T08:00:00Z"), phase: "SCORING", totalTeams: 5, completeTeams: 2, filledCells: 8, ...patch,
});

describe("nextJudgeTask", () => {
  it("정리 회의 중인 채점표가 있으면 먼저 보인다", () => {
    expect(nextJudgeTask([rubric({ rubricId: "a" }), rubric({ rubricId: "b", phase: "MEETING" })], now)).toEqual({ kind: "MEETING", rubricId: "b", title: "최종 발표" });
  });

  it("남은 팀이 있으면 SCORE", () => {
    expect(nextJudgeTask([rubric({})], now)).toMatchObject({ kind: "SCORE", remaining: 3, total: 5 });
  });

  it("마감이 가까운 채점표부터 보인다", () => {
    const later = rubric({ rubricId: "later", gradingDueAt: new Date("2026-12-21T08:00:00Z") });
    expect(nextJudgeTask([later, rubric({})], now)).toMatchObject({ kind: "SCORE", rubricId: "r1" });
  });

  it("다 채웠으면 DONE_EARLY", () => {
    expect(nextJudgeTask([rubric({ completeTeams: 5 })], now)).toMatchObject({ kind: "DONE_EARLY" });
  });

  it("내일 마감이고 한 칸도 안 채웠으면 UPCOMING", () => {
    expect(nextJudgeTask([rubric({ gradingDueAt: new Date("2026-12-21T03:00:00Z"), filledCells: 0, completeTeams: 0 })], now)).toMatchObject({ kind: "UPCOMING" });
  });

  it("오늘 마감이면 한 칸도 안 채웠어도 SCORE", () => {
    expect(nextJudgeTask([rubric({ filledCells: 0, completeTeams: 0 })], now)).toMatchObject({ kind: "SCORE", remaining: 5 });
  });

  it("Asia/Seoul 날짜로 오늘을 센다", () => {
    // UTC 로는 12-20 이지만 서울은 12-21 새벽 마감
    const due = new Date("2026-12-20T16:00:00Z");
    expect(nextJudgeTask([rubric({ gradingDueAt: due, filledCells: 0, completeTeams: 0 })], now)).toMatchObject({ kind: "UPCOMING" });
  });

  it("확정됐거나 남은 게 없으면 FINISHED", () => {
    expect(nextJudgeTask([rubric({ phase: "FINAL" })], now)).toEqual({ kind: "FINISHED" });
    expect(nextJudgeTask([], now)).toEqual({ kind: "FINISHED" });
  });
});
