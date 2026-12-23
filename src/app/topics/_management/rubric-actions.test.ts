import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentOperationalActor, transaction } = vi.hoisted(() => ({
  getCurrentOperationalActor: vi.fn(),
  transaction: {
    $queryRaw: vi.fn(),
    rubricDefinition: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
    rubricScore: { findFirst: vi.fn() },
    advisorScore: { findFirst: vi.fn() },
    rubricCriterion: { findFirst: vi.fn(), create: vi.fn() },
    advisorEvaluation: { findFirst: vi.fn(), deleteMany: vi.fn() },
    projectTeamRubricEvaluation: { deleteMany: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}));

vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({ getCurrentOperationalActor }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: { $transaction: vi.fn(async (operation) => operation(transaction)) },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { archiveRubricAction, createCriterionAction, createRubricAction, updateRubricAction } from "@/app/topics/_management/rubric-actions";

const programId = "40000000-0000-4000-8000-000000000001";
const rubricId = "40000000-0000-4000-8000-000000000002";
const initialState = { status: "idle" as const, message: "" };

describe("채점표 관리 액션", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentOperationalActor.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
  });

  it("평가 항목 FormData가 빠지면 채점표를 만들지 않는다", async () => {
    const formData = new FormData();
    formData.set("title", "공식 평가");
    formData.set("gradingDueAt", "2026-08-20T09:00");
    formData.set("audience", "STAFF_ONLY");

    await expect(createRubricAction(programId, initialState, formData)).resolves.toEqual({
      status: "error",
      message: "평가 항목을 하나 이상 추가해 주세요.",
    });
  });

  it("외부 심사위원 평가가 있으면 채점표 삭제를 차단한다", async () => {
    transaction.$queryRaw.mockResolvedValue([{ id: programId, startsAt: new Date(), endsAt: new Date() }]);
    transaction.rubricDefinition.findFirst.mockResolvedValue({ title: "외부 심사위원 기술 검토" });
    transaction.rubricScore.findFirst.mockResolvedValue(null);
    transaction.advisorEvaluation.findFirst.mockResolvedValue({ id: "advisor-evaluation-1" });

    await expect(archiveRubricAction(rubricId, programId, initialState)).resolves.toEqual({
      status: "error",
      message: "점수가 저장된 채점표는 삭제하거나 보관할 수 없습니다.",
    });
    expect(transaction.projectTeamRubricEvaluation.deleteMany).not.toHaveBeenCalled();
  });

  it("메모만 남은 빈 평가는 채점표와 함께 지우고, 조정 총점이 있는 평가는 저장된 것으로 본다", async () => {
    transaction.$queryRaw.mockResolvedValue([{ id: programId, startsAt: new Date(), endsAt: new Date() }]);
    transaction.rubricDefinition.findFirst.mockResolvedValue({ title: "본선" });
    transaction.rubricScore.findFirst.mockResolvedValue(null);
    transaction.advisorEvaluation.findFirst.mockResolvedValue(null);

    await expect(archiveRubricAction(rubricId, programId, initialState)).resolves.toEqual({ status: "success", message: "채점표를 삭제했습니다." });

    expect(transaction.advisorEvaluation.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { rubricId, OR: [{ scores: { some: {} } }, { adjustedTotal: { not: null } }] },
    }));
    expect(transaction.advisorEvaluation.deleteMany).toHaveBeenCalledWith({ where: { rubricId, scores: { none: {} }, adjustedTotal: null } });
    expect(transaction.advisorEvaluation.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(transaction.rubricDefinition.delete.mock.invocationCallOrder[0]);
  });

  describe("마감 뒤 잠금", () => {
    const hour = 60 * 60 * 1000;
    const pastDue = new Date(Date.now() - 24 * hour);
    pastDue.setSeconds(0, 0);
    // koreanLocalDateTime 은 한국 시각 "YYYY-MM-DDTHH:mm" 을 받는다
    const localText = (date: Date) => new Date(date.getTime() + 9 * hour).toISOString().slice(0, 16);

    function rubricForm(title: string, due: Date) {
      const formData = new FormData();
      formData.set("title", title);
      formData.set("gradingDueAt", localText(due));
      formData.set("audience", "STAFF_ONLY");
      return formData;
    }

    beforeEach(() => {
      transaction.$queryRaw.mockResolvedValue([{ id: programId, startsAt: new Date(Date.now() - 720 * hour), endsAt: new Date(Date.now() + 720 * hour) }]);
      transaction.rubricScore.findFirst.mockResolvedValue(null);
      transaction.advisorScore.findFirst.mockResolvedValue(null);
      transaction.advisorEvaluation.findFirst.mockResolvedValue(null);
      transaction.rubricCriterion.findFirst.mockResolvedValue(null);
    });

    it("마감이 지난 채점표의 마감 시각은 바꿀 수 없다", async () => {
      transaction.rubricDefinition.findFirst
        .mockResolvedValueOnce({ id: rubricId, divisionId: null, title: "채점표", gradingDueAt: pastDue, audience: "STAFF_ONLY" })
        .mockResolvedValue(null);

      await expect(updateRubricAction(rubricId, programId, initialState, rubricForm("채점표", new Date(pastDue.getTime() + hour)))).resolves.toEqual({
        status: "error",
        message: "마감이 지난 채점표는 수정할 수 없습니다.",
      });
      expect(transaction.rubricDefinition.update).not.toHaveBeenCalled();
    });

    it("마감이 지난 채점표의 제목은 바꿀 수 있다", async () => {
      transaction.rubricDefinition.findFirst
        .mockResolvedValueOnce({ id: rubricId, divisionId: null, title: "채점표", gradingDueAt: pastDue, audience: "STAFF_ONLY" })
        .mockResolvedValue(null);

      await expect(updateRubricAction(rubricId, programId, initialState, rubricForm("새 제목", pastDue))).resolves.toMatchObject({ status: "success" });
      expect(transaction.rubricDefinition.update).toHaveBeenCalled();
    });

    it("마감 뒤 저장된 점수가 있어도 대상 변경은 된다", async () => {
      transaction.rubricDefinition.findFirst
        .mockResolvedValueOnce({ id: rubricId, divisionId: null, title: "채점표", gradingDueAt: pastDue, audience: "STAFF_ONLY" })
        .mockResolvedValue(null);
      transaction.advisorScore.findFirst.mockResolvedValue({ updatedAt: new Date(pastDue.getTime() + hour) });
      const formData = rubricForm("채점표", pastDue);
      formData.set("audience", "TEAM_MEMBERS");

      await expect(updateRubricAction(rubricId, programId, initialState, formData)).resolves.toMatchObject({ status: "success" });
    });

    it("저장값에 초가 남아 있어도 같은 분이면 마감이 바뀐 것으로 보지 않는다", async () => {
      transaction.rubricDefinition.findFirst
        .mockResolvedValueOnce({ id: rubricId, divisionId: null, title: "채점표", gradingDueAt: new Date(pastDue.getTime() + 30_000), audience: "STAFF_ONLY" })
        .mockResolvedValue(null);

      await expect(updateRubricAction(rubricId, programId, initialState, rubricForm("새 제목", pastDue))).resolves.toMatchObject({ status: "success" });
    });

    it("점수 없는 빈 평가만 있으면 평가 항목을 고칠 수 있다", async () => {
      transaction.rubricDefinition.findFirst.mockResolvedValue({ id: rubricId, gradingDueAt: new Date(Date.now() + hour) });
      transaction.rubricCriterion.create.mockResolvedValue({ id: "c" });
      const formData = new FormData();
      formData.set("label", "새 항목");
      formData.set("maxPoints", "10");

      await createCriterionAction(rubricId, programId, initialState, formData);

      expect(transaction.advisorEvaluation.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { rubricId, OR: [{ scores: { some: {} } }, { adjustedTotal: { not: null } }] } }));
      expect(transaction.rubricCriterion.create).toHaveBeenCalled();
    });

    it("마감이 지난 채점표에 항목을 더할 수 없다", async () => {
      transaction.rubricDefinition.findFirst.mockResolvedValue({ id: rubricId, gradingDueAt: pastDue });
      const formData = new FormData();
      formData.set("label", "새 항목");
      formData.set("maxPoints", "10");

      await expect(createCriterionAction(rubricId, programId, initialState, formData)).resolves.toEqual({
        status: "error",
        message: "마감이 지난 채점표는 수정할 수 없습니다.",
      });
      expect(transaction.rubricCriterion.create).not.toHaveBeenCalled();
    });
  });
});
