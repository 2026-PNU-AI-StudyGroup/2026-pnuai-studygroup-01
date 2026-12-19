import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { programCoverTone } from "@/modules/project-program/domain/program-cover-tone";
import type { ShowcaseProgram } from "@/modules/project-program/domain/program-showcase";

import { CategoryCard } from "./category-card";
import { ProgramCard } from "./program-card";
import { ProgramCover } from "./program-cover";

const bootcamp = "인공지능(AI)분야 첨단산업 인재양성 부트캠프";
const now = new Date("2027-01-01T00:00:00+09:00");

function program(overrides: Partial<ShowcaseProgram> = {}): ShowcaseProgram {
  return {
    id: "p1",
    name: "PNU AI Start Sprint Camp 2026",
    category: "PNU AI 창업캠프",
    startsAt: new Date("2027-01-21T09:00:00+09:00"),
    endsAt: new Date("2027-01-22T18:00:00+09:00"),
    bannerFileId: null,
    ...overrides,
  };
}

describe("ProgramCover", () => {
  it("배너가 있으면 그림을 그린다", () => {
    const { container } = render(<ProgramCover category="A" name="B" bannerFileId="file-1" />);
    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("/api/files/file-1");
    expect(image?.getAttribute("alt")).toBe("");
  });

  it("없으면 대분류와 이름 글자 표지를 대분류 색으로 그린다", () => {
    const { container } = render(<ProgramCover category={bootcamp} name="클라우드 AI PBL" bannerFileId={null} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText(bootcamp)).toBeInTheDocument();
    expect(screen.getByText("클라우드 AI PBL")).toBeInTheDocument();
    expect(screen.queryByText("2027")).toBeNull();
    expect(container.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe(String(programCoverTone(bootcamp)));
  });
});

describe("CategoryCard", () => {
  const card = { category: bootcamp, programCount: 3, activeCount: 2, latest: program({ category: bootcamp }), coverBannerFileId: null };

  it("개수와 진행 수, 인코딩된 주소를 보여 준다", () => {
    render(<CategoryCard card={card} />);
    expect(screen.getByText("프로그램 3개")).toBeInTheDocument();
    expect(screen.getByText("진행 2")).toBeInTheDocument();
    expect(screen.getByText("최근 PNU AI Start Sprint Camp 2026")).toBeInTheDocument();
    expect(screen.getByRole("link").getAttribute("href")).toBe(`/programs?category=${encodeURIComponent(bootcamp)}`);
    expect(screen.getByRole("link").getAttribute("href")).toContain("%EC%9D%B8%EA%B3%B5%EC%A7%80%EB%8A%A5(AI)%EB%B6%84%EC%95%BC");
  });

  it("활동 중이 없으면 모두 종료", () => {
    render(<CategoryCard card={{ ...card, activeCount: 0 }} />);
    expect(screen.getByText("모두 종료")).toBeInTheDocument();
  });
});

describe("ProgramCard", () => {
  it.each([
    [new Date("2027-01-01T00:00:00+09:00"), "곧 시작"],
    [new Date("2027-01-21T12:00:00+09:00"), "진행 중"],
    [new Date("2027-02-01T00:00:00+09:00"), "종료"],
  ])("%s 에는 %s", (at, label) => {
    render(<ProgramCard program={program()} now={at} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("기간과 주소", () => {
    render(<ProgramCard program={program()} now={now} />);
    expect(screen.getByText("2027. 1. 21. ~ 1. 22.")).toBeInTheDocument();
    expect(screen.getByText("2027")).toBeInTheDocument();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/topics?programId=p1");
  });

  it("해를 넘기면 끝 날에도 연도를 적는다", () => {
    render(<ProgramCard program={program({ startsAt: new Date("2026-03-02T00:00:00+09:00"), endsAt: new Date("2027-02-28T00:00:00+09:00") })} now={now} />);
    expect(screen.getByText("2026. 3. 2. ~ 2027. 2. 28.")).toBeInTheDocument();
  });
});

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  load: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }),
  redirect: vi.fn((to: string) => { throw new Error(`REDIRECT ${to}`); }),
}));

vi.mock("@/modules/identity/infrastructure/current-actor", () => ({ getCurrentActor: mocks.actor }));
vi.mock("@/modules/project-program/infrastructure/prisma-program-showcase-query", () => ({ loadProgramShowcase: mocks.load }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, redirect: mocks.redirect }));
vi.mock("@/app/_components/app-shell", () => ({
  AppShell: ({ children, crumbs }: { children: React.ReactNode; crumbs?: { label: string; href?: string }[] }) => (
    <div>
      <nav aria-label="crumbs">{crumbs?.map((crumb) => <span key={crumb.label}>{crumb.label}</span>)}</nav>
      {children}
    </div>
  ),
}));

describe("ProgramsPage", () => {
  const programs = [
    program({ id: "b1", name: "클라우드 AI PBL", category: bootcamp, startsAt: new Date("2026-07-06T00:00:00+09:00"), endsAt: new Date("2026-07-31T00:00:00+09:00") }),
    program({ id: "c1", name: "PNU AI Start Sprint Camp 2026" }),
  ];

  beforeEach(() => {
    mocks.actor.mockResolvedValue({ id: "u1", role: "STUDENT", name: "학생" });
    mocks.load.mockResolvedValue({ programs, myProgramIds: new Set(["c1"]), categoryOrder: [] });
  });

  async function renderPage(category?: string) {
    const { default: ProgramsPage } = await import("../page");
    render(await ProgramsPage({ searchParams: Promise.resolve(category === undefined ? {} : { category }) }));
  }

  it("괄호와 공백이 든 대분류를 그대로 연다", async () => {
    await renderPage(bootcamp);
    expect(screen.getAllByText(bootcamp).length).toBeGreaterThan(0);
    expect(screen.getByText("클라우드 AI PBL", { selector: "strong" })).toBeInTheDocument();
    expect(screen.queryByText("PNU AI Start Sprint Camp 2026", { selector: "strong" })).toBeNull();
    expect(screen.getByRole("heading", { name: "2026" })).toBeInTheDocument();
  });

  it("보이는 프로그램이 없는 대분류는 404", async () => {
    await expect(renderPage("없는 대분류")).rejects.toThrow("NOT_FOUND");
  });

  it("대분류가 없으면 내 프로그램과 대분류 카드", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: "내 프로그램" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "사업 둘러보기" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: new RegExp("부트캠프") })[0].getAttribute("href")).toBe(`/programs?category=${encodeURIComponent(bootcamp)}`);
  });

  it("내 프로그램이 없으면 그 칸을 숨긴다", async () => {
    mocks.load.mockResolvedValue({ programs, myProgramIds: new Set(), categoryOrder: [] });
    await renderPage();
    expect(screen.queryByRole("heading", { name: "내 프로그램" })).toBeNull();
  });

  it("로그인 안 됨은 첫 화면, 심사위원은 심사 화면으로", async () => {
    mocks.actor.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("REDIRECT /");
    mocks.actor.mockResolvedValue({ id: "a1", role: "ADVISOR", name: "위원" });
    await expect(renderPage()).rejects.toThrow("REDIRECT /advisor");
  });
});
