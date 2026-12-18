import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ScoringSheetTable } from "@/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table";
import { UnsavedGuardLink } from "@/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link";
import { listJudgeRubrics, loadScoringSheet } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ObjectHeader, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiNav } from "@/modules/translation/ui/localized-elements";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("심사");
}

export default async function ScoringSheetPage({ params }: { params: Promise<{ rubricId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { rubricId } = await params;
  const now = new Date();
  const [sheet, programs] = await Promise.all([
    loadScoringSheet(prisma, { rubricId, viewerId: actor.id }, now),
    listJudgeRubrics(prisma, actor.id, now),
  ]);
  if (!sheet) {
    // 심사위원이 아닌 관리자는 취합 화면에서 본다
    if (actor.role === "ADMIN") redirect(`/admin/judging/${rubricId}`);
    notFound();
  }
  const { rubric, phase } = sheet;

  // 끝난 프로그램은 목록에 없으니 지금 시트 하나만 탭으로 둔다
  const rubrics = programs.find((program) => program.programId === rubric.programId)?.rubrics
    ?? [{ rubricId: rubric.id, title: rubric.title, gradingDueAt: rubric.gradingDueAt }];
  const next = rubrics[rubrics.findIndex((item) => item.rubricId === rubric.id) + 1];

  const deadline = phase === "SCORING" ? (
    <Pill tone="accent"><UiText>{"마감"}</UiText>&nbsp;<UiDate value={rubric.gradingDueAt} mode="dateTime" /></Pill>
  ) : phase === "MEETING" ? (
    <Pill tone="warning">{"마감됨 · 결과는 관리자가 정리합니다"}</Pill>
  ) : (
    <Pill tone="success">{"확정됨"}</Pill>
  );

  const tabs = (
    <UiNav aria-label="채점 시트" className="flex overflow-x-auto border-t border-[var(--line)] bg-[var(--surface-subtle)] px-1.5 text-[0.8125rem]">
      {rubrics.map((item) => {
        const current = item.rubricId === rubric.id;
        return (
          <UnsavedGuardLink
            key={item.rubricId}
            href={`/advisor/sheet/${item.rubricId}`}
            aria-current={current ? "page" : undefined}
            className={`whitespace-nowrap border-r border-[var(--line)] px-4 py-2 ${current ? "bg-[var(--surface)] font-semibold text-[var(--accent-ink)] shadow-[inset_0_2px_0_var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
          >
            <UiText>{item.title}</UiText>
            <span className="ml-1.5 text-xs font-normal text-[var(--muted)]"><UiDate value={item.gradingDueAt} /></span>
          </UnsavedGuardLink>
        );
      })}
    </UiNav>
  );

  return (
    <ExplorerLayout>
      {sheet.teams.length ? (
        <ScoringSheetTable
          rubricId={rubric.id}
          criteria={rubric.criteria}
          teams={sheet.teams}
          cells={sheet.cells}
          notes={sheet.notes}
          editable={phase === "SCORING"}
          submittedAt={sheet.submittedAt}
          title={<UiText>{rubric.title}</UiText>}
          meta={<UiText>{rubric.programName}</UiText>}
          deadline={deadline}
          tabs={tabs}
          nextRubric={next ? { title: next.title, gradingDueAt: next.gradingDueAt } : undefined}
        />
      ) : (
        <div className="grid gap-3.5">
          <ObjectHeader id="scoring-sheet-title" title={<UiText>{rubric.title}</UiText>} meta={<UiText>{rubric.programName}</UiText>} finding={deadline} />
          <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"채점할 팀이 없습니다."}</UiText></p>
        </div>
      )}
    </ExplorerLayout>
  );
}
