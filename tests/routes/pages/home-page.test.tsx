import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentActorMock, redirectMock, findUnique, membershipCount, findTodaySheetPath } = vi.hoisted(() => ({
  findTodaySheetPath: vi.fn(),
  getCurrentActorMock: vi.fn(),
  redirectMock: vi.fn(),
  findUnique: vi.fn(),
  membershipCount: vi.fn(),
}));

vi.mock("@/modules/identity/infrastructure/current-actor", () => ({
  getCurrentActor: getCurrentActorMock,
}));
vi.mock("@/modules/advisor/infrastructure/prisma-advisor-landing-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/advisor/infrastructure/prisma-advisor-landing-query")>()),
  findTodaySheetPath,
}));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
// next/font 는 빌드할 때 바뀌는 호출이라 테스트에서는 빈 글꼴로 갈음한다.
vi.mock("next/font/google", () => ({ League_Spartan: () => ({ variable: "", className: "" }) }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: { user: { findUnique }, projectTeamMembership: { count: membershipCount } },
}));

import Home from "@/app/page";

describe("Home", () => {
  beforeEach(() => {
    getCurrentActorMock.mockReset();
    redirectMock.mockReset();
    findUnique.mockReset();
    findTodaySheetPath.mockReset().mockResolvedValue(null);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("비로그인 사용자에게 단순한 통합 로그인 화면을 제공한다", async () => {
    getCurrentActorMock.mockResolvedValue(null);
    render(await Home({}));

    expect(
      screen.getByRole("heading", {
        name: "로그인",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("부산대학교 계정으로 로그인하세요.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "부산대학교 Google 계정으로 로그인" })).toBeInTheDocument();
    expect(screen.queryByText("프로젝트 흐름")).not.toBeInTheDocument();
  });

  async function landingFor(role: string, options: { activeProjects?: number; next?: string } = {}) {
    getCurrentActorMock.mockResolvedValue({ id: "user", role });
    findUnique.mockResolvedValue({
      privacyConsentAt: new Date("2026-01-01"),
      onboardingRequired: false,
      onboardingCompletedAt: null,
    });
    membershipCount.mockResolvedValue(options.activeProjects ?? 0);
    // 실제 redirect 는 던져서 멈춘다. 첫 번째 목적지만 본다.
    redirectMock.mockImplementation((path: string) => { throw new Error(`REDIRECT ${path}`); });
    await expect(Home({ searchParams: Promise.resolve(options.next ? { next: options.next } : {}) })).rejects.toThrow("REDIRECT");
    return redirectMock.mock.calls[0]?.[0];
  }

  it("진행 중인 팀이 없는 학생은 프로그램 화면으로 보낸다", async () => {
    expect(await landingFor("STUDENT")).toBe("/programs");

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "user" },
      select: {
        privacyConsentAt: true,
        onboardingRequired: true,
        onboardingCompletedAt: true,
      },
    });
  });

  it("진행 중인 팀이 있는 학생과 교수는 할 일이 모인 화면으로 보낸다", async () => {
    expect(await landingFor("STUDENT", { activeProjects: 1 })).toBe("/dashboard");
    redirectMock.mockReset();
    expect(await landingFor("PROFESSOR")).toBe("/dashboard");
  });

  it("가려던 화면이 있으면 그리로 돌려보내고 다른 사이트 주소는 무시한다", async () => {
    expect(await landingFor("ADMIN", { next: "/projects/p1/reports" })).toBe("/projects/p1/reports");
    redirectMock.mockReset();
    expect(await landingFor("ADMIN", { next: "//evil.com" })).toBe("/programs");
  });

  it("오늘 채점 시트가 있으면 교수, 외부 심사위원, 관리자 모두 그리로 보낸다", async () => {
    findTodaySheetPath.mockResolvedValue("/advisor/sheet/r1");
    for (const role of ["PROFESSOR", "ADVISOR", "ADMIN"]) {
      redirectMock.mockReset();
      expect(await landingFor(role)).toBe("/advisor/sheet/r1");
    }
  });

  it("학생은 시트를 찾지 않고, 가려던 화면이 있으면 그게 먼저다", async () => {
    findTodaySheetPath.mockResolvedValue("/advisor/sheet/r1");
    expect(await landingFor("STUDENT")).toBe("/programs");
    expect(findTodaySheetPath).not.toHaveBeenCalled();
    redirectMock.mockReset();
    expect(await landingFor("PROFESSOR", { next: "/projects/p1/reports" })).toBe("/projects/p1/reports");
  });

  it("명시적으로 허용한 목 인증 배포에서는 Google 로그인을 비활성화한다", async () => {
    vi.stubEnv("ENABLE_DEVELOPMENT_MOCK_AUTH", "true");
    getCurrentActorMock.mockResolvedValue(null);

    render(await Home({}));

    expect(screen.getByRole("button", { name: "부산대학교 Google 계정으로 로그인" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: /학생 화면 열기/ })).toBeInTheDocument();
  });
});
