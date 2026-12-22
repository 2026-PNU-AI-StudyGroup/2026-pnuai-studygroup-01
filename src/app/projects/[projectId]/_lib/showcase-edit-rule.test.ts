import { describe, expect, it } from "vitest";

import { canEditShowcase } from "@/app/projects/[projectId]/_lib/showcase-edit-rule";

const executionStartsAt = new Date("2026-12-01T00:00:00Z");
const executionEndsAt = new Date("2026-12-31T00:00:00Z");
const inside = new Date("2026-12-15T00:00:00Z");
const base = { canContribute: true, executionStartsAt, executionEndsAt, now: inside };

describe("canEditShowcase", () => {
  it("관리자는 진행 중과 끝난 프로젝트를 고친다", () => {
    expect(canEditShowcase({ ...base, role: "ADMIN", status: "IN_PROGRESS" })).toBe(true);
    expect(canEditShowcase({ ...base, role: "ADMIN", status: "COMPLETED" })).toBe(true);
    expect(canEditShowcase({ ...base, role: "ADMIN", status: "FORMING" })).toBe(false);
  });

  it("학생은 진행 중이고 수행 기간 안이며 기여할 수 있을 때만", () => {
    expect(canEditShowcase({ ...base, role: "STUDENT", status: "IN_PROGRESS" })).toBe(true);
    expect(canEditShowcase({ ...base, role: "STUDENT", status: "IN_PROGRESS", now: new Date("2026-11-30T00:00:00Z") })).toBe(false);
    expect(canEditShowcase({ ...base, role: "STUDENT", status: "IN_PROGRESS", now: new Date("2027-01-01T00:00:00Z") })).toBe(false);
    expect(canEditShowcase({ ...base, role: "STUDENT", status: "IN_PROGRESS", canContribute: false })).toBe(false);
    expect(canEditShowcase({ ...base, role: "STUDENT", status: "COMPLETED" })).toBe(false);
  });
});
