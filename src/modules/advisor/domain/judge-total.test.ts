import { describe, expect, it } from "vitest";

import { judgeTotal } from "@/modules/advisor/domain/judge-total";

describe("judgeTotal", () => {
  it("조정값이 없으면 항목 점수의 합", () => expect(judgeTotal([3, 4], null)).toBe(7));
  it("조정값이 있으면 그 값", () => expect(judgeTotal([3, 4], 10)).toBe(10));
  it("점수가 없어도 조정값은 쓴다", () => expect(judgeTotal([], 12)).toBe(12));
});
