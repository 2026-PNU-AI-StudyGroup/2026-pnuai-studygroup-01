import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/topics/_management/application-form-actions", () => ({
  saveApplicationQuestionsAction: vi.fn(async () => ({ status: "idle", message: "" })),
  loadProgramApplicationDefinitionAction: vi.fn(async () => null),
  uploadApplicationImageAction: vi.fn(async () => ({ ok: false, message: "" })),
}));

import { ApplicationFormEditor } from "@/app/topics/_management/application-form-editor";

const base = { programId: "9e000000-0000-4000-8000-000000000001", programName: "AI 창업캠프", otherPrograms: [] };
const saved = (container: HTMLElement) => JSON.parse(container.querySelector<HTMLInputElement>('input[name="definition"]')!.value);

describe("ApplicationFormEditor", () => {
  it("질문이 없으면 템플릿을 고르고, 고르면 저장 막대가 뜬다", () => {
    const { container } = render(<ApplicationFormEditor {...base} definition={{ fields: [], consents: [] }} />);
    expect(screen.getByText("새 신청서 만들기")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "창업캠프 기본 양식" }));
    expect(saved(container).fields).toHaveLength(8);
    expect(saved(container).consents).toHaveLength(3);
    expect(screen.getByText("저장하지 않은 변경사항이 있습니다")).toBeInTheDocument();
  });

  it("도구 막대로 질문·섹션을 넣고, 카드를 눌러 그 자리에서 고친다", () => {
    const { container } = render(<ApplicationFormEditor {...base} definition={{ fields: [{ id: "a", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true }], consents: [] }} />);
    expect(screen.queryByText("저장하지 않은 변경사항이 있습니다")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("아이템명"));
    fireEvent.change(screen.getByRole("textbox", { name: "질문" }), { target: { value: "서비스 이름" } });
    expect(saved(container).fields[0].label).toBe("서비스 이름");

    fireEvent.click(screen.getAllByRole("button", { name: "섹션 추가" })[0]);
    expect(saved(container).fields.map(({ type }: { type: string }) => type)).toEqual(["SHORT_TEXT", "SECTION"]);
    expect(screen.getByText("섹션 2/3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "변경 취소" }));
    expect(saved(container).fields).toHaveLength(1);
    expect(saved(container).fields[0].label).toBe("아이템명");
  });
});
