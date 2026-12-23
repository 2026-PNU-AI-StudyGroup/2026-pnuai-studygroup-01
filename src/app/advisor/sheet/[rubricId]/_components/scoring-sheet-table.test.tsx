import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SaveResult = { ok: true } | { ok: false; message: string };
const actions = vi.hoisted(() => ({
  saveSheetAction: vi.fn<(input: unknown) => Promise<SaveResult>>(async () => ({ ok: true })),
  submitSheetAction: vi.fn<(rubricId: string) => Promise<SaveResult>>(async () => ({ ok: true })),
}));
vi.mock("@/app/advisor/_actions/scoring-sheet-actions", () => actions);
const guard = vi.hoisted(() => ({ setSheetDirty: vi.fn() }));
vi.mock("@/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link", () => guard);

import { ScoringSheetTable } from "@/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table";
import type { SheetCell } from "@/modules/advisor/domain/sheet-summary";

const criteria = [
  { id: "c1", label: "완성도", maxPoints: 10 },
  { id: "c2", label: "발표", maxPoints: 5 },
];
const teams = [
  { teamId: "team-a", topicId: "topic-a", number: 1, name: "가팀", projectTitle: "가 프로젝트" },
  { teamId: "team-b", topicId: "topic-b", number: 2, name: "나팀", projectTitle: "나 프로젝트" },
];

function renderTable(props: { cells?: SheetCell[]; editable?: boolean; submittedAt?: Date | null } = {}) {
  return render(
    <ScoringSheetTable
      rubricId="r1"
      criteria={criteria}
      teams={teams}
      cells={props.cells ?? []}
      notes={[]}
      editable={props.editable ?? true}
      submittedAt={props.submittedAt ?? null}
      nextRubric={{ title: "2일차", gradingDueAt: new Date("2026-12-19T09:00:00Z") }}
    />,
  );
}

const cell = (name: string) => screen.getByRole("textbox", { name });
const saveButton = () => screen.getByRole("button", { name: "저장" });
const type = (name: string, value: string) => fireEvent.change(cell(name), { target: { value } });
const paste = (name: string, text: string) => fireEvent.paste(cell(name), { clipboardData: { getData: () => text } });
const ranking = () => within(screen.getByRole("list", { name: "합계 순위" })).getAllByRole("listitem").map((item) => item.textContent);

describe("ScoringSheetTable", () => {
  beforeEach(() => {
    actions.saveSheetAction.mockReset();
    actions.saveSheetAction.mockResolvedValue({ ok: true });
    actions.submitSheetAction.mockReset();
    actions.submitSheetAction.mockResolvedValue({ ok: true });
    guard.setSheetDirty.mockClear();
  });

  it("값을 넣으면 노란 표시, 저장 안 한 칸 수, 합계와 순위가 바로 바뀐다", () => {
    renderTable();
    type("나팀 완성도", "7");

    expect(cell("나팀 완성도").closest("td")).toHaveAttribute("data-unsaved", "true");
    expect(screen.getByText("미저장 항목 1개")).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /나팀/ })).toHaveTextContent("7");
    expect(ranking()[0]).toContain("나팀");
    expect(screen.getByText("1 / 4개 항목")).toBeInTheDocument();
  });

  it("만점을 넘는 칸이 있으면 빨갛게 표시하고 저장 버튼을 끈다", () => {
    renderTable();
    type("가팀 완성도", "8");
    type("가팀 발표", "6");

    expect(cell("가팀 발표")).toHaveAttribute("aria-invalid", "true");
    expect(saveButton()).toBeDisabled();
    fireEvent.click(saveButton());
    expect(actions.saveSheetAction).not.toHaveBeenCalled();
  });

  it("저장은 바뀐 칸만 보내고 지운 칸은 null 로 보낸다", async () => {
    renderTable({ cells: [
      { judgeId: "j1", teamId: "team-a", criterionId: "c1", points: 5 },
      { judgeId: "j1", teamId: "team-a", criterionId: "c2", points: 3 },
    ] });
    type("가팀 완성도", "");
    type("나팀 발표", "4");
    fireEvent.change(screen.getByRole("textbox", { name: "나팀 메모" }), { target: { value: " 좋음 " } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(actions.saveSheetAction).toHaveBeenCalledTimes(1));
    expect(actions.saveSheetAction).toHaveBeenCalledWith({
      rubricId: "r1",
      cells: [
        { topicId: "topic-a", criterionId: "c1", points: null },
        { topicId: "topic-b", criterionId: "c2", points: 4 },
      ],
      notes: [{ topicId: "topic-b", note: "좋음" }],
    });
  });

  it("다 채우고 저장하면 다 채웠다고, 비면 빈 칸 수를 알린다", async () => {
    renderTable();
    type("가팀 완성도", "8");
    fireEvent.click(saveButton());
    expect(await screen.findByRole("status")).toHaveTextContent("저장했습니다 · 미입력 3개 · 미입력 항목은 0점");
    expect(cell("가팀 완성도").closest("td")).not.toHaveAttribute("data-unsaved");
    expect(screen.getByText("미저장 항목 0개")).toBeInTheDocument();

    type("가팀 발표", "4");
    type("나팀 완성도", "9");
    type("나팀 발표", "5");
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("저장했습니다 · 모든 항목 입력 완료"));
  });

  it("저장이 거절되면 이유를 보이고 적은 값과 노란 표시를 남긴다", async () => {
    actions.saveSheetAction.mockResolvedValueOnce({ ok: false, message: "마감된 채점표입니다." });
    renderTable();
    type("가팀 완성도", "7");
    fireEvent.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("마감된 채점표입니다.");
    expect(cell("가팀 완성도")).toHaveValue("7");
    expect(cell("가팀 완성도").closest("td")).toHaveAttribute("data-unsaved", "true");
    expect(screen.getByText("미저장 항목 1개")).toBeInTheDocument();
  });

  it("방향키, Enter, Tab 으로 점수 칸 사이를 옮긴다", () => {
    renderTable();
    cell("가팀 완성도").focus();
    fireEvent.keyDown(cell("가팀 완성도"), { key: "ArrowRight" });
    expect(cell("가팀 발표")).toHaveFocus();
    fireEvent.keyDown(cell("가팀 발표"), { key: "ArrowDown" });
    expect(cell("나팀 발표")).toHaveFocus();
    fireEvent.keyDown(cell("나팀 발표"), { key: "ArrowLeft" });
    expect(cell("나팀 완성도")).toHaveFocus();
    fireEvent.keyDown(cell("나팀 완성도"), { key: "ArrowUp" });
    expect(cell("가팀 완성도")).toHaveFocus();
    fireEvent.keyDown(cell("가팀 완성도"), { key: "Enter" });
    expect(cell("나팀 완성도")).toHaveFocus();
    fireEvent.keyDown(cell("나팀 완성도"), { key: "Tab" });
    expect(cell("나팀 발표")).toHaveFocus();
  });

  it("좌우 방향키는 줄 끝에서 멈춘다", () => {
    renderTable();
    cell("가팀 발표").focus();
    fireEvent.keyDown(cell("가팀 발표"), { key: "ArrowRight" });
    expect(cell("가팀 발표")).toHaveFocus();
    cell("나팀 완성도").focus();
    fireEvent.keyDown(cell("나팀 완성도"), { key: "ArrowLeft" });
    expect(cell("나팀 완성도")).toHaveFocus();
  });

  it("엑셀 블록을 붙이면 그 자리부터 채우고 넘치는 부분은 버린다", () => {
    renderTable();
    paste("가팀 완성도", "8\t4\n7\t3\n");
    expect(cell("가팀 완성도")).toHaveValue("8");
    expect(cell("가팀 발표")).toHaveValue("4");
    expect(cell("나팀 완성도")).toHaveValue("7");
    expect(cell("나팀 발표")).toHaveValue("3");

  });

  it("첫 줄 마지막 칸에 붙이면 넘치는 열은 버리고 다음 줄 칸은 채운다", () => {
    renderTable();
    paste("가팀 발표", "2\t9\n1\t1");
    expect(cell("가팀 발표")).toHaveValue("2");
    expect(cell("나팀 발표")).toHaveValue("1");
    expect(cell("가팀 완성도")).toHaveValue("");
    expect(cell("나팀 완성도")).toHaveValue("");
    expect(screen.getByText("미저장 항목 2개")).toBeInTheDocument();
  });

  it("숫자가 아닌 값을 붙이면 그 칸에 넣고 빨갛게 둔다", () => {
    renderTable();
    paste("가팀 완성도", "abc");
    expect(cell("가팀 완성도")).toHaveValue("abc");
    expect(cell("가팀 완성도")).toHaveAttribute("aria-invalid", "true");
    expect(saveButton()).toBeDisabled();
  });

  it("마감 뒤에는 입력 칸과 저장 버튼이 없다", () => {
    renderTable({ editable: false, cells: [{ judgeId: "j1", teamId: "team-a", criterionId: "c1", points: 5 }] });
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
    expect(screen.getByRole("row", { name: /가팀/ })).toHaveTextContent("5");
  });

  it("바뀐 칸이 생기면 떠나기 경고를 켜고 저장하면 끈다", async () => {
    renderTable();
    type("가팀 완성도", "8");
    expect(guard.setSheetDirty).toHaveBeenLastCalledWith(true);
    fireEvent.click(saveButton());
    await waitFor(() => expect(guard.setSheetDirty).toHaveBeenLastCalledWith(false));
  });

  describe("최종 제출", () => {
    const full: SheetCell[] = [
      { judgeId: "j1", teamId: "team-a", criterionId: "c1", points: 8 },
      { judgeId: "j1", teamId: "team-a", criterionId: "c2", points: 4 },
      { judgeId: "j1", teamId: "team-b", criterionId: "c1", points: 7 },
      { judgeId: "j1", teamId: "team-b", criterionId: "c2", points: 3 },
    ];
    const currentStep = () => within(screen.getByRole("list", { name: "심사 단계" })).getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step")?.textContent;
    const submitButton = () => screen.getByRole("button", { name: "최종 제출" });

    it("빈 칸이 있으면 ①, 다 채웠지만 저장 안 했으면 ②, 다 저장했으면 ③", async () => {
      renderTable({ cells: full.slice(0, 3) });
      expect(currentStep()).toContain("점수 입력");
      expect(submitButton()).toBeDisabled();

      type("나팀 발표", "3");
      expect(currentStep()).toContain("저장");
      expect(submitButton()).toBeDisabled();

      fireEvent.click(saveButton());
      await waitFor(() => expect(currentStep()).toContain("최종 제출"));
      expect(submitButton()).toBeEnabled();
      expect(screen.getByText(/저장했습니다/)).toBeInTheDocument();

      fireEvent.click(submitButton());
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "최종 제출" }));
      expect(await screen.findByText("심사가 완료되었습니다")).toBeInTheDocument();
      expect(screen.queryByText(/저장했습니다/)).not.toBeInTheDocument();
    });

    it("확인하면 제출하고 완료 화면을 보인다", async () => {
      renderTable({ cells: full });
      fireEvent.click(submitButton());
      expect(screen.getByText("제출하면 수정할 수 없습니다")).toBeInTheDocument();
      expect(actions.submitSheetAction).not.toHaveBeenCalled();

      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "최종 제출" }));
      await waitFor(() => expect(actions.submitSheetAction).toHaveBeenCalledWith("r1"));
      expect(await screen.findByText("심사가 완료되었습니다")).toBeInTheDocument();
      expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    });

    it("제출이 거절되면 이유를 보이고 시트를 남긴다", async () => {
      actions.submitSheetAction.mockResolvedValueOnce({ ok: false, message: "마감된 채점표입니다." });
      renderTable({ cells: full });
      fireEvent.click(submitButton());
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "최종 제출" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("마감된 채점표입니다.");
      expect(cell("가팀 완성도")).toHaveValue("8");
    });

    it("제출한 시트는 완료 화면과 접어 둔 내 점수, 다음 심사를 보이고 입력 칸이 없다", () => {
      renderTable({ cells: full, submittedAt: new Date("2026-12-18T05:00:00Z") });
      expect(screen.getByText("심사가 완료되었습니다")).toBeInTheDocument();
      expect(screen.getByText("고생 많으셨습니다")).toBeInTheDocument();
      expect(screen.queryAllByRole("textbox")).toHaveLength(0);
      expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
      expect(screen.queryByRole("button", { name: "최종 제출" })).toBeNull();
      expect(screen.getByText("내가 준 점수").closest("details")).not.toHaveAttribute("open");
      expect(screen.getByRole("row", { name: /가팀/ })).toHaveTextContent("12");
      expect(screen.getByText(/다음 심사 2일차/)).toBeInTheDocument();
    });
  });
});
