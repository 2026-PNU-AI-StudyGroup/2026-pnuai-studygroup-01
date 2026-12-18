import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import {
  advisorProgramHref,
  findAdvisorLandingPath,
  findJudgeSheetPath,
  findTodaySheetPath,
  hasJudgingProjects,
} from "@/modules/advisor/infrastructure/prisma-advisor-landing-query";

function clientWith(assignedCount: number, programId: string | null) {
  const count = vi.fn().mockResolvedValue(assignedCount);
  const findFirst = vi.fn().mockResolvedValue(programId ? { programId } : null);
  return {
    client: {
      topic: { count },
      programAdvisorInvitation: { findFirst },
    } as unknown as PrismaClient,
    count,
    findFirst,
  };
}

describe("findAdvisorLandingPath", () => {
  it("채점할 팀이 있으면 심사 화면으로 보낸다", async () => {
    const { client } = clientWith(2, "program-1");

    await expect(findAdvisorLandingPath(client, "advisor-1")).resolves.toBe("/advisor");
  });

  it("채점할 팀이 아직 없으면 불려 온 프로그램 화면으로 보낸다", async () => {
    const { client, findFirst } = clientWith(0, "program-1");

    await expect(findAdvisorLandingPath(client, "advisor-1")).resolves.toBe("/topics?programId=program-1");
    // 회수된 초대를 되살려 남의 프로그램을 열어 주면 안 된다.
    expect(findFirst.mock.calls[0][0].where).toEqual({ userId: "advisor-1", revokedAt: null });
  });

  it("초대가 여러 개면 가장 최근 초대를 고른다", async () => {
    const { client, findFirst } = clientWith(0, "program-2");

    await expect(findAdvisorLandingPath(client, "advisor-1")).resolves.toBe("/topics?programId=program-2");
    expect(findFirst.mock.calls[0][0].orderBy).toEqual({ createdAt: "desc" });
  });

  it("채점할 팀도 초대도 없으면 목록 화면이 스스로 빈 상태를 세우게 둔다", async () => {
    const { client } = clientWith(0, null);

    await expect(findAdvisorLandingPath(client, "advisor-1")).resolves.toBe("/topics");
  });
});

describe("hasJudgingProjects", () => {
  it("심사하는 프로그램에 팀이 없으면 거짓이다", async () => {
    const { client, count } = clientWith(0, null);

    await expect(hasJudgingProjects(client, "advisor-1")).resolves.toBe(false);
    // 학교 계정 심사위원과 거두거나 멈추지 않은 외부 초대 둘 다 센다.
    expect(count.mock.calls[0][0].where.program).toEqual({ OR: [
      { judges: { some: { userId: "advisor-1", user: { role: { in: ["PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" } } } },
      { advisorInvitations: { some: { userId: "advisor-1", revokedAt: null, suspendedAt: null } } },
    ] });
  });

  it("채점할 팀이 하나라도 있으면 참이다", async () => {
    const { client } = clientWith(1, null);

    await expect(hasJudgingProjects(client, "advisor-1")).resolves.toBe(true);
  });
});

describe("advisorProgramHref", () => {
  it("주소에 들어갈 수 없는 문자를 흘려보내지 않는다", () => {
    expect(advisorProgramHref("a b&c")).toBe("/topics?programId=a%20b%26c");
  });
});

function rubricClient(...results: Array<{ id: string } | null>) {
  const findFirst = vi.fn();
  for (const result of results) findFirst.mockResolvedValueOnce(result);
  return { client: { rubricDefinition: { findFirst } } as unknown as PrismaClient, findFirst };
}

describe("findTodaySheetPath", () => {
  it("오늘(한국 시간) 마감 전 구간만 찾아 그 시트 경로를 준다", async () => {
    const { client, findFirst } = rubricClient({ id: "r1" });

    // 2026-12-18 10:00 KST
    await expect(findTodaySheetPath(client, "j1", new Date("2026-12-18T01:00:00Z"))).resolves.toBe("/advisor/sheet/r1");
    const { where, orderBy } = findFirst.mock.calls[0][0];
    expect(where.finalizedAt).toBeNull();
    expect(where.gradingDueAt).toEqual({ gte: new Date("2026-12-18T01:00:00Z"), lt: new Date("2026-12-18T15:00:00Z") });
    expect(orderBy).toEqual({ gradingDueAt: "asc" });
  });

  it("한국 시간 자정을 넘기면 다음 날 구간으로 본다", async () => {
    const { client, findFirst } = rubricClient({ id: "r2" });

    // UTC 15:30 = KST 00:30 다음 날
    await findTodaySheetPath(client, "j1", new Date("2026-12-18T15:30:00Z"));
    expect(findFirst.mock.calls[0][0].where.gradingDueAt.lt).toEqual(new Date("2026-12-19T15:00:00Z"));
  });

  it("이 위원이 이미 제출한 채점표는 뺀다", async () => {
    const { client, findFirst } = rubricClient(null);

    await expect(findTodaySheetPath(client, "j1", new Date("2026-12-18T01:00:00Z"))).resolves.toBeNull();
    expect(findFirst.mock.calls[0][0].where.judgeSubmissions).toEqual({ none: { judgeId: "j1" } });
  });

  it("시트에 오를 팀이 하나도 없는 채점표는 보내지 않는다", async () => {
    const { client, findFirst } = rubricClient(null);

    await findTodaySheetPath(client, "j1", new Date("2026-12-18T01:00:00Z"));
    expect(findFirst.mock.calls[0][0].where.evaluations).toEqual({
      some: { projectTeam: { confirmedAt: { not: null }, project: { status: "ACTIVE", author: { isTestAccount: false } } } },
    });
  });

  it("오늘 마감인 채점표가 없으면 null", async () => {
    const { client } = rubricClient(null);

    await expect(findTodaySheetPath(client, "j1", new Date())).resolves.toBeNull();
  });
});

describe("findJudgeSheetPath", () => {
  it("마감 전 채점표가 있으면 가장 이른 것", async () => {
    const { client, findFirst } = rubricClient({ id: "r1" });

    await expect(findJudgeSheetPath(client, "j1", new Date())).resolves.toBe("/advisor/sheet/r1");
    expect(findFirst).toHaveBeenCalledTimes(1);
  });

  it("없으면 마감이 가장 최근인 채점표, 그것도 없으면 null", async () => {
    const { client, findFirst } = rubricClient(null, { id: "old" });
    await expect(findJudgeSheetPath(client, "j1", new Date())).resolves.toBe("/advisor/sheet/old");
    expect(findFirst.mock.calls[1][0].orderBy).toEqual({ gradingDueAt: "desc" });

    await expect(findJudgeSheetPath(rubricClient(null, null).client, "j1", new Date())).resolves.toBeNull();
  });
});
