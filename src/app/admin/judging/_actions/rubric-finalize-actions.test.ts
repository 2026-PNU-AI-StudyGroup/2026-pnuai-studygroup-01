import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentActor: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(() => { throw new Error("redirect"); }),
  findUnique: vi.fn(),
  update: vi.fn(),
  queryRaw: vi.fn(),
  auditCreate: vi.fn(),
  submissionDeleteMany: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({ getCurrentOperationalActor: mocks.getCurrentActor }));
vi.mock("@/shared/infrastructure/database/prisma", () => {
  const tx = {
    rubricDefinition: { findUnique: mocks.findUnique, update: mocks.update },
    $queryRaw: mocks.queryRaw,
    auditLog: { create: mocks.auditCreate },
    judgeRubricSubmission: { deleteMany: mocks.submissionDeleteMany },
  };
  return { prisma: { $transaction: (run: (t: typeof tx) => unknown) => run(tx) } };
});

import { finalizeRubricAction, reopenRubricAction, reopenSubmissionAction } from "@/app/admin/judging/_actions/rubric-finalize-actions";

const rubricId = "11111111-1111-4111-8111-111111111111";
const day = 24 * 60 * 60 * 1000;

function setRubric(dueOffset: number, finalizedAt: Date | null = null, programEndOffset = day) {
  mocks.findUnique.mockResolvedValueOnce({ programId: "p1" }).mockResolvedValueOnce({ gradingDueAt: new Date(Date.now() + dueOffset), finalizedAt });
  mocks.queryRaw.mockResolvedValue([{ id: "p1", endsAt: new Date(Date.now() + programEndOffset) }]);
}

describe("채점표 확정", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentActor.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
  });

  it("관리자가 아니면 확정할 수 없다", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u1", role: "STUDENT" });
    expect(await finalizeRubricAction(rubricId)).toEqual({ ok: false, message: "관리자만 확정할 수 있습니다." });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("로그인하지 않으면 로그인 화면으로 보낸다", async () => {
    mocks.getCurrentActor.mockResolvedValue(null);
    await expect(finalizeRubricAction(rubricId)).rejects.toThrow("redirect");
    expect(mocks.redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("마감 전에는 확정할 수 없다", async () => {
    setRubric(day);
    expect(await finalizeRubricAction(rubricId)).toEqual({ ok: false, message: "마감 뒤에 확정할 수 있습니다." });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("확정하면 finalizedAt 과 감사 기록을 남긴다", async () => {
    setRubric(-day);
    expect(await finalizeRubricAction(rubricId)).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: rubricId }, data: { finalizedAt: expect.any(Date) } });
    expect(mocks.auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "PROGRAM_RUBRIC_FINALIZED", targetId: "p1" }) });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/judging/${rubricId}`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/advisor/sheet/${rubricId}`);
  });

  it("이미 확정됐으면 값을 바꾸지 않는다", async () => {
    setRubric(-day, new Date(0));
    expect(await finalizeRubricAction(rubricId)).toEqual({ ok: true });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("확정을 취소하면 finalizedAt 을 비우고 감사 기록을 남긴다", async () => {
    setRubric(-day, new Date(0));
    expect(await reopenRubricAction(rubricId)).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: rubricId }, data: { finalizedAt: null } });
    expect(mocks.auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "PROGRAM_RUBRIC_REOPENED" }) });
  });

  it("끝난 프로그램은 확정 취소할 수 없다", async () => {
    setRubric(-2 * day, new Date(0), -day);
    expect(await reopenRubricAction(rubricId)).toEqual({ ok: false, message: "종료된 프로그램은 다시 열 수 없습니다." });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("제출 취소", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentActor.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
  });

  it("관리자만 제출을 취소할 수 있다", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u1", role: "PROFESSOR" });
    expect(await reopenSubmissionAction({ rubricId, judgeId: "judge-a" })).toEqual({ ok: false, message: "관리자만 제출을 취소할 수 있습니다." });
    expect(mocks.submissionDeleteMany).not.toHaveBeenCalled();
  });

  it("마감 전이면 제출 기록을 지우고 감사 기록을 남긴다", async () => {
    setRubric(day);
    expect(await reopenSubmissionAction({ rubricId, judgeId: "judge-a" })).toEqual({ ok: true });
    expect(mocks.submissionDeleteMany).toHaveBeenCalledWith({ where: { rubricId, judgeId: "judge-a" } });
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: { actorId: "admin-1", action: "PROGRAM_RUBRIC_UPDATED", targetType: "PROJECT_PROGRAM", targetId: "p1", metadata: { rubricId, judgeId: "judge-a", reopenedSubmission: true } },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/judging/${rubricId}`);
  });

  it("마감 뒤나 확정 뒤에는 제출을 취소할 수 없다", async () => {
    setRubric(-day);
    expect(await reopenSubmissionAction({ rubricId, judgeId: "judge-a" })).toEqual({ ok: false, message: "마감 전에만 제출을 취소할 수 있습니다." });
    setRubric(day, new Date(0));
    expect(await reopenSubmissionAction({ rubricId, judgeId: "judge-a" })).toEqual({ ok: false, message: "마감 전에만 제출을 취소할 수 있습니다." });
    expect(mocks.submissionDeleteMany).not.toHaveBeenCalled();
  });
});
