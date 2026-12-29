import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({ getCurrentOperationalActor: vi.fn(async () => ({ id: "j1", role: "PROFESSOR" })) }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));

import { saveSheetAction } from "@/app/advisor/_actions/scoring-sheet-actions";

const id = "11111111-1111-4111-8111-111111111111";

describe("saveSheetAction 입력 검사", () => {
  it("소수 점수는 점수 범위 문구", async () => {
    expect(await saveSheetAction({ rubricId: id, cells: [{ topicId: id, criterionId: id, points: 1.5 }], notes: [] }))
      .toEqual({ ok: false, message: "점수는 0부터 항목 배점까지만 입력할 수 있습니다." });
  });

  it("잘못된 id 는 채점표를 찾을 수 없다는 문구", async () => {
    expect(await saveSheetAction({ rubricId: "bad", cells: [], notes: [] }))
      .toEqual({ ok: false, message: "채점표를 찾을 수 없습니다." });
  });
});
