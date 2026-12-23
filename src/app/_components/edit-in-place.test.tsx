import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EditInPlace } from "@/app/_components/edit-in-place";
import { pendingShowcaseSave, setPendingShowcaseSave } from "@/app/_lib/pending-showcase-save";

describe("EditInPlace", () => {
  it("연필을 누르면 그 자리에서 창이 열린다", () => {
    render(<EditInPlace label="소개 글 고치기" version="a"><p>편집 칸</p></EditInPlace>);

    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(dialog).not.toHaveAttribute("open");
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText("편집 칸")).toBeInTheDocument();
  });

  it("저장으로 내용이 바뀌면 닫히고, 그대로면 열려 있다", () => {
    const { rerender } = render(<EditInPlace label="소개 글 고치기" version="a"><p>편집 칸</p></EditInPlace>);
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    const dialog = screen.getByRole("dialog");

    rerender(<EditInPlace label="소개 글 고치기" version="a"><p>편집 칸</p></EditInPlace>);
    expect(dialog).toHaveAttribute("open");

    rerender(<EditInPlace label="소개 글 고치기" version="b"><p>편집 칸</p></EditInPlace>);
    expect(dialog).not.toHaveAttribute("open");
  });

  it("닫기 단추로 닫는다", () => {
    render(<EditInPlace label="소개 글 고치기" version="a"><p>편집 칸</p></EditInPlace>);
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기 닫기" }));
    expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open");
  });

  it("불러온 README 를 저장하지 않았으면 닫기 전에 묻는다", () => {
    setPendingShowcaseSave(async () => ({ status: "success", message: "" }));
    render(<EditInPlace label="GitHub 고치기" version="a"><p>편집 칸</p></EditInPlace>);
    fireEvent.click(screen.getByRole("button", { name: "GitHub 고치기" }));
    const editor = screen.getAllByRole("dialog")[0];

    fireEvent.click(screen.getByRole("button", { name: "GitHub 고치기 닫기" }));
    expect(editor).toHaveAttribute("open");
    expect(screen.getByText("불러온 README 를 아직 저장하지 않았습니다. 닫을까요?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(editor).not.toHaveAttribute("open");
    expect(pendingShowcaseSave()).toBeNull();
  });

  it("고친 내용이 있으면 닫기 전에 묻고, 버리면 처음 내용으로 돌아간다", () => {
    render(<EditInPlace label="소개 글 고치기" version="a"><form><textarea aria-label="소개" defaultValue="원래 글" /></form></EditInPlace>);
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    const editor = screen.getAllByRole("dialog")[0];
    fireEvent.input(screen.getByLabelText("소개"), { target: { value: "고친 글" } });

    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기 닫기" }));
    expect(editor).toHaveAttribute("open");
    expect(screen.getByText("저장하지 않은 내용이 있습니다. 닫을까요?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(editor).not.toHaveAttribute("open");

    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    expect(screen.getByLabelText("소개")).toHaveValue("원래 글");
  });

  it("저장을 누른 뒤에는 묻지 않고, 아무것도 안 고쳤으면 바로 닫힌다", () => {
    render(<EditInPlace label="소개 글 고치기" version="a"><form onSubmit={(event) => event.preventDefault()}><textarea aria-label="소개" defaultValue="원래 글" /><button type="submit">저장</button></form></EditInPlace>);
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    const editor = screen.getAllByRole("dialog")[0];
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기 닫기" }));
    expect(editor).not.toHaveAttribute("open");

    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기" }));
    fireEvent.input(screen.getByLabelText("소개"), { target: { value: "고친 글" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.click(screen.getByRole("button", { name: "소개 글 고치기 닫기" }));
    expect(editor).not.toHaveAttribute("open");
  });
});
