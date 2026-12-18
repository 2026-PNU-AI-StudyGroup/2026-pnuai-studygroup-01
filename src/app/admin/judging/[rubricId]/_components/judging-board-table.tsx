"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from "react";

import { saveAdjustedTotalsAction } from "@/app/admin/judging/_actions/judging-actions";
import { reopenSubmissionAction } from "@/app/admin/judging/_actions/rubric-finalize-actions";
import { FinalizeControls } from "@/app/admin/judging/[rubricId]/_components/finalize-controls";
import { rankDescending, type JudgingRow } from "@/modules/advisor/domain/judging-board";
import { cardClass, ObjectHeader } from "@/modules/project-program/ui/work-screen";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton, UiInput, UiUl } from "@/modules/translation/ui/localized-elements";

const keyOf = (teamId: string, judgeId: string) => `${teamId}:${judgeId}`;

// 빈 칸은 null(원래 합으로 되돌림), 범위 밖이거나 숫자가 아니면 undefined
function parseTotal(raw: string, maxTotal: number): number | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return undefined;
  return Number(value) <= maxTotal ? Number(value) : undefined;
}

type Notice = { kind: "saved" } | { kind: "failed"; message: string };

/** 관리자 총합표. 팀 × 위원 합계, 평균, 순위. 마감 뒤 확정 전에는 위원 합계를 고쳐 저장 버튼으로 한 번에 보낸다. */
export function JudgingBoardTable({ rubricId, maxTotal, teams, judges, rows, editable, finalize, reopenable, title, meta, status, tabs }: {
  rubricId: string;
  maxTotal: number;
  teams: Array<{ teamId: string; number: number | null; name: string; projectTitle: string }>;
  judges: Array<{ id: string; name: string; savedAt: Date | null; submittedAt: Date | null; filled: number; totalCells: number }>;
  rows: JudgingRow[];
  editable: boolean;
  finalize: "finalize" | "reopen" | null;
  /** 마감 전이면 제출한 위원의 "제출 취소"를 보인다 */
  reopenable: boolean;
  title?: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  tabs?: ReactNode;
}) {
  const cellOf = new Map(rows.flatMap((row) => row.cells.map((cell) => [keyOf(row.teamId, cell.judgeId), cell] as const)));
  const [saved, setSaved] = useState(() => Object.fromEntries([...cellOf].map(([key, cell]) => [key, String(cell.total)])));
  const [values, setValues] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const router = useRouter();
  const [reopening, startReopen] = useTransition();

  const keys = teams.flatMap((team) => judges.map((judge) => keyOf(team.teamId, judge.id)));
  const valueOf = (key: string) => (values[key] ?? "").trim();
  const originalOf = (key: string) => cellOf.get(key)?.original ?? 0;
  // 고칠 수 없는 화면은 새로 읽은 서버 값을 그대로 보인다(마감 전 자동 새로 고침)
  const totalOf = (key: string) => editable ? (parseTotal(valueOf(key), maxTotal) ?? originalOf(key)) : (cellOf.get(key)?.total ?? 0);
  const unsaved = keys.filter((key) => valueOf(key) !== (saved[key] ?? "").trim());
  const hasInvalid = keys.some((key) => parseTotal(valueOf(key), maxTotal) === undefined);
  const dirty = unsaved.length > 0;

  const averages = teams.map((team) => judges.length ? judges.reduce((sum, judge) => sum + totalOf(keyOf(team.teamId, judge.id)), 0) / judges.length : 0);
  const ranks = rankDescending(averages);
  const unsubmittedJudges = judges.filter((judge) => !judge.submittedAt).length;

  async function save() {
    if (!dirty || hasInvalid || saving) return;
    const sent = Object.fromEntries(unsaved.map((key) => [key, valueOf(key)]));
    const entries = unsaved.map((key) => {
      const [teamId, judgeId] = key.split(":");
      return { teamId, judgeId, total: parseTotal(sent[key], maxTotal) ?? null };
    });
    setSaving(true);
    try {
      const result = await saveAdjustedTotalsAction({ rubricId, entries });
      if (result.ok) {
        // 비운 칸은 원래 합으로 돌아갔으니 그 값을 보인다
        const restored = Object.fromEntries(entries.filter((entry) => entry.total === null).map(({ teamId, judgeId }) => [keyOf(teamId, judgeId), String(originalOf(keyOf(teamId, judgeId)))]));
        setSaved((previous) => ({ ...previous, ...sent, ...restored }));
        setValues((previous) => ({ ...previous, ...restored }));
        setNotice({ kind: "saved" });
      } else {
        setNotice({ kind: "failed", message: result.message });
      }
    } catch {
      setNotice({ kind: "failed", message: "저장 실패 · 다시 시도" });
    } finally {
      setSaving(false);
    }
  }

  const reopen = (judgeId: string) => startReopen(async () => {
    const result = await reopenSubmissionAction({ rubricId, judgeId });
    if (result.ok) router.refresh();
    else setNotice({ kind: "failed", message: result.message });
  });

  // 판정 시트와 같은 키: 방향키, Enter 는 아래, Tab 은 오른쪽
  function move(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.nativeEvent.isComposing || event.shiftKey) return;
    const step = { ArrowRight: 1, Tab: 1, ArrowLeft: -1, ArrowDown: judges.length, Enter: judges.length, ArrowUp: -judges.length }[event.key];
    const next = step === undefined ? undefined : inputs.current.get(keys[index + step]);
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  const cellClass = "h-[2.125rem] border border-[var(--line)] p-0";
  const headClass = "border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-1 text-xs font-medium text-[var(--muted)]";

  return (
    <div className="grid gap-3.5">
      <ObjectHeader
        id="judging-board-title"
        title={title}
        meta={meta}
        finding={status}
        actions={editable || finalize ? (
          <>
            {editable ? (
              <UiButton type="button" className="button-primary" disabled={!dirty || hasInvalid || saving} onClick={() => void save()}>
                <UiText>{"저장"}</UiText>
              </UiButton>
            ) : null}
            {finalize ? <FinalizeControls rubricId={rubricId} mode={finalize} unsubmittedJudges={unsubmittedJudges} /> : null}
          </>
        ) : null}
      />

      {notice?.kind === "saved" ? (
        <p role="status" className="rounded-[var(--radius-panel)] bg-[var(--success-subtle)] px-3.5 py-2.5 text-sm text-[#14532d]"><UiText>{"저장했습니다"}</UiText></p>
      ) : notice?.kind === "failed" ? (
        <p role="alert" className="rounded-[var(--radius-panel)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-sm text-[#831c1e]"><UiText>{notice.message}</UiText></p>
      ) : null}

      <UiUl aria-label="위원 상태" className="flex flex-wrap gap-2">
        {judges.map((judge) => (
          <li key={judge.id} className={`${cardClass} px-3 py-2 text-[0.8125rem]`}>
            <span className="font-medium text-[var(--ink)]"><UiText>{judge.name}</UiText></span>
            {judge.submittedAt ? (
              <span className="flex items-center gap-2 text-xs tabular-nums text-[var(--muted)]">
                <span><UiText>{"제출함"}</UiText>{" · "}<UiDate value={judge.submittedAt} mode="dateTime" /></span>
                {reopenable ? (
                  <UiButton type="button" className="text-[var(--accent-ink)] underline disabled:opacity-50" disabled={reopening} onClick={() => reopen(judge.id)}>
                    <UiText>{"제출 취소"}</UiText>
                  </UiButton>
                ) : null}
              </span>
            ) : judge.savedAt ? (
              <span className="block text-xs tabular-nums text-[var(--muted)]">
                <UiText>{"저장함"}</UiText>{" · "}<UiDate value={judge.savedAt} mode="dateTime" />{" · "}<UiText>{`${judge.filled}/${judge.totalCells}칸`}</UiText>
              </span>
            ) : (
              <span className="block text-xs text-[var(--warning-ink)]"><UiText>{"저장 안 함 · 0점"}</UiText></span>
            )}
          </li>
        ))}
      </UiUl>

      <div className={`${cardClass} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[0.8125rem] tabular-nums">
            <thead>
              <tr>
                <th scope="col" className={`${headClass} w-9`}><span className="sr-only"><UiText>{"번호"}</UiText></span></th>
                <th scope="col" className={`${headClass} text-left`}><UiText>{"팀"}</UiText></th>
                <th scope="col" className={`${headClass} text-left`}><UiText>{"프로젝트"}</UiText></th>
                {judges.map((judge) => (
                  <th key={judge.id} scope="col" className={`${headClass} min-w-[4.5rem]`}>
                    <UiText>{judge.name}</UiText>
                    <span className="block font-normal">{maxTotal}</span>
                  </th>
                ))}
                <th scope="col" className={headClass}><UiText>{"평균"}</UiText></th>
                <th scope="col" className={headClass}><UiText>{"순위"}</UiText></th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team, teamIndex) => (
                <tr key={team.teamId}>
                  <td className={`${cellClass} bg-[var(--surface-subtle)] text-center text-xs text-[var(--muted)]`}>{teamIndex + 1}</td>
                  <th scope="row" className={`${cellClass} whitespace-nowrap px-2.5 text-left font-medium`}>
                    {team.number !== null ? <span className="mr-1 text-[var(--muted)]">{team.number}</span> : null}
                    <UiText>{team.name}</UiText>
                  </th>
                  <td className={`${cellClass} max-w-[15rem] truncate px-2.5 text-[var(--muted)]`}><UiText>{team.projectTitle}</UiText></td>
                  {judges.map((judge, judgeIndex) => {
                    const key = keyOf(team.teamId, judge.id);
                    const invalid = editable && parseTotal(valueOf(key), maxTotal) === undefined;
                    const total = totalOf(key);
                    const original = originalOf(key);
                    const adjusted = editable ? total !== original : Boolean(cellOf.get(key)?.adjusted);
                    const changed = editable && unsaved.includes(key);
                    const zero = !judge.savedAt && !adjusted;
                    return (
                      <td
                        key={judge.id}
                        data-unsaved={changed || undefined}
                        className={`${cellClass} text-center focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[var(--accent)] ${invalid ? "bg-[var(--danger-subtle)]" : adjusted || changed ? "bg-[var(--warning-subtle)]" : ""} ${zero ? "text-[var(--muted)]" : ""}`}
                      >
                        {editable ? (
                          <UiInput
                            ref={(element) => { if (element) inputs.current.set(key, element); else inputs.current.delete(key); }}
                            type="text"
                            inputMode="numeric"
                            aria-label={`${team.name} ${judge.name}`}
                            aria-invalid={invalid || undefined}
                            value={values[key] ?? ""}
                            onChange={(event) => setValues((previous) => ({ ...previous, [key]: event.target.value }))}
                            onKeyDown={(event) => move(event, teamIndex * judges.length + judgeIndex)}
                            className="h-[1.375rem] w-full bg-transparent text-center"
                          />
                        ) : total}
                        {adjusted ? <small className="block text-[0.625rem] leading-none text-[var(--muted)]"><UiText>{`원래 ${original}`}</UiText></small> : null}
                      </td>
                    );
                  })}
                  <td className={`${cellClass} bg-[var(--surface-subtle)] px-2 text-center font-semibold text-[var(--ink)]`}>{averages[teamIndex].toFixed(1)}</td>
                  <td className={`${cellClass} bg-[var(--surface-subtle)] px-2 text-center font-semibold text-[var(--ink)]`}>{ranks[teamIndex]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tabs}
      </div>
    </div>
  );
}
