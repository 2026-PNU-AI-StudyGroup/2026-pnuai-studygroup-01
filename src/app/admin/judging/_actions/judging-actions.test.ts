import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentActor: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(() => { throw new Error("redirect"); }),
  rubricFindUnique: vi.fn(),
  queryRaw: vi.fn(),
  teamFindMany: vi.fn(),
  programFindUnique: vi.fn(),
  evaluationFindMany: vi.fn(),
  evaluationUpdate: vi.fn(),
  evaluationCreate: vi.fn(),
  auditCreate: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({ getCurrentOperationalActor: mocks.getCurrentActor }));
vi.mock("@/shared/infrastructure/database/prisma", () => {
  const tx = {
    rubricDefinition: { findUnique: mocks.rubricFindUnique },
    projectProgram: { findUnique: mocks.programFindUnique },
    projectTeam: { findMany: mocks.teamFindMany },
    advisorEvaluation: { findMany: mocks.evaluationFindMany, update: mocks.evaluationUpdate, create: mocks.evaluationCreate },
    $queryRaw: mocks.queryRaw,
    auditLog: { create: mocks.auditCreate },
  };
  return { prisma: { $transaction: (run: (t: typeof tx) => unknown) => run(tx) } };
});

import { saveAdjustedTotalsAction } from "@/app/admin/judging/_actions/judging-actions";

const rubricId = "11111111-1111-4111-8111-111111111111";
const teamId = "22222222-2222-4222-8222-222222222222";
const day = 24 * 60 * 60 * 1000;

function setRubric(dueOffset: number, finalizedAt: Date | null = null) {
  mocks.rubricFindUnique
    .mockResolvedValueOnce({ programId: "p1" })
    .mockResolvedValueOnce({ gradingDueAt: new Date(Date.now() + dueOffset), finalizedAt, criteria: [{ id: "c1", maxPoints: 20 }, { id: "c2", maxPoints: 15 }] });
  mocks.queryRaw.mockResolvedValue([{ id: "p1", endsAt: new Date(Date.now() + 30 * day) }]);
  mocks.teamFindMany.mockResolvedValue([{ id: teamId }]);
  mocks.programFindUnique.mockResolvedValue({ judges: [{ user: { id: "judge-a" } }, { user: { id: "judge-b" } }], advisorInvitations: [] });
  mocks.evaluationFindMany.mockResolvedValue([
    { id: "e1", advisorId: "judge-a", projectTeamId: teamId, scores: [{ criterionId: "c1", points: 20 }, { criterionId: "c2", points: 4 }] },
  ]);
}

const save = (entries: Array<{ teamId: string; judgeId: string; total: number | null }>) => saveAdjustedTotalsAction({ rubricId, entries });

describe("saveAdjustedTotalsAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rubricFindUnique.mockReset();
    mocks.getCurrentActor.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
  });

  it("관리자가 아니면 거부", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u1", role: "PROFESSOR" });
    expect(await save([{ teamId, judgeId: "judge-a", total: 27 }])).toEqual({ ok: false, message: "관리자만 수정할 수 있습니다." });
  });

  it("같은 팀·위원 칸이 두 번 오면 거부", async () => {
    setRubric(-day);
    expect(await save([{ teamId, judgeId: "judge-a", total: 27 }, { teamId, judgeId: "judge-a", total: 20 }])).toEqual({ ok: false, message: "채점표를 찾을 수 없습니다." });
    expect(mocks.evaluationUpdate).not.toHaveBeenCalled();
  });

  it("마감 전에는 고칠 수 없다", async () => {
    setRubric(day);
    expect(await save([{ teamId, judgeId: "judge-a", total: 27 }])).toEqual({ ok: false, message: "마감 후에 수정할 수 있습니다." });
    expect(mocks.evaluationUpdate).not.toHaveBeenCalled();
  });

  it("확정 뒤에는 고칠 수 없다", async () => {
    setRubric(-day, new Date());
    expect(await save([{ teamId, judgeId: "judge-a", total: 27 }])).toEqual({ ok: false, message: "확정된 채점표입니다." });
  });

  it("만점을 넘거나 소수면 거부", async () => {
    setRubric(-day);
    expect(await save([{ teamId, judgeId: "judge-a", total: 36 }])).toEqual({ ok: false, message: "합계는 0부터 만점까지입니다." });
    expect(await save([{ teamId, judgeId: "judge-a", total: 1.5 }])).toEqual({ ok: false, message: "합계는 0부터 만점까지입니다." });
    expect(mocks.evaluationUpdate).not.toHaveBeenCalled();
  });

  it("맡은 팀이나 위원이 아니면 거부", async () => {
    setRubric(-day);
    expect(await save([{ teamId, judgeId: "stranger", total: 10 }])).toEqual({ ok: false, message: "채점표를 찾을 수 없습니다." });
    expect(mocks.evaluationCreate).not.toHaveBeenCalled();
  });

  it("고친 값을 저장하고, 원래 합과 같으면 조정값을 지운다", async () => {
    setRubric(-day);
    expect(await save([{ teamId, judgeId: "judge-a", total: 27 }])).toEqual({ ok: true });
    expect(mocks.evaluationUpdate).toHaveBeenLastCalledWith({ where: { id: "e1" }, data: { adjustedTotal: 27 } });
    expect(mocks.auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "PROGRAM_RUBRIC_UPDATED", targetId: "p1", metadata: { rubricId, adjustedTotals: 1 } }) });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/judging/${rubricId}`);

    setRubric(-day);
    expect(await save([{ teamId, judgeId: "judge-a", total: 24 }])).toEqual({ ok: true });
    expect(mocks.evaluationUpdate).toHaveBeenLastCalledWith({ where: { id: "e1" }, data: { adjustedTotal: null } });
  });

  it("평가 행이 없는 위원은 행을 만든다", async () => {
    setRubric(-day);
    expect(await save([{ teamId, judgeId: "judge-b", total: 12 }])).toEqual({ ok: true });
    expect(mocks.evaluationCreate).toHaveBeenCalledWith({ data: { projectTeamId: teamId, advisorId: "judge-b", rubricId, adjustedTotal: 12 } });
  });
});
