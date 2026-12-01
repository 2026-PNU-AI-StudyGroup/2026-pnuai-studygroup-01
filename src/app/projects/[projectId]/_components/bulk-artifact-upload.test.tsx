import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const registerShowcaseImageAction = vi.fn();
const setTeamThumbnailAction = vi.fn();
const registerArtifactAction = vi.fn();
const uploadTeamFile = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/projects/[projectId]/_actions/team-report-actions", () => ({
  registerShowcaseImageAction: (data: FormData) => registerShowcaseImageAction(data),
  setTeamThumbnailAction: (data: FormData) => setTeamThumbnailAction(data),
  registerArtifactAction: (data: FormData) => registerArtifactAction(data),
}));
vi.mock("@/app/projects/[projectId]/_lib/report-form-shared", () => ({
  uploadTeamFile: (...args: unknown[]) => uploadTeamFile(...args),
  isUploadAbortError: () => false,
  uploadFailureMessage: "업로드에 실패했습니다.",
}));
vi.mock("@/app/projects/[projectId]/_lib/showcase-image-optimization", () => ({ optimizeShowcaseImage: async (file: File) => file }));

import { BulkArtifactUpload, uploadButtonLabel } from "@/app/projects/[projectId]/_components/bulk-artifact-upload";

const ok = { status: "success" as const, message: "" };
const file = (name: string, type: string) => new File(["x"], name, { type });

function pick(files: File[]) {
  const input = screen.getByLabelText("올릴 파일 고르기") as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
}

describe("BulkArtifactUpload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let n = 0;
    uploadTeamFile.mockImplementation(async () => `upload-${++n}`);
    registerShowcaseImageAction.mockResolvedValue(ok);
    setTeamThumbnailAction.mockResolvedValue(ok);
    registerArtifactAction.mockResolvedValue(ok);
  });

  it("사진과 문서를 섞어 올리면 각자 맞는 곳에 등록하고 대표 이미지도 건다", async () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail={false} />);
    pick([file("화면.png", "image/png"), file("발표.pdf", "application/pdf")]);

    // 사진은 카드(빼기 단추로 찾는다), 문서는 제목을 고칠 수 있는 줄이다.
    expect(screen.getByRole("button", { name: "화면 빼기" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("발표")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "대표 이미지" })).toBeChecked();

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "사진 1장, 자료 1개 올리기" })); });

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(registerShowcaseImageAction).toHaveBeenCalledTimes(1);
    expect(registerShowcaseImageAction.mock.calls[0]![0].get("title")).toBe("화면");
    expect(setTeamThumbnailAction).toHaveBeenCalledTimes(1);
    expect(registerArtifactAction).toHaveBeenCalledTimes(1);
    expect(registerArtifactAction.mock.calls[0]![0].get("type")).toBe("OTHER");
    expect(registerArtifactAction.mock.calls[0]![0].get("title")).toBe("발표");
  });

  it("대표 이미지가 이미 있으면 기본으로 바꾸지 않는다", async () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail />);
    pick([file("화면.png", "image/png")]);
    expect(screen.getByRole("checkbox", { name: "대표 이미지" })).not.toBeChecked();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "사진 1장 올리기" })); });
    await waitFor(() => expect(registerShowcaseImageAction).toHaveBeenCalled());
    expect(setTeamThumbnailAction).not.toHaveBeenCalled();
  });

  it("하나가 실패해도 나머지를 올리고 실패한 줄만 남긴다", async () => {
    registerShowcaseImageAction
      .mockResolvedValueOnce({ status: "error", message: "이미지 정보를 확인해 주세요." })
      .mockResolvedValue(ok);
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail />);
    pick([file("실패.png", "image/png"), file("성공.png", "image/png")]);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "사진 2장 올리기" })); });

    await waitFor(() => expect(registerShowcaseImageAction).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "실패 빼기" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "성공 빼기" })).not.toBeInTheDocument();
    expect(screen.getByText("이미지 정보를 확인해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 올리기" })).toBeInTheDocument();
  });

  it("올릴 수 없는 형식은 목록에 넣지 않고 알린다", () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail />);
    pick([file("메모.hwp", "")]);
    expect(screen.getByText("메모.hwp: 올릴 수 없는 형식입니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /올리기$/ })).not.toBeInTheDocument();
  });

  it("올리기 단추에 사진과 자료 수를 적는다", () => {
    expect(uploadButtonLabel(3, 1)).toBe("사진 3장, 자료 1개 올리기");
    expect(uploadButtonLabel(0, 2)).toBe("자료 2개 올리기");
  });

  it("대표 이미지는 한 장만 체크된다", () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail={false} />);
    pick([file("가.png", "image/png"), file("나.png", "image/png")]);
    const [first, second] = screen.getAllByRole("checkbox", { name: "대표 이미지" });
    expect(first).toBeChecked();
    fireEvent.click(second!);
    expect(first).not.toBeChecked();
    expect(second).toBeChecked();
    fireEvent.click(second!);
    expect(second).not.toBeChecked();
  });
});
