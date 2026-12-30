import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/applications/_actions/application-entry-actions", () => ({
  saveSectionAction: vi.fn(), cancelApplicationAction: vi.fn(), inviteMemberAction: vi.fn(), removeMemberAction: vi.fn(),
  respondInviteAction: vi.fn(), signApplicationAction: vi.fn(), startApplicationAction: vi.fn(),
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { ApplicationStepper } from "@/app/applications/_components/application-stepper";
import { EMPTY_PERSONAL } from "@/modules/program-application/domain/application-entry";

describe("ApplicationStepper", () => {
  it("섹션마다 한 페이지, 마지막은 동의 및 서명", () => {
    window.scrollTo = vi.fn();
    render(
      <ApplicationStepper
        entryId={null}
        programName="AI 창업캠프"
        definition={{
          fields: [
            { id: "a", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true },
            { id: "s", label: "추가 정보", type: "SECTION", scope: "TEAM", required: false, help: "선택 질문" },
            { id: "b", label: "트랙", type: "DROPDOWN", scope: "PERSON", required: false, options: ["A", "B"] },
          ],
          consents: [{ id: "c", title: "수집 동의", body: "「{프로그램명}」", required: true }],
        }}
        teamAnswers={{}}
        myAnswers={{}}
        personal={EMPTY_PERSONAL}
        isLeader
        editable
        preview
        sign={{ canSign: false, fingerprint: "", notice: null }}
      />,
    );
    expect(screen.getByText("섹션 1/3")).toBeInTheDocument();
    expect(screen.getByText("AI 창업캠프 참가 신청서")).toBeInTheDocument();
    expect(screen.getByText("인적 사항")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(screen.getByText("섹션 2/3")).toBeInTheDocument();
    expect(screen.getByText("추가 정보")).toBeInTheDocument();
    expect(screen.queryByText("인적 사항")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(screen.getByText("동의 및 서명")).toBeInTheDocument();
    expect(screen.getByText("미리보기에서는 제출되지 않습니다.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "이전" }));
    expect(screen.getByText("섹션 2/3")).toBeInTheDocument();
  });

  it("저장 안 한 답이 있으면 다른 화면으로 가기 전에 묻는다", () => {
    render(
      <>
        <a href="/programs">프로그램</a>
        <ApplicationStepper
          entryId="entry-1"
          programName="AI 창업캠프"
          definition={{ fields: [{ id: "a", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true }], consents: [] }}
          teamAnswers={{}}
          myAnswers={{}}
          personal={EMPTY_PERSONAL}
          isLeader
          editable
          sign={{ canSign: false, fingerprint: "", notice: null }}
        />
      </>,
    );
    const link = screen.getByRole("link", { name: "프로그램" });
    // 아직 아무것도 안 썼으면 묻지 않는다.
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByText(/저장하지 않은 답이 있습니다/)).not.toBeInTheDocument();

    fireEvent.input(screen.getByLabelText(/아이템명/), { target: { value: "AI 튜터" } });
    expect(fireEvent.click(link)).toBe(false);
    expect(screen.getByText(/저장하지 않은 답이 있습니다/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "나가기" }));
    expect(push).toHaveBeenCalledWith("/programs");
  });
});
