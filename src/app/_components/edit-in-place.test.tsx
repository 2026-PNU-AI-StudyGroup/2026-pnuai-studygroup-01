import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EditInPlace } from "@/app/_components/edit-in-place";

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
});
