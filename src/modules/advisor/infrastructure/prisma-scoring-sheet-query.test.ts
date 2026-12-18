import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { listJudgeRubrics, loadScoringSheet } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";

const due = new Date("2026-12-10T00:00:00Z");
const end = new Date("2027-01-31T00:00:00Z");
const judge = (id: string) => ({ user: { id, name: id } });

function clientWith() {
  const score = (criterionId: string, points: number) => ({ criterionId, points });
  return {
    rubricDefinition: {
      findFirst: vi.fn().mockResolvedValue({
        id: "r", title: "t", gradingDueAt: due, finalizedAt: null,
        criteria: [{ id: "c1", label: "a", maxPoints: 10 }],
        program: { id: "p", name: "P", endsAt: end, judges: [judge("j1")], advisorInvitations: [judge("j2")] },
      }),
    },
    projectTeam: {
      findMany: vi.fn().mockResolvedValue([
        { id: "t-none", name: "하", number: null, project: { id: "x0", title: "T0" } },
        { id: "t2", name: "나", number: 2, project: { id: "x2", title: "T2" } },
        { id: "t1", name: "다", number: 1, project: { id: "x1", title: "T1" } },
        { id: "t-none2", name: "가", number: null, project: { id: "x3", title: "T3" } },
      ]),
    },
    advisorEvaluation: {
      findMany: vi.fn().mockResolvedValue([
        { advisorId: "j1", projectTeamId: "t1", note: "내 메모", scores: [score("c1", 5)] },
      ]),
    },
    judgeRubricSubmission: {
      findUnique: vi.fn(async ({ where }: { where: { rubricId_judgeId: { judgeId: string } } }) => (where.rubricId_judgeId.judgeId === "j1" ? { submittedAt: before } : null)),
    },
  } as unknown as PrismaClient;
}
const before = new Date("2026-12-01T00:00:00Z");
const after = new Date("2026-12-11T00:00:00Z");
const load = (client: PrismaClient, viewerId: string, now: Date) => loadScoringSheet(client, { rubricId: "r", viewerId }, now);

describe("loadScoringSheet", () => {
  it("심사위원이 아니면 관리자여도 null", async () => {
    expect(await load(clientWith(), "admin", before)).toBeNull();
  });

  it("마감 뒤에도 위원 본인 평가만 읽는다", async () => {
    const client = clientWith();
    const sheet = await load(client, "j1", after);

    expect(sheet?.phase).toBe("MEETING");
    expect(vi.mocked(client.advisorEvaluation.findMany).mock.calls[0][0]?.where?.advisorId).toBe("j1");
  });

  it("본인 제출 시각을 함께 준다", async () => {
    expect((await load(clientWith(), "j1", before))?.submittedAt).toEqual(before);
    expect((await load(clientWith(), "j2", before))?.submittedAt).toBeNull();
  });

  it("팀은 번호 순, 번호 없는 팀은 뒤에 이름 순", async () => {
    const sheet = await load(clientWith(), "j2", after);
    expect(sheet?.teams.map((t) => t.teamId)).toEqual(["t1", "t2", "t-none2", "t-none"]);
  });
});

describe("listJudgeRubrics", () => {
  it("모든 항목을 채운 팀만 완료로 세고 칸 수는 따로 센다", async () => {
    const client = {
      projectProgram: { findMany: vi.fn().mockResolvedValue([{ id: "p", name: "P", endsAt: end, rubricDefinitions: [{ id: "r", title: "t", gradingDueAt: due, finalizedAt: null, criteria: [{ id: "c1" }, { id: "c2" }] }] }]) },
      projectTeam: { findMany: vi.fn().mockResolvedValue([1, 2, 3].map((n) => ({ id: `t${n}`, project: { programId: "p" }, rubricEvaluations: [{ rubricId: "r" }] }))) },
      advisorEvaluation: { findMany: vi.fn().mockResolvedValue([
        { rubricId: "r", projectTeamId: "t1", scores: [{ criterionId: "c1" }, { criterionId: "c2" }] },
        { rubricId: "r", projectTeamId: "t2", scores: [{ criterionId: "c1" }] },
      ]) },
    } as unknown as PrismaClient;

    const [program] = await listJudgeRubrics(client, "j1", before);

    expect(program.rubrics[0]).toMatchObject({ phase: "SCORING", totalTeams: 3, completeTeams: 1, filledCells: 3 });
  });

  it("끝난 프로그램은 조회 조건에서 뺀다", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await listJudgeRubrics({ projectProgram: { findMany } } as unknown as PrismaClient, "j1", before);

    expect(findMany.mock.calls[0][0].where.AND).toContainEqual({ endsAt: { gte: before } });
  });
});
