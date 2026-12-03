import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/projects/[projectId]/_actions/github-showcase-actions", () => ({
  previewGithubShowcaseAction: vi.fn(),
  applyGithubShowcaseAction: vi.fn(),
}));
vi.mock("@/app/projects/[projectId]/_actions/team-report-actions", () => ({ registerArtifactAction: vi.fn() }));

import { FirstUploadGate } from "@/app/projects/[projectId]/_components/first-upload-gate";

describe("FirstUploadGate", () => {
  it("repository가 없어요를 누르면 편집 화면을 보인다", () => {
    render(<FirstUploadGate show teamId="11111111-1111-4111-8111-111111111111" allowSkip><p>편집 화면</p></FirstUploadGate>);
    expect(screen.queryByText("편집 화면")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "repository가 없어요" }));
    expect(screen.getByText("편집 화면")).toBeInTheDocument();
  });

  it("repository 필수면 탈출구가 없다", () => {
    render(<FirstUploadGate show teamId="11111111-1111-4111-8111-111111111111" allowSkip={false}><p>편집 화면</p></FirstUploadGate>);
    expect(screen.queryByRole("button", { name: "repository가 없어요" })).not.toBeInTheDocument();
    expect(screen.queryByText("편집 화면")).not.toBeInTheDocument();
  });

  it("처음 상태가 아니면 바로 편집 화면이다", () => {
    render(<FirstUploadGate show={false} teamId="11111111-1111-4111-8111-111111111111" allowSkip={false}><p>편집 화면</p></FirstUploadGate>);
    expect(screen.getByText("편집 화면")).toBeInTheDocument();
  });
});

