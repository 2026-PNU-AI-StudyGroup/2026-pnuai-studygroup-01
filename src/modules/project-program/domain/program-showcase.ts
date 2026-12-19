import { getProgramStartYear } from "./project-program-policy";

export type ProgramPhase = "upcoming" | "live" | "ended";
export type ShowcaseProgram = {
  id: string;
  name: string;
  category: string;
  startsAt: Date;
  endsAt: Date;
  bannerFileId: string | null;
};
export type CategoryCard = {
  category: string;
  programCount: number;
  activeCount: number;
  latest: ShowcaseProgram;
  coverBannerFileId: string | null;
};
export type YearGroup = { year: number; programs: ShowcaseProgram[] };

const MY_PROGRAM_LIMIT = 4;

export function programPhase(
  program: Pick<ShowcaseProgram, "startsAt" | "endsAt">,
  now: Date,
): ProgramPhase {
  if (now < program.startsAt) return "upcoming";
  if (now < program.endsAt) return "live";
  return "ended";
}

export function sortPrograms(programs: ShowcaseProgram[], now: Date): ShowcaseProgram[] {
  const endedRank = (program: ShowcaseProgram) => (programPhase(program, now) === "ended" ? 1 : 0);
  return [...programs].sort(
    (a, b) => endedRank(a) - endedRank(b) || b.startsAt.getTime() - a.startsAt.getTime(),
  );
}

export function buildCategoryCards(
  programs: ShowcaseProgram[],
  categoryOrder: string[],
  now: Date,
): CategoryCard[] {
  const byCategory = new Map<string, ShowcaseProgram[]>();
  for (const program of programs) {
    byCategory.set(program.category, [...(byCategory.get(program.category) ?? []), program]);
  }
  const rank = (category: string) => {
    const index = categoryOrder.indexOf(category);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  const cards = [...byCategory].map(([category, items]) => {
    const sorted = sortPrograms(items, now);
    return {
      category,
      programCount: sorted.length,
      activeCount: sorted.filter((item) => programPhase(item, now) !== "ended").length,
      latest: sorted[0],
      coverBannerFileId: sorted.find((item) => item.bannerFileId)?.bannerFileId ?? null,
    };
  });
  return cards.sort(
    (a, b) =>
      Number(b.activeCount > 0) - Number(a.activeCount > 0) ||
      rank(a.category) - rank(b.category) ||
      a.category.localeCompare(b.category, "ko"),
  );
}

export function groupByYear(programs: ShowcaseProgram[], now: Date): YearGroup[] {
  const byYear = new Map<number, ShowcaseProgram[]>();
  for (const program of sortPrograms(programs, now)) {
    const year = getProgramStartYear(program.startsAt);
    byYear.set(year, [...(byYear.get(year) ?? []), program]);
  }
  return [...byYear]
    .map(([year, items]) => ({ year, programs: items }))
    .sort((a, b) => b.year - a.year);
}

export function pickMyPrograms(
  programs: ShowcaseProgram[],
  myIds: ReadonlySet<string>,
  now: Date,
): ShowcaseProgram[] {
  return sortPrograms(
    programs.filter((program) => myIds.has(program.id)),
    now,
  ).slice(0, MY_PROGRAM_LIMIT);
}

export function programHref(program: Pick<ShowcaseProgram, "id" | "endsAt">, now: Date): string {
  const id = encodeURIComponent(program.id);
  return now >= program.endsAt
    ? `/topics?view=past&programId=${id}`
    : `/topics?programId=${id}`;
}
