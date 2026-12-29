import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(async () => "program-new"),
  updateInstantPublish: vi.fn(),
  updateRequireGithubRepo: vi.fn(),
  updateAiAccess: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(`REDIRECT ${path}`); }),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/identity/infrastructure/operational-actor", () => ({ getCurrentOperationalActor: async () => ({ id: "admin-1", role: "ADMIN" }) }));
vi.mock("@/modules/project-program/application/manage-project-programs", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ProjectProgramService: class {
    create = mocks.create;
    updateInstantPublish = mocks.updateInstantPublish;
    updateRequireGithubRepo = mocks.updateRequireGithubRepo;
    updateAiAccess = mocks.updateAiAccess;
  },
}));

import { createProgramAction } from "@/app/topics/_management/program-actions";
import { PROGRAM_ICON_KEYS } from "@/modules/project-program/domain/program-icon";

function programForm(extra: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "점검", category: "해커톤", divisionNames: "", icon: PROGRAM_ICON_KEYS[0], visibility: "PRIVATE",
    advisorEnabled: "false", studentProjectCreationEnabled: "true", projectTeamMinSize: "1", projectTeamMaxSize: "4",
    startsAt: "2026-12-11T09:00", endsAt: "2027-02-28T18:00",
    projectRegistrationStartsAt: "2026-12-11T09:00", projectRegistrationEndsAt: "2026-12-31T18:00",
    executionStartsAt: "2027-01-01T09:00", executionEndsAt: "2027-02-20T18:00",
    rubricDefinitions: "[]", reportDefinitions: "[]",
    ...extra,
  })) form.set(key, value);
  return form;
}

describe("createProgramAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("만들 때 고른 바로 올리기, GitHub 필수, AI 연결을 관리 화면과 같은 저장 경로로 켠다", async () => {
    await expect(createProgramAction({ status: "idle", message: "" }, programForm({ instantPublish: "true", requireGithub: "true", aiAccess: "true" }))).rejects.toThrow("REDIRECT");

    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.updateInstantPublish).toHaveBeenCalledWith(expect.anything(), "program-new", true);
    expect(mocks.updateRequireGithubRepo).toHaveBeenCalledWith(expect.anything(), "program-new", true);
    expect(mocks.updateAiAccess).toHaveBeenCalledWith(expect.anything(), "program-new", true);
  });

  it("고르지 않으면 기본값(모두 끔) 그대로 두고, 관계자 등록 방식이면 바로 올리기를 켜지 않는다", async () => {
    await expect(createProgramAction({ status: "idle", message: "" }, programForm({}))).rejects.toThrow("REDIRECT");
    expect(mocks.updateInstantPublish).not.toHaveBeenCalled();
    expect(mocks.updateRequireGithubRepo).not.toHaveBeenCalled();
    expect(mocks.updateAiAccess).not.toHaveBeenCalled();

    await expect(createProgramAction({ status: "idle", message: "" }, programForm({
      studentProjectCreationEnabled: "false", instantPublish: "true",
      recruitmentStartsAt: "2026-12-11T09:00", recruitmentEndsAt: "2026-12-31T18:00",
    }))).rejects.toThrow("REDIRECT");
    expect(mocks.updateInstantPublish).not.toHaveBeenCalled();
  });
});
