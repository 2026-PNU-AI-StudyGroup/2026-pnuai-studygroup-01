import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/topics/_management/program-actions", () => ({}));
vi.mock("@/app/topics/_management/program-banner-actions", () => ({ saveProgramBannerAction: vi.fn() }));

import { ProgramBannerForm } from "@/app/topics/_management/program-banner-form";

const programId = "40000000-0000-4000-8000-000000000001";

describe("ProgramBannerForm", () => {
  it("배너가 없으면 칸과 안내만 보인다", () => {
    render(<ProgramBannerForm programId={programId} bannerFileId={null} />);
    expect(screen.getByLabelText("배너 이미지")).toBeTruthy();
    expect(screen.getByText("PNG, JPEG, WebP 5MB까지 · 2:1 권장")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "배너 지우기" })).toBeNull();
  });

  it("배너가 있으면 미리보기와 지우기 단추가 보인다", () => {
    const { container } = render(<ProgramBannerForm programId={programId} bannerFileId="file-1" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/api/files/file-1");
    expect(screen.getByRole("button", { name: "배너 지우기" })).toBeTruthy();
  });

  it("5MB 를 넘으면 올리지 않고 알린다", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<ProgramBannerForm programId={programId} bannerFileId={null} />);
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "b.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("배너 이미지"), { target: { files: [big] } });
    fireEvent.click(screen.getByRole("button", { name: "배너 저장" }));
    expect((await screen.findByRole("alert")).textContent).toBe("배너는 5MB까지 올릴 수 있습니다.");
    await waitFor(() => expect(fetchSpy).not.toHaveBeenCalled());
  });
});
