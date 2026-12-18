import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { JudgeStatusList } from "@/app/admin/judging/[rubricId]/_components/judge-status-list";
import { JudgingBoardTable } from "@/app/admin/judging/[rubricId]/_components/judging-board-table";
import { loadJudgingBoard } from "@/modules/advisor/infrastructure/prisma-judging-board-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ObjectHeader, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiNav } from "@/modules/translation/ui/localized-elements";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { AutoRefresh } from "@/shared/ui/auto-refresh";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("심사 취합");
}

export default async function JudgingBoardPage({ params }: { params: Promise<{ rubricId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") redirect("/topics");
  const { rubricId } = await params;
  const now = new Date();
  const board = await loadJudgingBoard(prisma, { rubricId, viewerId: actor.id, viewerRole: actor.role }, now);
  if (!board) notFound();
  const { rubric, phase } = board;

  const status = phase === "SCORING" ? (
    <Pill tone="accent"><UiText>{"마감"}</UiText>&nbsp;<UiDate value={rubric.gradingDueAt} mode="dateTime" /></Pill>
  ) : phase === "MEETING" ? (
    <Pill tone="warning">{"마감 지남 · 회의 중"}</Pill>
  ) : (
    <Pill tone="success">{"확정됨"}</Pill>
  );
  // 끝난 프로그램은 확정 취소가 막혀 있어 버튼을 두지 않는다
  const finalize = phase === "MEETING" ? "finalize" : rubric.finalizedAt && now <= rubric.programEndsAt ? "reopen" : null;

  const tabs = (
    <UiNav aria-label="채점표" className="flex overflow-x-auto border-t border-[var(--line)] bg-[var(--surface-subtle)] px-1.5 text-[0.8125rem]">
      {board.tabs.map((item) => {
        const current = item.rubricId === rubric.id;
        return (
          <Link
            key={item.rubricId}
            href={`/admin/judging/${item.rubricId}`}
            aria-current={current ? "page" : undefined}
            className={`whitespace-nowrap border-r border-[var(--line)] px-4 py-2 ${current ? "bg-[var(--surface)] font-semibold text-[var(--accent-ink)] shadow-[inset_0_2px_0_var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
          >
            <UiText>{item.title}</UiText>
            <span className="ml-1.5 text-xs font-normal text-[var(--muted)]">
              {item.phase === "SCORING" ? <UiDate value={item.gradingDueAt} /> : <UiText>{item.phase === "MEETING" ? "회의 중" : "확정됨"}</UiText>}
            </span>
          </Link>
        );
      })}
    </UiNav>
  );

  const title = <UiText>{rubric.title}</UiText>;
  const meta = <UiText>{rubric.programName}</UiText>;

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/admin/judging" crumbs={[{ label: rubric.title }]}>
      <ExplorerLayout>
        {phase === "SCORING" ? <AutoRefresh intervalMs={15000} /> : null}
        {board.locked ? (
          <div className="grid gap-3.5">
            <ObjectHeader id="judging-board-title" title={title} meta={meta} finding={status} />
            <JudgeStatusList rubricId={rubric.id} judges={board.judges} reopenable />
            <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"점수는 마감 뒤에 열립니다."}</UiText></p>
          </div>
        ) : (
          <JudgingBoardTable
            // 단계가 바뀌면 입력 상태를 새 서버 값으로 다시 잡는다
            key={phase}
            rubricId={rubric.id}
            maxTotal={rubric.maxTotal}
            teams={board.teams}
            judges={board.judges.map((judge, index) => ({ ...judge, ...board.summary.judges[index] }))}
            rows={board.summary.rows}
            editable={phase === "MEETING"}
            finalize={finalize}
            reopenable={phase === "SCORING"}
            title={title}
            meta={meta}
            status={status}
            tabs={tabs}
          />
        )}
      </ExplorerLayout>
    </AppShell>
  );
}
