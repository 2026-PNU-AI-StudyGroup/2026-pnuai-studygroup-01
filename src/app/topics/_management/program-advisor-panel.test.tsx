import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/topics/_management/program-actions", () => ({ updateProgramJudgesAction: vi.fn() }));

import { ProgramAdvisorPanel } from "@/app/topics/_management/program-advisor-panel";
import type { ProgramAdvisorRow } from "@/modules/advisor/infrastructure/prisma-advisor-admin-query";

const programId = "40000000-0000-4000-8000-000000000001";

const serving: ProgramAdvisorRow = {
  userId: "60000000-0000-4000-8000-000000000001",
  name: "김위원",
  email: "kim@example.com",
  accountStatus: "ACTIVE",
  revokedAt: null,
  suspendedAt: null,
  assignedTopicIds: [],
  activeToken: { expiresAt: new Date("2026-12-01T00:00:00Z") },
};

const withdrawn: ProgramAdvisorRow = {
  userId: "60000000-0000-4000-8000-000000000002",
  name: "박위원",
  email: "park@example.com",
  accountStatus: "DISABLED",
  revokedAt: new Date("2026-09-05T00:00:00Z"),
  suspendedAt: null,
  assignedTopicIds: [],
  activeToken: null,
};

function panel(advisors: ProgramAdvisorRow[]) {
  return (
    <ProgramAdvisorPanel
      programId={programId}
      advisors={advisors}
      judgeCandidates={[{ id: "80000000-0000-4000-8000-000000000001", name: "이교수", email: "lee@example.com", role: "PROFESSOR", assigned: true }]}
      scoreboard={[]}
    />
  );
}

function sectionFor(title: string) {
  const heading = screen.getByRole("heading", { name: title });
  const section = heading.closest("section");
  expect(section).not.toBeNull();
  return section as HTMLElement;
}

describe("ProgramAdvisorPanel", () => {
  it("초대 회수한 외부 심사위원을 따로 세우고 다시 초대할 수 있게 한다", () => {
    // 예전에는 걸러 내서 화면에서 사라졌고, 계정을 다시 활성화해도 돌아오지 않아 운영자가
    // 다시 부르는 길을 찾을 수 없었다.
    render(panel([serving, withdrawn]));

    const revokedSection = sectionFor("초대 회수한 외부 심사위원");
    expect(within(revokedSection).getByText("박위원")).toBeInTheDocument();
    expect(within(revokedSection).getByText("초대 회수됨")).toBeInTheDocument();
    expect(within(revokedSection).getByRole("button", { name: "다시 초대" })).toBeEnabled();
  });

  it("현재 심사단 목록에는 초대 회수한 외부 심사위원을 넣지 않는다", () => {
    render(panel([serving, withdrawn]));

    const listSection = sectionFor("외부 심사위원");
    expect(within(listSection).getByText("김위원")).toBeInTheDocument();
    expect(within(listSection).queryByText("박위원")).not.toBeInTheDocument();
  });

  it("학교 심사위원은 가입한 교수, 관리자를 체크로 고른다", () => {
    render(panel([serving]));

    const judgeSection = sectionFor("학교 심사위원");
    expect(within(judgeSection).getByRole("checkbox", { name: /이교수/ })).toBeChecked();
    expect(within(judgeSection).getByRole("button", { name: "심사위원 저장" })).toBeEnabled();
  });

  it("멈춰 둔 위원은 멈춤으로 표시하고 다시 열기를 내민다", () => {
    // 링크는 살아 있으므로 재발급으로 바꾸지 않는다. 다시 열면 그 링크가 그대로 열린다.
    render(panel([{ ...serving, suspendedAt: new Date("2026-09-10T00:00:00Z") }]));

    const listSection = sectionFor("외부 심사위원");
    expect(within(listSection).getByText("심사 일시 중지")).toBeInTheDocument();
    expect(within(listSection).getByRole("button", { name: "심사 다시 열기" })).toBeEnabled();
    expect(within(listSection).getByRole("button", { name: "링크 재발급" })).toBeDisabled();
  });

  it("초대 회수한 외부 심사위원이 없으면 그 자리를 만들지 않는다", () => {
    render(panel([serving]));

    expect(screen.queryByRole("heading", { name: "초대 회수한 외부 심사위원" })).not.toBeInTheDocument();
  });

  it("심사단이 비어도 초대 회수한 외부 심사위원은 보여 준다", () => {
    // 전원을 회수한 프로그램에서 목록이 통째로 비면 되살릴 대상조차 볼 수 없다.
    render(panel([withdrawn]));

    expect(screen.getByText("이 프로그램에 초대한 외부 심사위원이 없습니다.")).toBeInTheDocument();
    expect(within(sectionFor("초대 회수한 외부 심사위원")).getByRole("button", { name: "다시 초대" })).toBeEnabled();
  });

  it("탈퇴한 계정은 다시 초대하지 못하게 막고 이유를 밝힌다", () => {
    render(panel([{ ...withdrawn, accountStatus: "WITHDRAWN" }]));

    const revokedSection = sectionFor("초대 회수한 외부 심사위원");
    expect(within(revokedSection).getByRole("button", { name: "다시 초대" })).toBeDisabled();
    expect(within(revokedSection).getByText("탈퇴한 계정은 다시 초대할 수 없습니다.")).toBeInTheDocument();
  });
});
