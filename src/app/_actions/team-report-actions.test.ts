import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  setShowcaseIntro: vi.fn(),
  setServiceUrl: vi.fn(),
  saveVideo: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({
  getCurrentOperationalActor: vi.fn(async () => ({ id: "student-1", role: "STUDENT" })),
}));
vi.mock("@/modules/report/application/manage-reports", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/report/application/manage-reports")>();
  return {
    ...original,
    ArtifactManagementService: class {
      setShowcaseIntro = mocks.setShowcaseIntro;
      setServiceUrl = mocks.setServiceUrl;
    },
    ShowcaseVideoService: class {
      save = mocks.saveVideo;
    },
  };
});

import { saveShowcaseBasicsAction } from "@/app/_actions/team-report-actions";

function form(values: Record<string, string>) {
  const data = new FormData();
  data.set("teamId", "11111111-1111-4111-8111-111111111111");
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("saveShowcaseBasicsAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("영상 링크가 잘못되면 소개 글도 저장하지 않는다", async () => {
    const result = await saveShowcaseBasicsAction(form({ intro: "소개", externalUrl: "https://example.com/video" }));

    expect(result.status).toBe("error");
    expect(mocks.setShowcaseIntro).not.toHaveBeenCalled();
    expect(mocks.saveVideo).not.toHaveBeenCalled();
  });

  it("서비스 링크가 잘못되면 소개 글도 저장하지 않는다", async () => {
    const result = await saveShowcaseBasicsAction(form({ intro: "소개", serviceUrl: "javascript:alert(1)" }));

    expect(result.status).toBe("error");
    expect(mocks.setShowcaseIntro).not.toHaveBeenCalled();
  });

  it("입력이 맞으면 모두 저장한다", async () => {
    const result = await saveShowcaseBasicsAction(form({ intro: "소개", externalUrl: "https://youtu.be/dQw4w9WgXcQ" }));

    expect(result.status).toBe("success");
    expect(mocks.setShowcaseIntro).toHaveBeenCalledOnce();
    expect(mocks.saveVideo).toHaveBeenCalledOnce();
  });
});
