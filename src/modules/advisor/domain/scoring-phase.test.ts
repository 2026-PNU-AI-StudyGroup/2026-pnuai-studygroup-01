import { describe, expect, it } from "vitest";
import { canSeeOtherJudges, scoringPhase } from "./scoring-phase";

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
