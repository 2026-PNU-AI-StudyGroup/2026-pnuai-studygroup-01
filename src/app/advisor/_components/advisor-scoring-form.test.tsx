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
});
