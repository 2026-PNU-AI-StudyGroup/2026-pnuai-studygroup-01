import { describe, expect, it, vi } from "vitest";
import { activeResponsibilityTopicCount } from "@/modules/identity/infrastructure/professor-access-lookup";

function fakeClient(role: string, allowlisted: boolean) {
  return {
    user: { findUnique: vi.fn(async () => ({ role, email: "dual@pusan.ac.kr" })) },
    professorAllowlist: { count: vi.fn(async () => (allowlisted ? 1 : 0)) },
    topic: { count: vi.fn(async () => 3) },
  };
}

describe("activeResponsibilityTopicCount", () => {
  it("교수는 담당 주제 전부를 센다", async () => {
    const client = fakeClient("PROFESSOR", false);
    await expect(activeResponsibilityTopicCount(client as never, { id: "p", role: "PROFESSOR" })).resolves.toBe(3);
    expect(client.topic.count).toHaveBeenCalledWith({ where: { managerId: "p", status: "ACTIVE" } });
  });

  it("교수 권한 관리자는 직접 맡은 주제만 센다", async () => {
    const client = fakeClient("ADMIN", true);
    await expect(activeResponsibilityTopicCount(client as never, { id: "a", role: "ADMIN" })).resolves.toBe(3);
    const where = (client.topic.count.mock.calls[0] as unknown as [{ where: { managerId: string; OR: unknown[] } }])[0].where;
    expect(where.managerId).toBe("a");
    expect(where.OR).toHaveLength(2);
  });

  it("교수 권한 없는 관리자는 0이다", async () => {
    const client = fakeClient("ADMIN", false);
    await expect(activeResponsibilityTopicCount(client as never, { id: "a", role: "ADMIN" })).resolves.toBe(0);
    expect(client.topic.count).not.toHaveBeenCalled();
  });
});
