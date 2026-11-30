import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const previewGithubShowcaseAction = vi.fn();
const applyGithubShowcaseAction = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/projects/[projectId]/_actions/github-showcase-actions", () => ({
  previewGithubShowcaseAction: (...args: unknown[]) => previewGithubShowcaseAction(...args),
  applyGithubShowcaseAction: (...args: unknown[]) => applyGithubShowcaseAction(...args),
}));

import { GithubShowcaseImport, defaultSelection } from "@/app/projects/[projectId]/_components/github-showcase-import";

const preview = {
  repoUrl: "https://github.com/alice/agent",
  title: "일정 비서",
  intro: "메일을 읽고 일정을 잡습니다.",
  imageUrls: ["https://raw.githubusercontent.com/alice/agent/main/a.png", "https://raw.githubusercontent.com/alice/agent/main/b.png"],
  youtubeUrl: "https://youtu.be/Uou5iwWqTDA",
  hasThumbnail: false,
  hasVideo: false,
  hasSourceCode: false,
};

describe("defaultSelection", () => {
  it("빈 칸만 채우도록 고른다", () => {
    expect(defaultSelection(preview)).toEqual({
      useIntro: true,
      intro: preview.intro,
      thumbnailUrl: preview.imageUrls[0],
      gallery: preview.imageUrls,
      useVideo: true,
      addSourceCode: true,
    });
  });

  it("이미 있는 대표 이미지, 영상, 소스 코드는 기본으로 건드리지 않는다", () => {
    const selection = defaultSelection({ ...preview, hasThumbnail: true, hasVideo: true, hasSourceCode: true });
    expect(selection.thumbnailUrl).toBeNull();
    expect(selection.useVideo).toBe(false);
    expect(selection.addSourceCode).toBe(false);
  });
});

describe("GithubShowcaseImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    previewGithubShowcaseAction.mockResolvedValue({ status: "success", preview });
    applyGithubShowcaseAction.mockResolvedValue({ status: "success", message: "소개 글, 대표 이미지, 사진 2장을 저장했습니다." });
  });

  it("레포를 읽어 미리 보여 주고 고른 대로 저장한다", async () => {
    render(<GithubShowcaseImport teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });

    expect(previewGithubShowcaseAction).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", "https://github.com/alice/agent");
    expect(screen.getByDisplayValue("메일을 읽고 일정을 잡습니다.")).toBeInTheDocument();

    // 두 번째 사진은 갤러리에서 뺀다.
    fireEvent.click(screen.getAllByLabelText("갤러리에 넣기")[1]!);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "저장" })); });

    expect(applyGithubShowcaseAction).toHaveBeenCalledWith({
      teamId: "11111111-1111-4111-8111-111111111111",
      repoUrl: "https://github.com/alice/agent",
      intro: "메일을 읽고 일정을 잡습니다.",
      thumbnailUrl: preview.imageUrls[0],
      galleryUrls: [preview.imageUrls[0]],
      youtubeUrl: "https://youtu.be/Uou5iwWqTDA",
      addSourceCode: true,
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByText("소개 글, 대표 이미지, 사진 2장을 저장했습니다.")).toBeInTheDocument();
  });

  it("README 를 못 읽으면 이유를 보여 준다", async () => {
    previewGithubShowcaseAction.mockResolvedValue({ status: "error", message: "README 가 없어요. 칸을 직접 채워 주세요." });
    render(<GithubShowcaseImport teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("README 가 없어요.");
  });
});
