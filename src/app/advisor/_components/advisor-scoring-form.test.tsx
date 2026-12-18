import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/advisor/_actions/advisor-review-actions", () => ({
  saveAdvisorScoresAction: vi.fn(async () => ({ status: "success", message: "점수를 저장했습니다." })),
}));

import { AdvisorScoringForm } from "@/app/advisor/_components/advisor-scoring-form";

const criteria = [{ id: "c1", label: "완성도", maxPoints: 10, points: null }];

describe("AdvisorScoringForm", () => {
  it("저장한 뒤에만 저장 버튼 옆에 다음 팀으로 가는 링크를 띄운다", async () => {
    render(<AdvisorScoringForm topicId="t1" rubricId="r1" title="본선" dueAt={new Date("2099-01-01")} criteria={criteria} readOnly={false} next={{ href: "/advisor/t2", label: "다음 채점할 프로젝트" }} />);
    expect(screen.queryByRole("link", { name: "다음 채점할 프로젝트" })).toBeNull();

    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "점수 저장" }));

    await waitFor(() => expect(screen.getByRole("link", { name: "다음 채점할 프로젝트" })).toHaveAttribute("href", "/advisor/t2"));
  });

  it("닫힌 까닭에 따라 확정, 제출, 마감 문구를 보인다", () => {
    const { rerender } = render(<AdvisorScoringForm topicId="t1" rubricId="r1" title="본선" dueAt={new Date("2099-01-01")} criteria={criteria} readOnly finalized />);
    expect(screen.getByText("확정된 채점표입니다.")).toBeTruthy();
    rerender(<AdvisorScoringForm topicId="t1" rubricId="r1" title="본선" dueAt={new Date("2099-01-01")} criteria={criteria} readOnly submitted />);
    expect(screen.getByText("제출한 채점표입니다.")).toBeTruthy();
    rerender(<AdvisorScoringForm topicId="t1" rubricId="r1" title="본선" dueAt={new Date("2099-01-01")} criteria={criteria} readOnly />);
    expect(screen.getByText("마감된 채점표입니다.")).toBeTruthy();
  });

  it("일부 항목만 저장했으면 저장 전으로 표시한다", () => {
    render(<AdvisorScoringForm topicId="t1" rubricId="r1" title="본선" dueAt={new Date("2099-01-01")} criteria={[{ ...criteria[0], points: 5 }, { id: "c2", label: "발표", maxPoints: 10, points: null }]} readOnly={false} />);
    expect(screen.getByText("저장 전")).toBeTruthy();
  });
});
