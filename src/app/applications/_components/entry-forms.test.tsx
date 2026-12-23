import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/applications/_actions/application-entry-actions", () => ({
  cancelApplicationAction: vi.fn(), inviteMemberAction: vi.fn(), removeMemberAction: vi.fn(), respondInviteAction: vi.fn(),
  saveMyPartAction: vi.fn(), saveTeamAnswersAction: vi.fn(), signApplicationAction: vi.fn(), startApplicationAction: vi.fn(),
}));

import { SignForm } from "@/app/applications/_components/entry-forms";

describe("SignForm", () => {
  beforeEach(() => {
    const context = { beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), clearRect: vi.fn(), setTransform: vi.fn() };
    HTMLCanvasElement.prototype.getContext = vi.fn(() => context) as unknown as HTMLCanvasElement["getContext"];
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => "data:image/png;base64,AAAA");
  });

  const consents = [
    { id: "c1", title: "개인정보 수집", body: "「{프로그램명}」 운영에 씁니다", required: true },
    { id: "c2", title: "홍보 활용", body: "선택", required: false },
  ];

  it("필수 동의와 서명이 있어야 제출 단추가 켜진다", () => {
    render(<SignForm entryId="e1" fingerprint={"a".repeat(64)} consents={consents} programName="AI 창업캠프" isLeader />);
    expect(screen.getByText("「AI 창업캠프」 운영에 씁니다")).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "서명하고 제출" });
    expect(submit).toBeDisabled();

    const pad = screen.getByRole("img", { name: "서명" });
    fireEvent.pointerDown(pad, { clientX: 1, clientY: 1 });
    fireEvent.pointerMove(pad, { clientX: 20, clientY: 20 });
    fireEvent.pointerUp(pad);
    expect(submit).toBeDisabled();

    fireEvent.click(screen.getAllByLabelText("동의하지 않음")[0]);
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getAllByLabelText("동의함")[0]);
    expect(submit).toBeEnabled();
  });
});
