import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentActor: vi.fn(),
  loadTeamReportWorkspace: vi.fn(),
  findTopic: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({ ...await importOriginal<typeof import("react")>(), cache: <T>(fn: T) => fn }));
vi.mock("@/modules/identity/infrastructure/current-actor", () => ({ getCurrentActor: mocks.getCurrentActor }));
vi.mock("@/app/_lib/team-workspace-data", () => ({ loadTeamReportWorkspace: mocks.loadTeamReportWorkspace }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: { topic: { findUnique: mocks.findTopic } } }));

import { loadShowcaseEditContext } from "@/app/_lib/showcase-edit-context";

const now = Date.now();
const workspace = (status: string, canContribute = true) => ({
  workspace: {
    id: "team-1",
    topicId: "topic-1",
    status,
    topicDescription: "설명",
    access: { canContribute },
    schedule: { executionStartsAt: new Date(now - 86_400_000), executionEndsAt: new Date(now + 86_400_000) },
  },
  reportWorkspace: { artifacts: [], showcaseIntro: "소개", thumbnailPath: null },
});

describe("loadShowcaseEditContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findTopic.mockResolvedValue({ serviceUrl: null });
  });

  it("작업 공간을 못 여는 사람은 null 이고 작업 공간을 읽지 않는다(404 가 나지 않게)", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u", role: "STUDENT" });
    await expect(loadShowcaseEditContext("topic-1", false)).resolves.toBeNull();
    expect(mocks.loadTeamReportWorkspace).not.toHaveBeenCalled();
  });

  it("심사위원과 로그인 안 한 사람은 null", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u", role: "ADVISOR" });
    await expect(loadShowcaseEditContext("topic-1", true)).resolves.toBeNull();
    mocks.getCurrentActor.mockResolvedValue(null);
    await expect(loadShowcaseEditContext("topic-1", true)).resolves.toBeNull();
    expect(mocks.loadTeamReportWorkspace).not.toHaveBeenCalled();
  });

  it("결과물 탭 규칙으로 고칠 수 없으면 null", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u", role: "STUDENT" });
    mocks.loadTeamReportWorkspace.mockResolvedValue(workspace("IN_PROGRESS", false));
    await expect(loadShowcaseEditContext("topic-1", true)).resolves.toBeNull();
  });

  it("고칠 수 있으면 편집 값을 돌려준다", async () => {
    mocks.getCurrentActor.mockResolvedValue({ id: "u", role: "ADMIN" });
    mocks.loadTeamReportWorkspace.mockResolvedValue(workspace("COMPLETED"));
    await expect(loadShowcaseEditContext("topic-1", true)).resolves.toMatchObject({ teamId: "team-1", intro: "소개", firstUpload: false });
  });
});
