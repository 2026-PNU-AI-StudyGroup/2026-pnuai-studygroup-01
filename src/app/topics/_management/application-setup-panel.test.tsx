import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/topics/_management/application-form-actions", () => ({
  saveApplicationSetupAction: vi.fn(async () => ({ status: "idle", message: "" })),
  loadProgramApplicationDefinitionAction: vi.fn(async () => null),
}));

import { ApplicationSetupPanel } from "@/app/topics/_management/application-setup-panel";

const props = { programId: "9e000000-0000-4000-8000-000000000001", enabled: false, endsAt: null, mode: "BOTH" as const, teamMin: null, teamMax: null, otherPrograms: [] };

describe("ApplicationSetupPanel", () => {
  it("창업캠프 기본을 불러오면 항목 8개와 동의 3개가 숨은 값에 들어간다", () => {
    const { container } = render(<ApplicationSetupPanel {...props} definition={{ fields: [], consents: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "창업캠프 기본 양식 불러오기" }));
    const hidden = container.querySelector<HTMLInputElement>('input[name="definition"]')!;
    const saved = JSON.parse(hidden.value);
    expect(saved.fields).toHaveLength(8);
    expect(saved.consents).toHaveLength(3);
    expect(screen.getByText("창업 아이디어 요약")).toBeInTheDocument();
  });

  it("항목 줄의 연필로 그 자리에서 고친다", () => {
    const { container } = render(<ApplicationSetupPanel {...props} definition={{ fields: [{ id: "a", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true }], consents: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "아이템명 고치기" }));
    fireEvent.change(screen.getByRole("textbox", { name: "질문" }), { target: { value: "서비스 이름" } });
    fireEvent.click(screen.getByRole("button", { name: "완료" }));
    expect(screen.getByText("서비스 이름")).toBeInTheDocument();
    expect(JSON.parse(container.querySelector<HTMLInputElement>('input[name="definition"]')!.value).fields[0].label).toBe("서비스 이름");
  });
});
