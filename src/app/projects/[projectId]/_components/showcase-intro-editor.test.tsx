import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/projects/[projectId]/_actions/team-report-actions", () => ({ saveShowcaseIntroAction: vi.fn() }));

import { ShowcaseIntroEditor } from "@/app/projects/[projectId]/_components/showcase-intro-editor";

const teamId = "11111111-1111-4111-8111-111111111111";

describe("ShowcaseIntroEditor", () => {
  it("다른 곳에서 소개 글이 저장되면 칸을 그 글로 바꾼다", () => {
    const { rerender } = render(<ShowcaseIntroEditor teamId={teamId} intro="" canManage />);
    rerender(<ShowcaseIntroEditor teamId={teamId} intro="README 소개" canManage />);
    expect(screen.getByRole("textbox")).toHaveValue("README 소개");
  });

  it("글을 고쳤을 때만 방문자 화면 전환이 저장할 폼으로 표시한다", () => {
    const { container } = render(<ShowcaseIntroEditor teamId={teamId} intro="처음 글" canManage />);
    expect(container.querySelector("form[data-showcase-form]")).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "고친 글" } });
    expect(container.querySelector("form[data-showcase-form]")).not.toBeNull();
  });

  it("저장된 글이 그대로면 쓰던 내용을 지우지 않는다", () => {
    const { rerender } = render(<ShowcaseIntroEditor teamId={teamId} intro="처음 글" canManage />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "고치는 중" } });
    rerender(<ShowcaseIntroEditor teamId={teamId} intro="처음 글" canManage />);
    expect(screen.getByRole("textbox")).toHaveValue("고치는 중");
  });
});
