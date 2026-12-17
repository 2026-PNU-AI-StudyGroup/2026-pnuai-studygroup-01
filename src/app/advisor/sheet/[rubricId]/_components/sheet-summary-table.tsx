import Link from "next/link";

import { FinalizeControls } from "@/app/advisor/sheet/[rubricId]/_components/finalize-controls";
import { summarizeSheet, type ScoringSheet } from "@/modules/advisor/domain/sheet-summary";
import { Pill } from "@/modules/project-program/ui/work-screen";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { AutoRefresh } from "@/shared/ui/auto-refresh";

const fmt = (value: number) => String(Math.round(value * 10) / 10);

export function SheetSummaryTable({ sheet, now }: { sheet: ScoringSheet; now: Date }) {
  const { rubric, viewer, phase, teams, judges } = sheet;
  const rows = summarizeSheet(sheet);
  const teamOf = new Map(teams.map((team) => [team.teamId, team]));
  // 평균 내림차순, 평균이 없는 팀은 맨 뒤
  const sorted = [...rows].sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
  const itemCount = rubric.criteria.length;
  const canReopen = viewer.canFinalize && rubric.finalizedAt !== null && rubric.programEndsAt.getTime() > now.getTime();

  return (
    <div className="grid gap-3">
      {!viewer.isJudge && phase === "SCORING" ? <AutoRefresh intervalMs={15_000} /> : null}
      {viewer.isAdmin ? (
        <div className="flex flex-wrap gap-2 px-5">
          {judges.map((judge) => (
            <Pill key={judge.id} tone="plain">
              <UiText>{`${judge.name} ${rows.filter((row) => row.totals.some((entry) => entry.judgeId === judge.id && entry.total !== null)).length}/${teams.length}팀`}</UiText>
            </Pill>
          ))}
        </div>
      ) : null}
      <div className="overflow-x-auto px-5">
        <table className="w-full text-[0.8125rem]">
          <thead>
            <tr className="text-left text-[var(--muted)]">
              <th scope="col" className="py-2 pr-3 font-medium"><UiText>{"팀"}</UiText></th>
              {judges.map((judge) => <th key={judge.id} scope="col" className="py-2 pr-3 text-right font-medium"><UiText>{judge.name}</UiText></th>)}
              <th scope="col" className="py-2 pr-3 text-right font-medium"><UiText>{"평균"}</UiText></th>
              <th scope="col" className="py-2 text-right font-medium"><UiText>{"차이"}</UiText></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const team = teamOf.get(row.teamId);
              return (
                <tr key={row.teamId} className="border-t border-[var(--line)] align-top">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    <UiText>{team ? `${team.number ?? ""} ${team.name}`.trim() : ""}</UiText>
                    {team?.projectTitle ? <span className="block text-xs font-normal text-[var(--muted)]"><UiText>{team.projectTitle}</UiText></span> : null}
                  </th>
                  {row.totals.map((entry) => (
                    <td key={entry.judgeId} className="py-2 pr-3 text-right tabular-nums">
                      {entry.total !== null ? fmt(entry.total) : <span className="text-[var(--muted)] opacity-60">{`${entry.filled}/${itemCount}`}</span>}
                      {entry.originalTotal !== null ? <span className="block text-xs text-[var(--muted)]"><UiText>{`원래 ${fmt(entry.originalTotal)}`}</UiText></span> : null}
                    </td>
                  ))}
                  <td className="py-2 pr-3 text-right font-medium tabular-nums">{row.average !== null ? fmt(row.average) : ""}</td>
                  <td className="py-2 text-right tabular-nums">
                    {row.gap !== null ? fmt(row.gap) : ""}
                    {row.gapLarge && row.gap !== null ? <span className="block"><Pill tone="warning"><UiText>{`차이 큼 ${fmt(row.gap)}`}</UiText></Pill></span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-5 pb-3 text-[0.8125rem]">
        {viewer.canFinalize && phase === "MEETING" ? <FinalizeControls rubricId={rubric.id} mode="finalize" /> : null}
        {canReopen ? <FinalizeControls rubricId={rubric.id} mode="reopen" /> : null}
        {viewer.isAdmin ? (
          <>
            <span className="text-[var(--muted)]"><UiText>{"시상은 집계표에서 적습니다"}</UiText></span>
            <Link href={`/topics/manage/${rubric.programId}/results`} className="font-medium text-[var(--accent-ink)] underline"><UiText>{"집계표"}</UiText></Link>
          </>
        ) : null}
      </div>
    </div>
  );
}
