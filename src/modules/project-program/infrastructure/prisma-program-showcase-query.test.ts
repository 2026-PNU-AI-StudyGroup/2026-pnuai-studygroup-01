import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";

import { loadProgramShowcase } from "./prisma-program-showcase-query";

const at = new Date();
const program = (id: string) => ({ id, name: id, category: "c", startsAt: at, endsAt: at, bannerFileId: null });

function fakeClient() {
  const managerFind = vi.fn(async () => [{ programId: "P3" }]);
  const programFind = vi.fn(async ({ where }: { where: object }) =>
    "isPublic" in where ? [program("P1")] : [program("P1"), program("P3")]);
  const client = {
    projectProgram: { findMany: programFind },
    projectTeamMembership: { findMany: async () => [{ projectTeam: { project: { programId: "P1" } } }] },
    programApplication: { findMany: async () => [{ programId: "P9" }] },
    programApplicationMember: { findMany: async () => [{ entry: { programId: "P3" } }] },
    programManager: { findMany: managerFind },
    programJudge: { findMany: async () => [] },
    programCategoryOrder: { findMany: async () => [] },
  } as unknown as PrismaClient;
  return { client, managerFind, programFind };
}

describe("loadProgramShowcase 역할 분기", () => {
  it("학생은 공개만 받고 담당자 조회를 건너뛰며 보이지 않는 프로그램은 내 목록에서 뺀다", async () => {
    const { client, managerFind, programFind } = fakeClient();
    const result = await loadProgramShowcase(client, { id: "u", role: "STUDENT" });
    expect(programFind).toHaveBeenCalledWith(expect.objectContaining({ where: { isPublic: true } }));
    expect(managerFind).not.toHaveBeenCalled();
    expect(result.programs.map((p) => p.id)).toEqual(["P1"]);
    expect([...result.myProgramIds]).toEqual(["P1"]);
  });

  it("화면 입력 신청서에 들어간 공개 프로그램도 내 목록에 든다", async () => {
    const { client, programFind } = fakeClient();
    programFind.mockImplementation(async () => [program("P1"), program("P3")]);
    const result = await loadProgramShowcase(client, { id: "u", role: "STUDENT" });
    expect([...result.myProgramIds].sort()).toEqual(["P1", "P3"]);
  });

  it("관리자는 전부 받고 담당 프로그램이 내 목록에 든다", async () => {
    const { client, programFind } = fakeClient();
    const result = await loadProgramShowcase(client, { id: "u", role: "ADMIN" });
    expect(programFind).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    expect([...result.myProgramIds].sort()).toEqual(["P1", "P3"]);
  });
});
