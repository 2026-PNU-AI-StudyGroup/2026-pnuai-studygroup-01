import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const previewGithubShowcaseAction = vi.fn();
const applyGithubShowcaseAction = vi.fn();
const refresh = vi.fn();
const registerArtifactAction = vi.fn();

vi.mock("@/app/projects/[projectId]/_actions/team-report-actions", () => ({
  registerArtifactAction: (...args: unknown[]) => registerArtifactAction(...args),
}));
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

  it("repository를 읽어 미리 보여 주고 고른 대로 저장한다", async () => {
    render(<GithubShowcaseImport teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });

    expect(previewGithubShowcaseAction).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", "https://github.com/alice/agent");
    expect(screen.getByText("메일을 읽고 일정을 잡습니다.")).toBeInTheDocument();

    // 두 번째 사진은 갤러리에서 뺀다.
    fireEvent.click(screen.getAllByLabelText("갤러리에 넣기")[1]!);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "저장" })); });

    expect(applyGithubShowcaseAction).toHaveBeenCalledWith({
      teamId: "11111111-1111-4111-8111-111111111111",
      repoUrl: "https://github.com/alice/agent",
      intro: "메일을 읽고 일정을 잡습니다.",
      thumbnailIndex: 0,
      galleryIndexes: [0],
      useVideo: true,
      addSourceCode: true,
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByText("소개 글, 대표 이미지, 사진 2장을 저장했습니다.")).toBeInTheDocument();
  });

  it("주소 칸에서 Enter 를 누르면 불러온다", async () => {
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.keyDown(screen.getByRole("textbox", { name: "GitHub repository 주소" }), { key: "Enter" }); });
    expect(previewGithubShowcaseAction).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", "https://github.com/alice/agent");
  });

  it("불러온 소개 글을 저장 전에 미리 본다", async () => {
    render(<GithubShowcaseImport teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });

    // 처음에는 그려진 모양으로 보인다.
    expect(screen.queryByRole("textbox", { name: "가져올 소개 글" })).not.toBeInTheDocument();
    expect(screen.getByText("메일을 읽고 일정을 잡습니다.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "직접 고치기" }));
    expect(screen.getByRole("textbox", { name: "가져올 소개 글" })).toHaveValue("메일을 읽고 일정을 잡습니다.");
    fireEvent.click(screen.getByRole("button", { name: "미리보기" }));
    expect(screen.queryByRole("textbox", { name: "가져올 소개 글" })).not.toBeInTheDocument();
  });

  it("README 를 못 읽으면 이유를 보여 준다", async () => {
    previewGithubShowcaseAction.mockResolvedValue({ status: "error", message: "README 가 없어요. 칸을 직접 채워 주세요." });
    render(<GithubShowcaseImport teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "가져오기" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("README 가 없어요.");
  });

  it("시작 단계는 링크 한 칸과 안내만 보인다", () => {
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" />);
    expect(screen.getByText("프로젝트 결과물 올리기")).toBeInTheDocument();
    expect(screen.getByText("README 에서 소개, 사진, 영상을 채웁니다. README 가 없어도 됩니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "불러오기" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "README 양식 받기" })).toHaveAttribute("href", "/templates/README.md");
    expect(screen.queryByRole("button", { name: "repository가 없어요" })).not.toBeInTheDocument();
  });

  it("README 가 없으면 repository 링크만 소스 코드로 저장하고 넘어간다", async () => {
    previewGithubShowcaseAction.mockResolvedValue({ status: "error", message: "README 가 없어요. 칸을 직접 채워 주세요.", reason: "NO_README" });
    registerArtifactAction.mockResolvedValue({ status: "success", message: "결과물을 등록했습니다." });
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" />);
    fireEvent.change(screen.getByRole("textbox", { name: "GitHub repository 주소" }), { target: { value: " https://github.com/alice/agent " } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "불러오기" })); });
    expect(screen.getByText("README 가 없습니다. repository 링크만 저장하고 직접 채울 수 있습니다.")).toBeInTheDocument();

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "링크 저장하고 계속" })); });
    const data = registerArtifactAction.mock.calls[0]![0] as FormData;
    expect(Object.fromEntries(data)).toEqual({
      teamId: "11111111-1111-4111-8111-111111111111",
      type: "SOURCE_CODE",
      title: "소스 코드",
      externalUrl: "https://github.com/alice/agent",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("링크 저장이 실패하면 이유를 보인다", async () => {
    previewGithubShowcaseAction.mockResolvedValue({ status: "error", message: "README 가 없어요.", reason: "NO_README" });
    registerArtifactAction.mockResolvedValue({ status: "error", message: "결과물 입력을 확인해 주세요." });
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "불러오기" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "링크 저장하고 계속" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("결과물 입력을 확인해 주세요.");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("탈출구가 있으면 repository가 없어요 단추로 넘어간다", () => {
    const onSkip = vi.fn();
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" onSkip={onSkip} />);
    fireEvent.click(screen.getByRole("button", { name: "repository가 없어요" }));
    expect(onSkip).toHaveBeenCalled();
  });

  it("비공개거나 못 찾은 repository도 링크만 저장하고 넘어갈 수 있다", async () => {
    previewGithubShowcaseAction.mockResolvedValue({ status: "error", message: "repository를 찾지 못했어요.", reason: "NOT_FOUND" });
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/secret" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "불러오기" })); });
    expect(screen.getByText("repository를 읽지 못했습니다. 비공개 repository라면 링크만 저장하고 직접 채울 수 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "링크 저장하고 계속" })).toBeInTheDocument();
  });

  it("확인한 뒤 주소를 고치면 링크 저장 단추가 사라진다", async () => {
    previewGithubShowcaseAction.mockResolvedValue({ status: "error", message: "README 가 없어요.", reason: "NO_README" });
    render(<GithubShowcaseImport variant="start" teamId="11111111-1111-4111-8111-111111111111" defaultRepoUrl="https://github.com/alice/agent" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "불러오기" })); });
    fireEvent.change(screen.getByRole("textbox", { name: "GitHub repository 주소" }), { target: { value: "https://gitlab.com/alice/agent" } });
    expect(screen.queryByRole("button", { name: "링크 저장하고 계속" })).not.toBeInTheDocument();
  });
});

