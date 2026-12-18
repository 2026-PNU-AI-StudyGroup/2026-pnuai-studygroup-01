import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  saveAdjustedTotalsAction: vi.fn(async () => ({ ok: true as const })),
}));
vi.mock("@/app/admin/judging/_actions/judging-actions", () => actions);
vi.mock("@/app/admin/judging/_actions/rubric-finalize-actions", () => ({ finalizeRubricAction: vi.fn(), reopenRubricAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { JudgingBoardTable } from "@/app/admin/judging/[rubricId]/_components/judging-board-table";

const teams = [
  { teamId: "t1", number: 1, name: "바다지도", projectTitle: "낚시" },
  { teamId: "t2", number: 2, name: "캠퍼스밥", projectTitle: "학식" },
];
const judges = [
  { id: "a", name: "김도윤", savedAt: new Date("2026-12-18T03:41:00Z"), filled: 4, totalCells: 4 },
  { id: "b", name: "김재석", savedAt: null, filled: 0, totalCells: 4 },
];
const cell = (judgeId: string, total: number, original = total) => ({ judgeId, total, original, adjusted: total !== original });
const rows = [
  { teamId: "t1", cells: [cell("a", 29), cell("b", 0)], average: 14.5, rank: 1 },
  { teamId: "t2", cells: [cell("a", 24), cell("b", 0)], average: 12, rank: 2 },
];

function renderBoard(editable = true, finalize: "finalize" | "reopen" | null = "finalize") {
  return render(<JudgingBoardTable rubricId="r1" maxTotal={35} teams={teams} judges={judges} rows={rows} editable={editable} finalize={finalize} />);
}
const box = (name: string) => screen.getByRole("textbox", { name });

describe("JudgingBoardTable", () => {
  beforeEach(() => actions.saveAdjustedTotalsAction.mockClear());

  it("칸을 고치면 노랗게, 원래 값, 평균과 순위가 바로 바뀌고 저장은 바뀐 칸만 보낸다", async () => {
    renderBoard();
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();

    fireEvent.change(box("캠퍼스밥 김도윤"), { target: { value: "35" } });

    const changed = box("캠퍼스밥 김도윤").closest("td")!;
    expect(changed).toHaveAttribute("data-unsaved", "true");
    expect(changed).toHaveTextContent("원래 24");
    expect(screen.getByRole("row", { name: /캠퍼스밥/ })).toHaveTextContent("17.5");

    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(actions.saveAdjustedTotalsAction).toHaveBeenCalledWith({ rubricId: "r1", entries: [{ teamId: "t2", judgeId: "a", total: 35 }] }));
    await waitFor(() => expect(box("캠퍼스밥 김도윤").closest("td")).not.toHaveAttribute("data-unsaved"));
    expect(box("캠퍼스밥 김도윤").closest("td")).toHaveTextContent("원래 24");
  });

  it("만점을 넘으면 저장 버튼이 꺼진다", () => {
    renderBoard();
    fireEvent.change(box("바다지도 김재석"), { target: { value: "36" } });
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("위원 상태 줄에 저장 여부를 보인다", () => {
    renderBoard();
    expect(screen.getByRole("list", { name: "위원 상태" })).toHaveTextContent(/김도윤저장함 · .+ · 4\/4칸/);
    expect(screen.getByText("저장 안 함 · 0점")).toBeInTheDocument();
  });

  it("고칠 수 없으면 입력 칸과 저장 버튼이 없다", () => {
    renderBoard(false, null);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "저장" })).not.toBeInTheDocument();
    expect(screen.getByRole("row", { name: /바다지도/ })).toHaveTextContent("29");
  });

  it("확정 확인 창에 저장 안 한 위원 수를 적는다", () => {
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: "결과 확정" }));
    expect(screen.getByText("결과를 확정할까요? 저장 안 한 위원 1명")).toBeInTheDocument();
  });
});
