import { describe, expect, it } from "vitest";

import { teamFileAccessWhere } from "@/modules/advisor/infrastructure/advisor-file-access";

describe("teamFileAccessWhere", () => {
  it("ADMIN은 조건 없이 전체 팀에 접근한다", () => {
    expect(teamFileAccessWhere({ id: "u1", role: "ADMIN" })).toEqual({});
  });

  it("ADVISOR는 심사하는 프로그램의 팀만, 거두거나 멈춘 초대는 빼고 접근한다", () => {
    expect(teamFileAccessWhere({ id: "adv-1", role: "ADVISOR" })).toEqual({
      project: {
        status: "ACTIVE",
        author: { isTestAccount: false },
        projectTeam: { isNot: null },
        program: { OR: [
          { judges: { some: { userId: "adv-1", user: { role: { in: ["PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" } } } },
          { advisorInvitations: { some: { userId: "adv-1", revokedAt: null, suspendedAt: null } } },
        ] },
      },
    });
  });

  it("PROFESSOR/STUDENT는 기존 작업공간 권한에 심사하는 프로그램의 팀을 더한다", () => {
    const where = teamFileAccessWhere({ id: "u1", role: "PROFESSOR" }) as { OR: unknown[] };
    expect(where.OR[1]).toMatchObject({ project: { program: { OR: [{ judges: { some: { userId: "u1", user: { role: { in: ["PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" } } } }, expect.anything()] } } });
    expect(where.OR[0]).toMatchObject({
      AND: [
        { OR: [{ project: { program: { endsAt: { gt: expect.any(Date) } } } }, { confirmedAt: { not: null } }] },
        { OR: [{ OR: [{ project: { managerId: "u1" } }, { project: { assistants: { some: { userId: "u1" } } } }] }, { memberships: { some: { userId: "u1", endedAt: null } } }] },
      ],
    });
  });
});
