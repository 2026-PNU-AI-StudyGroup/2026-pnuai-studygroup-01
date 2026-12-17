import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ScoringSheetTable } from "@/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table";
import { SheetSummaryTable } from "@/app/advisor/sheet/[rubricId]/_components/sheet-summary-table";
import { UnsavedGuardLink } from "@/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link";
import { loadScoringSheet } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { cardClass, CardHead, ObjectHeader, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiNav } from "@/modules/translation/ui/localized-elements";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";
import { firstSearchParam, type SearchParamValue } from "@/shared/ui/search-param";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("심사");
}

export default async function ScoringSheetPage({ params, searchParams }: {
  params: Promise<{ rubricId: string }>;
  searchParams: Promise<{ tab?: SearchParamValue }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const [{ rubricId }, query] = await Promise.all([params, searchParams]);
  const now = new Date();
  const sheet = await loadScoringSheet(prisma, { rubricId, viewerId: actor.id, viewerRole: actor.role }, now);
  if (!sheet) notFound();
  const { rubric, phase, viewer } = sheet;

  // 채점 중에는 주소로 다른 탭을 열어도 내 시트로 돌린다
  const tab = viewer.canSeeOthers ? (firstSearchParam(query.tab) ?? (viewer.isJudge ? "mine" : "summary")) : "mine";
  const showSummary = tab === "summary";
  const otherJudge = sheet.judges.find((judge) => judge.id === tab && judge.id !== viewer.id);
  // 위원이 아닌 관리자는 내 시트가 없어 첫 위원 시트를 읽기 전용으로 본다
  const shownJudge = otherJudge ?? (viewer.isJudge ? sheet.judges.find((judge) => judge.id === viewer.id) : sheet.judges[0]);
  const editable = viewer.isJudge && shownJudge?.id === viewer.id && phase !== "FINAL";

  const remainingTeams = sheet.teams.filter((team) =>
    rubric.criteria.some((criterion) => !sheet.cells.some((cell) => cell.judgeId === viewer.id && cell.teamId === team.teamId && cell.criterionId === criterion.id)),
  ).length;
  const finding = (
    <span className="inline-flex flex-wrap items-center gap-2">
      {phase === "SCORING" ? (
        <>
          <Pill tone="accent"><UiText>{"마감"}</UiText>&nbsp;<UiDate value={rubric.gradingDueAt} mode="dateTime" /></Pill>
          {viewer.isJudge ? <Pill tone={remainingTeams ? "warning" : "success"}><UiText>{`${remainingTeams}팀 남음`}</UiText></Pill> : null}
        </>
      ) : phase === "MEETING" ? (
        <Pill tone="warning"><UiText>{"정리 회의 중"}</UiText></Pill>
      ) : (
        <>
          <Pill tone="success"><UiText>{"확정됨"}</UiText></Pill>
          {rubric.finalizedAt ? <span className="text-xs tabular-nums text-[var(--muted)]"><UiDate value={rubric.finalizedAt} mode="dateTime" /></span> : null}
        </>
      )}
    </span>
  );

  const tabs = [
    ...(viewer.isJudge ? [{ id: "mine", label: "내 시트", locked: false }] : []),
    ...sheet.judges.filter((judge) => judge.id !== viewer.id).map((judge) => ({ id: judge.id, label: judge.name, locked: !viewer.canSeeOthers })),
    { id: "summary", label: "종합", locked: !viewer.canSeeOthers },
  ];
  const activeTab = showSummary ? "summary" : shownJudge?.id === viewer.id ? "mine" : shownJudge?.id;

  return (
    <ExplorerLayout>
      <div className="@container grid gap-3.5">
        <ObjectHeader
          id="scoring-sheet-title"
          title={<UiText>{rubric.title}</UiText>}
          meta={<UiText>{rubric.programName}</UiText>}
          finding={finding}
          actions={<UnsavedGuardLink href="/advisor" className="button-secondary button-compact"><UiText>{"심사 목록"}</UiText></UnsavedGuardLink>}
        />

        <UiNav aria-label="채점 시트" className="flex flex-wrap gap-1 text-[0.8125rem]">
          {tabs.map((item) => item.locked ? (
            <span key={item.id} aria-disabled="true" className="rounded-full px-3 py-1 text-[var(--muted)] opacity-60"><UiText>{item.label}</UiText></span>
          ) : (
            <UnsavedGuardLink
              key={item.id}
              href={`/advisor/sheet/${rubric.id}?tab=${encodeURIComponent(item.id)}`}
              aria-current={item.id === activeTab ? "page" : undefined}
              className={`rounded-full px-3 py-1 font-medium ${item.id === activeTab ? "bg-[var(--accent-subtle)] text-[var(--accent-ink)]" : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"}`}
            >
              <UiText>{item.label}</UiText>
            </UnsavedGuardLink>
          ))}
        </UiNav>

        {showSummary ? (
          <section aria-labelledby="scoring-sheet-summary" className={`${cardClass} pb-2`}>
            <CardHead id="scoring-sheet-summary" title={<UiText>{"종합"}</UiText>} />
            <SheetSummaryTable sheet={sheet} now={now} />
          </section>
        ) : (
        <section aria-labelledby="scoring-sheet-table" className={`${cardClass} pb-2`}>
          <CardHead id="scoring-sheet-table" title={<UiText>{shownJudge?.id === viewer.id ? "내 시트" : (shownJudge?.name ?? "채점 시트")}</UiText>} />
          {shownJudge && sheet.teams.length ? (
            <ScoringSheetTable
              key={shownJudge.id}
              rubricId={rubric.id}
              criteria={rubric.criteria}
              teams={sheet.teams}
              cells={sheet.cells}
              notes={sheet.notes}
              judgeId={shownJudge.id}
              editable={editable}
              phase={phase}
            />
          ) : (
            <p className="px-5 pb-4 text-[0.8125rem] text-[var(--muted)]"><UiText>{"채점할 팀이 없습니다."}</UiText></p>
          )}
        </section>
        )}
      </div>
    </ExplorerLayout>
  );
}
