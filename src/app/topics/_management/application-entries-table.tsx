import Link from "next/link";

import { Pill } from "@/modules/project-program/ui/work-screen";
import { ENTRY_STATUS_LABEL } from "@/modules/program-application/domain/application-export";
import type { AdminEntryRow } from "@/modules/program-application/infrastructure/prisma-application-admin";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";

/** 받은 화면 입력 신청서. 줄을 누르면 신청서 한 장. */
export function ApplicationEntriesTable({ rows }: { rows: AdminEntryRow[] }) {
  if (!rows.length) return <p className="px-5 pb-4 text-[0.8125rem] text-[var(--muted)]"><UiText>{"아직 받은 신청서가 없습니다"}</UiText></p>;
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-[0.8125rem]">
        <thead>
          <tr className="text-left text-xs text-[var(--muted)]">
            <th scope="col" className="px-5 pb-2 font-normal"><UiText>{"대표"}</UiText></th>
            <th scope="col" className="px-4 pb-2 font-normal"><UiText>{"방식"}</UiText></th>
            <th scope="col" className="px-4 pb-2 font-normal"><UiText>{"서명"}</UiText></th>
            <th scope="col" className="px-4 pb-2 font-normal"><UiText>{"상태"}</UiText></th>
            <th scope="col" className="px-4 pb-2 pr-5 font-normal"><UiText>{"제출 일시"}</UiText></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-[var(--line)]">
              <th scope="row" className="px-5 py-2.5 text-left font-medium">
                <Link href={`/applications/entries/${row.id}`} className="text-[var(--ink)] hover:text-[var(--primary)] hover:underline">{row.leaderName}</Link>
                {row.isTestAccount ? <> <Pill tone="plain">{"임시"}</Pill></> : null}
              </th>
              <td className="px-4 py-2.5"><UiText>{row.kind === "TEAM" ? `팀 ${row.memberCount}명` : "개인"}</UiText></td>
              <td className="px-4 py-2.5 tabular-nums">{row.signedCount}/{row.memberCount}</td>
              <td className="px-4 py-2.5">
                {row.closedIncomplete
                  ? <Pill tone="warning">{"미완료"}</Pill>
                  : <Pill tone={row.status === "SUBMITTED" ? "success" : row.status === "CANCELED" ? "plain" : "accent"}>{ENTRY_STATUS_LABEL[row.status]}</Pill>}
              </td>
              <td className="px-4 py-2.5 pr-5 tabular-nums">{row.submittedAt ? <UiDate value={row.submittedAt} mode="dateTime" /> : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
