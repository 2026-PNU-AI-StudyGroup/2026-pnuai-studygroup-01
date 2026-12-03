import { describe, expect, it, vi } from "vitest";

import { canSignInWithTestToken, TestAccountService, type TestAccountRepository } from "@/modules/test-account/application/manage-test-accounts";

const admin = { id: "admin-1", role: "ADMIN" as const };
const student = { id: "student-1", role: "STUDENT" as const };
const now = new Date("2026-12-03T00:00:00Z");

function repo(overrides: Partial<TestAccountRepository> = {}): TestAccountRepository {
  return {
    list: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue("user-1"),
    issueLink: vi.fn().mockResolvedValue("ISSUED"),
    revokeLinks: vi.fn().mockResolvedValue("REVOKED"),
    ...overrides,
  };
}

describe("TestAccountService", () => {
  it("관리자만 임시 학생 계정을 만들고 이름 앞뒤 공백을 지운다", async () => {
    const repository = repo();
    const service = new TestAccountService(repository);
    await expect(service.create(student, "임시 학생")).rejects.toThrow("관리자만");
    await expect(service.create(admin, "   ")).rejects.toThrow("이름은");
    expect(await service.create(admin, " 임시 학생 ", now)).toBe("user-1");
    expect(repository.create).toHaveBeenCalledWith({ name: "임시 학생", actorId: "admin-1", now });
  });

  it("링크는 7일 기한으로 해시만 저장하고 원문은 돌려준다", async () => {
    const repository = repo();
    const service = new TestAccountService(repository, () => ({ token: "raw-token", tokenHash: "hash" }));
    const result = await service.issueLink(admin, "user-1", now);
    expect(result).toEqual({ token: "raw-token", expiresAt: new Date("2026-12-10T00:00:00Z") });
    expect(repository.issueLink).toHaveBeenCalledWith({ userId: "user-1", tokenHash: "hash", expiresAt: result.expiresAt, actorId: "admin-1", now });
  });

  it("임시 학생 계정이 아니면 링크를 내주지 않는다", async () => {
    const service = new TestAccountService(repo({ issueLink: vi.fn().mockResolvedValue("NOT_FOUND") }));
    await expect(service.issueLink(admin, "real-student")).rejects.toThrow("찾지 못했습니다");
    await expect(service.issueLink(student, "user-1")).rejects.toThrow("관리자만");
  });
});

describe("canSignInWithTestToken", () => {
  const ok = { expiresAt: new Date("2026-12-10T00:00:00Z"), revokedAt: null, user: { role: "STUDENT", accountStatus: "ACTIVE", isTestAccount: true } };

  it("살아 있는 링크와 활성 임시 학생이면 들여보낸다", () => {
    expect(canSignInWithTestToken(ok, now)).toBe(true);
  });

  it.each([
    ["없는 링크", null],
    ["만료", { ...ok, expiresAt: new Date("2026-12-02T00:00:00Z") }],
    ["회수", { ...ok, revokedAt: now }],
    ["실제 계정", { ...ok, user: { ...ok.user, isTestAccount: false } }],
    ["학생이 아님", { ...ok, user: { ...ok.user, role: "ADMIN" } }],
    ["정지", { ...ok, user: { ...ok.user, accountStatus: "DISABLED" } }],
  ])("%s 이면 막는다", (_, record) => {
    expect(canSignInWithTestToken(record, now)).toBe(false);
  });
});
