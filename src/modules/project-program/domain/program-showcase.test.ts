import { describe, expect, it } from "vitest";
import {
  buildCategoryCards,
  groupByYear,
  pickMyPrograms,
  programHref,
  programPhase,
  sortPrograms,
  type ShowcaseProgram,
} from "./program-showcase";

const now = new Date("2026-12-19T00:00:00+09:00");
const d = (s: string) => new Date(`${s}T00:00:00+09:00`);
const p = (id: string, category: string, s: string, e: string, banner: string | null = null): ShowcaseProgram => ({
  id, name: id, category, startsAt: d(s), endsAt: d(e), bannerFileId: banner,
});

const upcoming = p("up", "B", "2027-01-21", "2027-06-01", "bUp");
const live = p("live", "A", "2026-09-01", "2026-12-31");
const ended = p("old", "A", "2026-03-01", "2026-07-31", "bOld");
const ended2 = p("old2", "C", "2025-03-01", "2025-07-31", "bOld2");

describe("programPhase", () => {
  it("상태를 가른다", () => {
    expect(programPhase(upcoming, now)).toBe("upcoming");
    expect(programPhase(live, now)).toBe("live");
    expect(programPhase(ended, now)).toBe("ended");
    expect(programPhase({ startsAt: d("2026-01-01"), endsAt: now }, now)).toBe("ended");
  });
});

describe("sortPrograms", () => {
  it("활동 중 먼저, 각 안에서 시작이 늦은 순", () => {
    const ids = sortPrograms([ended2, ended, live, upcoming], now).map((x) => x.id);
    expect(ids).toEqual(["up", "live", "old", "old2"]);
  });
});

describe("buildCategoryCards", () => {
  const cards = buildCategoryCards([ended2, ended, live, upcoming], ["C", "B", "A"], now);
  it("활동 중 대분류 먼저, 목록 순서, 그 뒤 비활동", () => {
    expect(cards.map((c) => c.category)).toEqual(["B", "A", "C"]);
  });
  it("목록에 없는 대분류는 뒤에 가나다순", () => {
    const r = buildCategoryCards(
      [p("x", "나", "2026-10-01", "2027-01-01"), p("y", "가", "2026-10-01", "2027-01-01"), live],
      ["A"],
      now,
    );
    expect(r.map((c) => c.category)).toEqual(["A", "가", "나"]);
  });
  it("개수, latest, 표지", () => {
    const a = cards.find((c) => c.category === "A")!;
    expect(a.programCount).toBe(2);
    expect(a.activeCount).toBe(1);
    expect(a.latest.id).toBe("live");
    expect(a.coverBannerFileId).toBe("bOld");
    expect(cards.find((c) => c.category === "B")!.coverBannerFileId).toBe("bUp");
    expect(buildCategoryCards([live], [], now)[0].coverBannerFileId).toBeNull();
  });
  it("빈 대분류는 만들지 않는다", () => {
    expect(buildCategoryCards([], ["A"], now)).toEqual([]);
  });
});

describe("groupByYear", () => {
  it("KST 연도로 묶고 늦은 해 먼저", () => {
    const edge = { ...live, id: "edge", startsAt: new Date("2026-12-31T16:00:00Z") };
    const groups = groupByYear([ended, live, edge], now);
    expect(groups.map((g) => g.year)).toEqual([2027, 2026]);
    expect(groups[0].programs.map((x) => x.id)).toEqual(["edge"]);
    expect(groups[1].programs.map((x) => x.id)).toEqual(["live", "old"]);
  });
});

describe("pickMyPrograms", () => {
  it("내 것만 정렬해 최대 4개", () => {
    const many = Array.from({ length: 5 }, (_, i) => p(`m${i}`, "A", `2026-0${i + 1}-01`, "2027-01-01"));
    const mine = pickMyPrograms([...many, ended], new Set([...many.map((x) => x.id), "old"]), now);
    expect(mine.map((x) => x.id)).toEqual(["m4", "m3", "m2", "m1"]);
    expect(pickMyPrograms([live, ended], new Set(["old"]), now).map((x) => x.id)).toEqual(["old"]);
  });
});

describe("programHref", () => {
  it("종료 여부로 갈린다", () => {
    expect(programHref(live, now)).toBe("/topics?programId=live");
    expect(programHref(ended, now)).toBe("/topics?view=past&programId=old");
  });
});
