import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const previewGithubShowcaseAction = vi.fn();
const applyGithubShowcaseAction = vi.fn();
const saveShowcaseBasicsAction = vi.fn();
const push = vi.fn();
const calls: string[] = [];

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/app/projects/[projectId]/_actions/team-report-actions", () => ({
  registerArtifactAction: vi.fn(),
  saveShowcaseBasicsAction: (...args: unknown[]) => saveShowcaseBasicsAction(...args),
}));
vi.mock("@/app/projects/[projectId]/_actions/github-showcase-actions", () => ({
  previewGithubShowcaseAction: (...args: unknown[]) => previewGithubShowcaseAction(...args),
  applyGithubShowcaseAction: (...args: unknown[]) => applyGithubShowcaseAction(...args),
}));

import { GithubShowcaseImport } from "@/app/projects/[projectId]/_components/github-showcase-import";
import { ShowcaseSaveAllBar } from "@/app/projects/[projectId]/_components/showcase-save-all-bar";

const teamId = "11111111-1111-4111-8111-111111111111";

describe("ShowcaseSaveAllBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
    previewGithubShowcaseAction.mockResolvedValue({
      status: "preview",
      preview: { repoUrl: "https://github.com/alice/agent", title: "일정 비서", intro: "메일을 읽습니다.", imageUrls: [], youtubeUrl: null, hasThumbnail: false, hasVideo: false, hasSourceCode: false },
    });
    saveShowcaseBasicsAction.mockImplementation(async () => { calls.push("basics"); return { status: "success", message: "" }; });
    applyGithubShowcaseAction.mockImplementation(async () => { calls.push("github"); return { status: "success", message: "소개 글을 저장했습니다." }; });
  });

  it("고친 칸과 불러와 두고 저장하지 않은 README 를 한 번에 저장하고 방문자 화면으로 간다", async () => {
    render(<><ShowcaseSaveAllBar teamId={teamId} topicId="topic-1" /><form data-showcase-form=""><input name="intro" defaultValue="고친 소개" /></form><GithubShowcaseImport teamId={teamId} defaultRepoUrl="https://github.com/alice/agent" /></>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "방문자 화면" })); });

    expect(calls).toEqual(["basics", "github"]);
    expect(applyGithubShowcaseAction).toHaveBeenCalledWith(expect.objectContaining({ intro: "메일을 읽습니다." }));
    expect(push).toHaveBeenCalledWith("/topics/topic-1?view=public");
  });

  it("README 저장이 실패하면 방문자 화면으로 가지 않고 이유를 보인다", async () => {
    applyGithubShowcaseAction.mockResolvedValue({ status: "error", message: "README 를 다시 읽지 못했어요." });
    render(<><ShowcaseSaveAllBar teamId={teamId} topicId="topic-1" /><GithubShowcaseImport teamId={teamId} defaultRepoUrl="https://github.com/alice/agent" /></>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "방문자 화면" })); });

    expect(push).not.toHaveBeenCalled();
    expect(screen.getAllByText("README 를 다시 읽지 못했어요.").length).toBeGreaterThan(0);
  });

  it("고친 것이 없으면 저장하지 않고 방문자 화면으로 간다", async () => {
    render(<><ShowcaseSaveAllBar teamId={teamId} topicId="topic-1" /><form><input name="intro" defaultValue="그대로인 소개" /></form></>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "방문자 화면" })); });
    expect(calls).toEqual([]);
    expect(push).toHaveBeenCalledWith("/topics/topic-1?view=public");
  });
});
