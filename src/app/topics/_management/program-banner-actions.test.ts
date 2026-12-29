import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), setBanner: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({ getCurrentOperationalActor: mocks.actor }));
vi.mock("@/modules/project-program/infrastructure/prisma-program-banner", () => ({ setProgramBanner: mocks.setBanner }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));

import { saveProgramBannerAction } from "./program-banner-actions";

const programId = "11111111-1111-4111-8111-111111111111";
const uploadId = "22222222-2222-4222-8222-222222222222";
const idle = { status: "idle" } as never;
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

describe("saveProgramBannerAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.setBanner.mockResolvedValue(true);
  });

  it.each(["STUDENT", "PROFESSOR"])("%s 는 바꿀 수 없다", async (role) => {
    mocks.actor.mockResolvedValue({ id: "u1", role });
    const result = await saveProgramBannerAction(idle, form({ programId, bannerUploadId: uploadId }));
    expect(result.status).toBe("error");
    expect(mocks.setBanner).not.toHaveBeenCalled();
  });

  it("빈 입력은 오류", async () => {
    mocks.actor.mockResolvedValue({ id: "admin1", role: "ADMIN" });
    const result = await saveProgramBannerAction(idle, form({ programId, bannerUploadId: "" }));
    expect(result.status).toBe("error");
    expect(mocks.setBanner).not.toHaveBeenCalled();
  });

  it("remove 는 fileId null 로 부른다", async () => {
    mocks.actor.mockResolvedValue({ id: "admin1", role: "ADMIN" });
    const result = await saveProgramBannerAction(idle, form({ programId, remove: "true" }));
    expect(result.status).toBe("success");
    expect(mocks.setBanner).toHaveBeenCalledWith({}, programId, { fileId: null, ownerId: "admin1" });
  });

  it("올린 파일 id 를 관리자 id 와 함께 넘긴다", async () => {
    mocks.actor.mockResolvedValue({ id: "admin1", role: "ADMIN" });
    const result = await saveProgramBannerAction(idle, form({ programId, bannerUploadId: uploadId }));
    expect(result.status).toBe("success");
    expect(mocks.setBanner).toHaveBeenCalledWith({}, programId, { fileId: uploadId, ownerId: "admin1" });
  });
});
