import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCurrentActor: vi.fn(), loadSignature: vi.fn() }));
vi.mock("@/modules/identity/infrastructure/current-actor", () => ({ getCurrentActor: mocks.getCurrentActor }));
vi.mock("@/modules/program-application/infrastructure/prisma-application-entries", () => ({ loadSignature: mocks.loadSignature }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));

import { GET } from "@/app/api/program-applications/entries/[entryId]/signatures/[userId]/route";

const call = () => GET(new Request("http://localhost/x"), { params: Promise.resolve({ entryId: "e1", userId: "u1" }) });

describe("서명 그림 라우트", () => {
  beforeEach(() => vi.clearAllMocks());

  it("로그인 안 하면 401", async () => {
    mocks.getCurrentActor.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expect(mocks.loadSignature).not.toHaveBeenCalled();
  });

  it("볼 수 없으면 404, 볼 수 있으면 inline PNG", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "other", role: "STUDENT" });
    mocks.loadSignature.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
    expect(mocks.loadSignature).toHaveBeenCalledWith({}, { userId: "other", isAdmin: false }, "e1", "u1");

    mocks.getCurrentActor.mockResolvedValue({ id: "admin", role: "ADMIN" });
    mocks.loadSignature.mockResolvedValue(new Uint8Array([137, 80, 78, 71]));
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(mocks.loadSignature).toHaveBeenLastCalledWith({}, { userId: "admin", isAdmin: true }, "e1", "u1");
  });
});
