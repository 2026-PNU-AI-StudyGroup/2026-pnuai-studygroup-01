import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SaveResult = { ok: true } | { ok: false; message: string };
const actions = vi.hoisted(() => ({
  saveSheetCellAction: vi.fn<(input: unknown) => Promise<SaveResult>>(async () => ({ ok: true })),
  saveSheetNoteAction: vi.fn<(input: unknown) => Promise<SaveResult>>(async () => ({ ok: true })),
}));
vi.mock("@/app/advisor/_actions/scoring-sheet-actions", () => actions);
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { ScoringSheetTable } from "@/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table";
import { UnsavedGuardLink } from "@/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link";
import type { SheetCell } from "@/modules/advisor/domain/sheet-summary";

const criteria = [
  { id: "c1", label: "완성도", maxPoints: 10 },
  { id: "c2", label: "발표", maxPoints: 5 },
];
const teams = [
  { teamId: "team-a", topicId: "topic-a", number: 1, name: "가팀", projectTitle: "가 프로젝트" },
  { teamId: "team-b", topicId: "topic-b", number: 2, name: "나팀", projectTitle: "나 프로젝트" },
];

function renderTable(props: { cells?: SheetCell[]; editable?: boolean; phase?: "SCORING" | "MEETING" | "FINAL" } = {}) {
  return render(
    <ScoringSheetTable
      rubricId="r1"
      criteria={criteria}
      teams={teams}
      cells={props.cells ?? []}
      notes={[]}
      judgeId="j1"
      editable={props.editable ?? true}
      phase={props.phase ?? "SCORING"}
    />,
  );
}

const cell = (name: string) => screen.getByRole("textbox", { name });

describe("ScoringSheetTable", () => {
  beforeEach(() => {
    actions.saveSheetCellAction.mockClear();
    actions.saveSheetCellAction.mockResolvedValue({ ok: true });
  });

  it("칸에서 나가면 그 칸만 저장한다", async () => {
    renderTable();
    fireEvent.change(cell("가팀 완성도"), { target: { value: "7" } });
    fireEvent.blur(cell("가팀 완성도"));

    await waitFor(() => expect(screen.getByText("저장됨")).toBeInTheDocument());
    expect(actions.saveSheetCellAction).toHaveBeenCalledTimes(1);
    expect(actions.saveSheetCellAction).toHaveBeenCalledWith({ topicId: "topic-a", rubricId: "r1", criterionId: "c1", points: 7 });

    // 값이 그대로면 다시 보내지 않는다
    fireEvent.blur(cell("가팀 완성도"));
    expect(actions.saveSheetCellAction).toHaveBeenCalledTimes(1);
  });

  it("배점을 넘으면 저장하지 않고 칸을 잘못된 값으로 표시한다", () => {
    renderTable();
    fireEvent.change(cell("가팀 발표"), { target: { value: "6" } });
    fireEvent.blur(cell("가팀 발표"));

    expect(cell("가팀 발표")).toHaveAttribute("aria-invalid", "true");
    expect(actions.saveSheetCellAction).not.toHaveBeenCalled();
  });

  it("Enter 는 다음 팀의 같은 항목으로 옮긴다", async () => {
    renderTable();
    cell("가팀 완성도").focus();
    fireEvent.change(cell("가팀 완성도"), { target: { value: "8" } });
    fireEvent.keyDown(cell("가팀 완성도"), { key: "Enter" });

    expect(cell("나팀 완성도")).toHaveFocus();
    await waitFor(() => expect(actions.saveSheetCellAction).toHaveBeenCalledWith(expect.objectContaining({ topicId: "topic-a", criterionId: "c1", points: 8 })));
  });

  it("저장이 실패하면 다시 시도 버튼을 보이고 누르면 다시 보낸다", async () => {
    actions.saveSheetCellAction.mockRejectedValueOnce(new Error("network"));
    renderTable();
    fireEvent.change(cell("가팀 완성도"), { target: { value: "3" } });
    fireEvent.blur(cell("가팀 완성도"));

    const retry = await screen.findByRole("button", { name: "저장 실패 · 다시 시도" });
    expect(cell("가팀 완성도")).toHaveValue("3");
    fireEvent.click(retry);

    await waitFor(() => expect(screen.getByText("저장됨")).toBeInTheDocument());
    expect(actions.saveSheetCellAction).toHaveBeenCalledTimes(2);
    expect(actions.saveSheetCellAction).toHaveBeenLastCalledWith({ topicId: "topic-a", rubricId: "r1", criterionId: "c1", points: 3 });
  });

  it("연결이 돌아오면 실패한 칸을 다시 보낸다", async () => {
    actions.saveSheetCellAction.mockRejectedValueOnce(new Error("network"));
    renderTable();
    fireEvent.change(cell("나팀 발표"), { target: { value: "4" } });
    fireEvent.blur(cell("나팀 발표"));
    await screen.findByRole("button", { name: "저장 실패 · 다시 시도" });

    fireEvent(window, new Event("online"));

    await waitFor(() => expect(screen.getByText("저장됨")).toBeInTheDocument());
    expect(actions.saveSheetCellAction).toHaveBeenCalledTimes(2);
    expect(actions.saveSheetCellAction).toHaveBeenLastCalledWith({ topicId: "topic-b", rubricId: "r1", criterionId: "c2", points: 4 });
  });

  it("서버가 거절하면 저장된 값으로 되돌리고 이유를 보인다", async () => {
    actions.saveSheetCellAction.mockResolvedValueOnce({ ok: false, message: "마감 뒤에는 칸을 비울 수 없습니다." });
    renderTable({
      phase: "MEETING",
      cells: [{ judgeId: "j1", teamId: "team-a", criterionId: "c1", points: 5, pointsAtDeadline: null, changedAfterDeadline: false }],
    });
    fireEvent.change(cell("가팀 완성도"), { target: { value: "" } });
    fireEvent.blur(cell("가팀 완성도"));

    expect(await screen.findByRole("alert")).toHaveTextContent("마감 뒤에는 칸을 비울 수 없습니다.");
    expect(cell("가팀 완성도")).toHaveValue("5");
    expect(screen.queryByRole("button", { name: "저장 실패 · 다시 시도" })).toBeNull();
  });

  it("회의 중 바뀐 칸에 원래 값을 보인다", () => {
    renderTable({
      phase: "MEETING",
      cells: [{ judgeId: "j1", teamId: "team-a", criterionId: "c1", points: 6, pointsAtDeadline: 4, changedAfterDeadline: true }],
    });
    expect(screen.getByText("4 → 6")).toBeInTheDocument();
  });

  it("저장 안 된 칸이 있으면 화면 안 이동 전에 묻는다", () => {
    renderTable();
    render(<UnsavedGuardLink href="/advisor">{"목록"}</UnsavedGuardLink>);
    fireEvent.change(cell("가팀 완성도"), { target: { value: "99" } });

    expect(fireEvent.click(screen.getByRole("link", { name: "목록" }))).toBe(false);
    expect(screen.getByRole("alertdialog")).toHaveTextContent("저장되지 않은 칸이 있습니다. 이동할까요?");
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: "목록" }));
    fireEvent.click(screen.getByRole("button", { name: "이동" }));
    expect(push).toHaveBeenCalledWith("/advisor");
  });

  it("읽기 전용이면 입력할 수 없다", () => {
    renderTable({ editable: false });
    expect(cell("가팀 완성도")).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: "가팀 메모" })).toHaveAttribute("readonly");
    fireEvent.change(cell("가팀 완성도"), { target: { value: "5" } });
    fireEvent.blur(cell("가팀 완성도"));
    expect(actions.saveSheetCellAction).not.toHaveBeenCalled();
  });
});
