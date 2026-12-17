import { describe, expect, it } from "vitest";
import { canSeeOtherJudges, nextScoreRecord, scoringPhase } from "./scoring-phase";

const due = new Date("2027-01-22T04:00:00Z");
const ends = new Date("2027-01-31T00:00:00Z");

describe("scoringPhase", () => {
  it("마감 시각과 같은 순간은 채점 중이다", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: null }, ends, due)).toBe("SCORING"));
  it("마감 뒤 확정 전은 정리 회의다", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: null }, ends, new Date(due.getTime() + 1))).toBe("MEETING"));
  it("확정되면 마감 전이어도 FINAL", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: new Date("2027-01-21T00:00:00Z") }, ends, new Date("2027-01-21T01:00:00Z"))).toBe("FINAL"));
  it("프로그램이 끝나면 확정하지 않아도 FINAL", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: null }, ends, new Date("2027-02-01T00:00:00Z"))).toBe("FINAL"));
});

describe("canSeeOtherJudges", () => {
  it("채점 중에는 심사위원인 관리자도 다른 위원을 못 본다", () => expect(canSeeOtherJudges("SCORING", { isJudge: true, isAdmin: true })).toBe(false));
  it("채점 중에도 심사위원이 아닌 관리자는 본다", () => expect(canSeeOtherJudges("SCORING", { isJudge: false, isAdmin: true })).toBe(true));
  it("정리 회의에서는 위원도 본다", () => expect(canSeeOtherJudges("MEETING", { isJudge: true, isAdmin: false })).toBe(true));
});

describe("nextScoreRecord", () => {
  const stored = { points: 4, pointsAtDeadline: null, changedAfterDeadline: false };
  it("채점 중 비우기는 기존 칸을 지운다", () => expect(nextScoreRecord(stored, null, "SCORING")).toEqual({ action: "delete" }));
  it("채점 중 빈 칸을 비우면 아무것도 안 한다", () => expect(nextScoreRecord(null, null, "SCORING")).toEqual({ action: "noop" }));
  it("채점 중 숫자는 그대로 저장한다", () => expect(nextScoreRecord(null, 5, "SCORING")).toEqual({ action: "upsert", data: { points: 5, pointsAtDeadline: null, changedAfterDeadline: false } }));
  it("회의 중 첫 수정은 원래 값을 남긴다", () => expect(nextScoreRecord(stored, 6, "MEETING")).toEqual({ action: "upsert", data: { points: 6, pointsAtDeadline: 4, changedAfterDeadline: true } }));
  it("두 번째 수정도 처음 원래 값을 유지한다", () => expect(nextScoreRecord({ points: 6, pointsAtDeadline: 4, changedAfterDeadline: true }, 7, "MEETING")).toEqual({ action: "upsert", data: { points: 7, pointsAtDeadline: 4, changedAfterDeadline: true } }));
  it("원래 값으로 돌리면 표시가 사라진다", () => expect(nextScoreRecord({ points: 6, pointsAtDeadline: 4, changedAfterDeadline: true }, 4, "MEETING")).toEqual({ action: "upsert", data: { points: 4, pointsAtDeadline: null, changedAfterDeadline: false } }));
  it("마감 때 빈 칸을 회의 중 채우면 빈 값에서 바뀐 것으로 남긴다", () => expect(nextScoreRecord(null, 6, "MEETING")).toEqual({ action: "upsert", data: { points: 6, pointsAtDeadline: null, changedAfterDeadline: true } }));
  it("회의 중 비우기는 거부한다", () => expect(nextScoreRecord(stored, null, "MEETING")).toMatchObject({ action: "reject" }));
  it("확정 뒤에는 거부한다", () => expect(nextScoreRecord(null, 3, "FINAL")).toMatchObject({ action: "reject" }));
});
