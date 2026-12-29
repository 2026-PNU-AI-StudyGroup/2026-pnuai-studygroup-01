import Link from "next/link";

import type { ProgramArtifactStatusRow } from "@/modules/report/infrastructure/prisma-program-artifact-status-query";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { Pill } from "@/modules/project-program/ui/work-screen";

type Column = { key: string; label: string; filled: (row: ProgramArtifactStatusRow) => boolean; value: (row: ProgramArtifactStatusRow) => string };

const columns: Column[] = [
  { key: "thumbnail", label: "대표 이미지", filled: (row) => row.thumbnail, value: () => "있음" },
  { key: "intro", label: "소개 글", filled: (row) => row.intro, value: () => "있음" },
  { key: "photos", label: "사진", filled: (row) => row.photos > 0, value: (row) => `${row.photos}장` },
  { key: "video", label: "영상", filled: (row) => row.video, value: () => "있음" },
  { key: "documents", label: "자료", filled: (row) => row.documents > 0, value: (row) => `${row.documents}개` },
];

/**
 * 팀 x 결과물 표. 빈 칸이 많은 팀이 위에 온다.
 * 운영자는 위에서부터 훑어 아직 안 올린 팀에 연락한다. 빈 칸은 글자와 색을 같이 쓴다.
 */
export function ProgramArtifactStatusTable({ rows }: { rows: ProgramArtifactStatusRow[] }) {
  if (!rows.length) {
    return (
      <div role="status" className="border-t border-[var(--line)] px-5 py-4 text-[0.8125rem]">
        <p className="font-medium text-[var(--ink)]"><UiText>{"아직 구성된 팀이 없습니다"}</UiText></p>
        <p className="mt-0.5 text-[var(--muted)]"><UiText>{"팀이 확정되면 팀별 결과물 현황이 표로 보입니다."}</UiText></p>
      </div>
    );
  }

  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-[0.8125rem]">
        <thead>
          <tr className="text-left">
            <th scope="col" className="sticky left-0 z-[1] bg-[var(--surface)] px-5 pb-2 align-bottom text-xs font-normal text-[var(--muted)]"><UiText>{"프로젝트"}</UiText></th>
            {columns.map((column) => (
              <th key={column.key} scope="col" className="px-4 pb-2 align-bottom text-xs font-normal text-[var(--muted)] last:pr-5">
                <span className="block font-medium text-[var(--ink)]"><UiText>{column.label}</UiText></span>
                <span className="mt-0.5 block tabular-nums"><UiText>{"올린 팀"}</UiText> {rows.filter(column.filled).length} / {rows.length}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.teamId} className="border-t border-[var(--line)] transition-colors hover:bg-[#fafbfc]">
              <th scope="row" className="sticky left-0 z-[1] max-w-[22rem] bg-[var(--surface)] px-5 py-2.5 text-left font-normal">
                <Link href={`/projects/${row.projectId}/artifacts`} className="block truncate text-sm font-medium text-[var(--ink)] hover:text-[var(--primary)]" title={row.projectTitle}><UiText>{row.projectTitle}</UiText></Link>
                {row.teamName !== row.projectTitle ? <span className="mt-0.5 block truncate text-xs text-[var(--muted)]"><UiText>{row.teamName}</UiText></span> : null}
              </th>
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-2.5 tabular-nums last:pr-5">
                  {column.filled(row)
                    ? <span className="text-[var(--ink)]"><UiText>{column.value(row)}</UiText></span>
                    : <Pill tone="warning">{"없음"}</Pill>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
