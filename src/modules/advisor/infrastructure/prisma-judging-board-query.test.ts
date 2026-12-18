import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { findJudgingRubricId, loadJudgingBoard } from "@/modules/advisor/infrastructure/prisma-judging-board-query";

const due = new Date("2026-12-10T00:00:00Z");
const end = new Date("2027-01-31T00:00:00Z");
const before = new Date("2026-12-01T00:00:00Z");
const after = new Date("2026-12-11T00:00:00Z");
const judge = (id: string) => ({ user: { id, name: `${id} 이름` } });

function clientWith() {
  return {
    rubricDefinition: {
      findFirst: vi.fn().mockResolvedValue({
        id: "r", title: "1일차", gradingDueAt: due, finalizedAt: null,
        criteria: [{ id: "c1", label: "완성도", maxPoints: 10 }, { id: "c2", label: "발표", maxPoints: 5 }],
        program: {
          id: "p", name: "P", endsAt: end,
          judges: [judge("admin-judge")], advisorInvitations: [judge("j2")],
          rubricDefinitions: [{ id: "r", title: "1일차", gradingDueAt: due, finalizedAt: null }],
        },
      }),
    },
    projectTeam: {
      findMany: vi.fn().mockResolvedValue([{ id: "t1", name: "가", number: 1, project: { id: "x1", title: "T1" } }]),
    },
    advisorEvaluation: {
      findMany: vi.fn().mockResolvedValue([
        { advisorId: "j2", projectTeamId: "t1", adjustedTotal: null, scores: [{ criterionId: "c1", points: 7, updatedAt: due }] },
      ]),
    },
    judgeRubricSubmission: {
      findMany: vi.fn().mockResolvedValue([{ judgeId: "j2", submittedAt: after }]),
    },
  } as unknown as PrismaClient;
}
const load = (client: PrismaClient, viewerId: string, now: Date, viewerRole: "ADMIN" | "PROFESSOR" = "ADMIN") =>
  loadJudgingBoard(client, { rubricId: "r", viewerId, viewerRole }, now);

describe("loadJudgingBoard", () => {
  it("관리자가 아니면 null", async () => {
    const client = clientWith();
    expect(await load(client, "j2", after, "PROFESSOR")).toBeNull();
    expect(client.rubricDefinition.findFirst).not.toHaveBeenCalled();
  });

  it("심사위원을 겸한 관리자는 마감 전에 점수를 읽지 않고 잠긴다", async () => {
    const client = clientWith();
    const board = await load(client, "admin-judge", before);

    expect(board).toMatchObject({ locked: true, phase: "SCORING" });
    expect(client.advisorEvaluation.findMany).toHaveBeenCalledWith({
      where: { rubricId: "r", advisorId: { in: ["admin-judge", "j2"] } },
      select: { advisorId: true, scores: { select: { updatedAt: true } } },
    });
    expect(client.projectTeam.findMany).not.toHaveBeenCalled();
  });

  it("잠긴 화면에는 위원 이름과 저장, 제출 시각만 싣고 점수는 싣지 않는다", async () => {
    const board = await load(clientWith(), "admin-judge", before);

    expect(board?.locked).toBe(true);
    if (board?.locked !== true) return;
    expect(board.judges).toEqual([
      { id: "admin-judge", name: "admin-judge 이름", savedAt: null, submittedAt: null },
      { id: "j2", name: "j2 이름", savedAt: due, submittedAt: after },
    ]);
    expect(JSON.stringify(board)).not.toMatch(/points|total"|adjusted|summary|teams/);
  });

  it("심사위원 아닌 관리자는 마감 전에도 전원 점수를 본다", async () => {
    const board = await load(clientWith(), "admin", before);

    expect(board?.locked).toBe(false);
    if (board?.locked !== false) return;
    expect(board.judges.map((item) => item.id)).toEqual(["admin-judge", "j2"]);
    expect(board.summary.rows[0].cells).toEqual([
      { judgeId: "admin-judge", total: 0, original: 0, adjusted: false },
      { judgeId: "j2", total: 7, original: 7, adjusted: false },
    ]);
    expect(board.rubric.maxTotal).toBe(15);
    expect(board.summary.judges.map((item) => item.submittedAt)).toEqual([null, after]);
  });

  it("심사위원을 겸한 관리자도 마감 뒤에는 본다", async () => {
    expect((await load(clientWith(), "admin-judge", after))?.locked).toBe(false);
  });

  it("없는 채점표면 null", async () => {
    const client = clientWith();
    vi.mocked(client.rubricDefinition.findFirst).mockResolvedValue(null);
    expect(await load(client, "admin", after)).toBeNull();
  });
});

describe("findJudgingRubricId", () => {
  it("확정 전 채점표 가운데 마감이 지금과 가장 가까운 것", async () => {
    const now = new Date("2026-12-18T05:00:00Z");
    const client = {
      rubricDefinition: {
        findMany: vi.fn().mockResolvedValue([
          { id: "old", gradingDueAt: new Date("2026-11-01T00:00:00Z") },
          { id: "today", gradingDueAt: new Date("2026-12-18T04:00:00Z") },
          { id: "next", gradingDueAt: new Date("2026-12-20T00:00:00Z") },
        ]),
        findFirst: vi.fn(),
      },
    } as unknown as PrismaClient;

    expect(await findJudgingRubricId(client, now)).toBe("today");
    expect(client.rubricDefinition.findFirst).not.toHaveBeenCalled();
  });

  it("없으면 가장 최근 채점표", async () => {
    const client = {
      rubricDefinition: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue({ id: "last" }) },
    } as unknown as PrismaClient;

    expect(await findJudgingRubricId(client, before)).toBe("last");
  });
});
