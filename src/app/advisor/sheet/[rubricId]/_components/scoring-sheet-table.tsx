"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";

import { saveSheetAction, submitSheetAction } from "@/app/advisor/_actions/scoring-sheet-actions";
import { setSheetDirty } from "@/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link";
import type { ScoringSheet, SheetCell } from "@/modules/advisor/domain/sheet-summary";
import { cardClass, ObjectHeader, Pill } from "@/modules/project-program/ui/work-screen";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton, UiInput, UiOl } from "@/modules/translation/ui/localized-elements";
import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";

// 칸 키는 "팀:항목", 메모는 "팀:note"
const NOTE = "note";
const keyOf = (teamId: string, field: string) => `${teamId}:${field}`;
// ADVISOR_NOTE_MAX_LENGTH 와 같다. 그 모듈은 토큰 생성(node crypto)까지 끌고 와 클라이언트에서 부르지 않는다
const NOTE_MAX_LENGTH = 500;
const STEPS = ["점수 입력", "저장", "최종 제출"];

// 빈 칸은 null, 범위 밖이거나 숫자가 아니면 undefined
function parsePoints(raw: string, maxPoints: number): number | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return undefined;
  const points = Number(value);
  return points <= maxPoints ? points : undefined;
}

type Notice = { kind: "saved"; empty: number } | { kind: "failed"; message: string };

/** 위원 한 명의 엑셀 같은 시트. 저장 버튼 하나로 바뀐 칸만 보내고, 다 저장하면 최종 제출로 끝낸다. */
export function ScoringSheetTable({ rubricId, criteria, teams, cells, notes, editable, submittedAt: initialSubmittedAt = null, title, meta, deadline, tabs, nextRubric }: {
  rubricId: string;
  criteria: ScoringSheet["rubric"]["criteria"];
  teams: ScoringSheet["teams"];
  cells: SheetCell[];
  notes: ScoringSheet["notes"];
  editable: boolean;
  submittedAt?: Date | null;
  title?: ReactNode;
  meta?: ReactNode;
  deadline?: ReactNode;
  tabs?: ReactNode;
  nextRubric?: { title: string; gradingDueAt: Date };
}) {
  const [saved, setSaved] = useState(() => {
    const initial: Record<string, string> = {};
    for (const cell of cells) initial[keyOf(cell.teamId, cell.criterionId)] = String(cell.points);
    for (const note of notes) initial[keyOf(note.teamId, NOTE)] = note.note;
    return initial;
  });
  const [values, setValues] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [submittedAt, setSubmittedAt] = useState(initialSubmittedAt);
  const [asking, setAsking] = useState(false);
  const inputs = useRef(new Map<string, HTMLInputElement>());

  const pointKeys = teams.flatMap((team) => criteria.map((criterion) => keyOf(team.teamId, criterion.id)));
  const allKeys = [...pointKeys, ...teams.map((team) => keyOf(team.teamId, NOTE))];
  const maxOf = new Map(criteria.map((criterion) => [criterion.id, criterion.maxPoints]));
  const valueOf = (key: string) => (values[key] ?? "").trim();
  const pointsOf = (key: string) => parsePoints(valueOf(key), maxOf.get(key.split(":")[1]) ?? 0);
  const isUnsaved = (key: string) => valueOf(key) !== (saved[key] ?? "").trim();

  const unsaved = allKeys.filter(isUnsaved);
  const hasInvalid = pointKeys.some((key) => pointsOf(key) === undefined);
  const filled = pointKeys.filter((key) => typeof pointsOf(key) === "number").length;
  const totalOf = (teamId: string) => criteria.reduce((sum, criterion) => sum + (pointsOf(keyOf(teamId, criterion.id)) ?? 0), 0);
  const ranking = teams.map((team) => ({ team, total: totalOf(team.teamId) })).sort((a, b) => b.total - a.total);
  const dirty = unsaved.length > 0;
  // 제출하면 마감 전이어도 고칠 수 없다
  const editing = editable && !submittedAt;
  const step = filled < pointKeys.length ? 1 : dirty ? 2 : 3;

  useEffect(() => {
    setSheetDirty(dirty);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      setSheetDirty(false);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  async function save() {
    if (!dirty || hasInvalid || saving) return;
    const topicOf = new Map(teams.map((team) => [team.teamId, team.topicId]));
    const sent = Object.fromEntries(unsaved.map((key) => [key, valueOf(key)]));
    const changedCells = unsaved.filter((key) => !key.endsWith(`:${NOTE}`)).map((key) => {
      const [teamId, criterionId] = key.split(":");
      return { topicId: topicOf.get(teamId) ?? "", criterionId, points: pointsOf(key) ?? null };
    });
    const changedNotes = unsaved.filter((key) => key.endsWith(`:${NOTE}`)).map((key) => ({ topicId: topicOf.get(key.split(":")[0]) ?? "", note: sent[key] }));
    setSaving(true);
    try {
      const result = await saveSheetAction({ rubricId, cells: changedCells, notes: changedNotes });
      if (result.ok) {
        // 보내는 동안 다시 고친 칸은 노랗게 남도록 보낸 값만 저장된 값으로 둔다
        setSaved((previous) => ({ ...previous, ...sent }));
        setNotice({ kind: "saved", empty: pointKeys.length - filled });
      } else {
        setNotice({ kind: "failed", message: result.message });
      }
    } catch {
      setNotice({ kind: "failed", message: "저장 실패 · 다시 시도" });
    } finally {
      setSaving(false);
    }
  }

  async function submit() {
    setAsking(false);
    if (step !== 3 || saving) return;
    setSaving(true);
    try {
      const result = await submitSheetAction(rubricId);
      if (result.ok) setSubmittedAt(new Date());
      else setNotice({ kind: "failed", message: result.message });
    } catch {
      setNotice({ kind: "failed", message: "제출 실패 · 다시 시도" });
    } finally {
      setSaving(false);
    }
  }

  const setValue = (key: string, value: string) => setValues((previous) => ({ ...previous, [key]: value }));

  // 점수 칸을 엑셀처럼 한 줄로 늘어놓고 옮긴다. Enter 는 아래, Tab 은 오른쪽(줄 끝에서 다음 줄로), 좌우 방향키는 줄 끝에서 멈춘다
  function move(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.nativeEvent.isComposing || event.shiftKey) return;
    const offset = { ArrowRight: 1, Tab: 1, ArrowLeft: -1, ArrowDown: criteria.length, Enter: criteria.length, ArrowUp: -criteria.length }[event.key];
    const rowOf = (at: number) => Math.floor(at / criteria.length);
    const leavesRow = (event.key === "ArrowRight" || event.key === "ArrowLeft") && offset !== undefined && rowOf(index + offset) !== rowOf(index);
    const next = offset === undefined || leavesRow ? undefined : inputs.current.get(pointKeys[index + offset]);
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  // 엑셀에서 복사한 블록을 이 칸부터 채운다. 시트 밖으로 넘치는 부분은 버린다
  function paste(event: ClipboardEvent<HTMLInputElement>, teamIndex: number, criterionIndex: number) {
    event.preventDefault();
    const rows = event.clipboardData.getData("text").replace(/\r?\n$/, "").split(/\r?\n/).map((line) => line.split("\t"));
    setValues((previous) => {
      const next = { ...previous };
      rows.forEach((row, rowOffset) => row.forEach((value, columnOffset) => {
        const team = teams[teamIndex + rowOffset];
        const criterion = criteria[criterionIndex + columnOffset];
        if (team && criterion) next[keyOf(team.teamId, criterion.id)] = value.trim();
      }));
      return next;
    });
  }

  const cellClass = "h-[2.125rem] border border-[var(--line)] p-0";
  const headClass = "border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-1 text-xs font-medium text-[var(--muted)]";

  const table = (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[0.8125rem] tabular-nums">
        <thead>
          <tr>
            <th scope="col" className={`${headClass} w-9`}><span className="sr-only"><UiText>{"번호"}</UiText></span></th>
            <th scope="col" className={`${headClass} text-left`}><UiText>{"팀"}</UiText></th>
            <th scope="col" className={`${headClass} text-left`}><UiText>{"프로젝트"}</UiText></th>
            {criteria.map((criterion) => (
              <th key={criterion.id} scope="col" className={`${headClass} min-w-[4.5rem]`}>
                <UiText>{criterion.label}</UiText>
                <span className="block font-normal">{criterion.maxPoints}</span>
              </th>
            ))}
            <th scope="col" className={headClass}>
              <UiText>{"합계"}</UiText>
              <span className="block font-normal">{criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0)}</span>
            </th>
            <th scope="col" className={`${headClass} min-w-[11rem] text-left`}><UiText>{"메모"}</UiText></th>
          </tr>
        </thead>
        <tbody>
          {teams.map((team, teamIndex) => {
            const noteKey = keyOf(team.teamId, NOTE);
            return (
              <tr key={team.teamId}>
                <td className={`${cellClass} bg-[var(--surface-subtle)] text-center text-xs text-[var(--muted)]`}>{teamIndex + 1}</td>
                <th scope="row" className={`${cellClass} px-2.5 text-left font-medium`}>
                  <Link href={`/advisor/${team.topicId}`} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-[var(--ink)] hover:underline">
                    {team.number !== null ? <span className="mr-1 text-[var(--muted)]">{team.number}</span> : null}
                    <UiText>{team.name}</UiText>
                  </Link>
                </th>
                <td className={`${cellClass} max-w-[15rem] truncate px-2.5 text-[var(--muted)]`}><UiText>{team.projectTitle}</UiText></td>
                {criteria.map((criterion, criterionIndex) => {
                  const key = keyOf(team.teamId, criterion.id);
                  const invalid = pointsOf(key) === undefined;
                  const changed = isUnsaved(key);
                  return (
                    <td
                      key={criterion.id}
                      data-unsaved={changed || undefined}
                      className={`${cellClass} text-center focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[var(--accent)] ${invalid ? "bg-[var(--danger-subtle)]" : changed ? "bg-[var(--warning-subtle)]" : ""}`}
                    >
                      {editing ? (
                        <UiInput
                          ref={(element) => { if (element) inputs.current.set(key, element); else inputs.current.delete(key); }}
                          type="text"
                          inputMode="numeric"
                          aria-label={`${team.name} ${criterion.label}`}
                          aria-invalid={invalid || undefined}
                          value={values[key] ?? ""}
                          onChange={(event) => setValue(key, event.target.value)}
                          onKeyDown={(event) => move(event, teamIndex * criteria.length + criterionIndex)}
                          onPaste={(event) => paste(event, teamIndex, criterionIndex)}
                          className="h-[2.125rem] w-full bg-transparent text-center"
                        />
                      ) : (values[key] ?? "")}
                    </td>
                  );
                })}
                <td className={`${cellClass} bg-[var(--surface-subtle)] px-2 text-center font-semibold text-[var(--ink)]`}>{totalOf(team.teamId)}</td>
                <td data-unsaved={isUnsaved(noteKey) || undefined} className={`${cellClass} focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[var(--accent)] ${isUnsaved(noteKey) ? "bg-[var(--warning-subtle)]" : ""}`}>
                  {editing ? (
                    <UiInput
                      type="text"
                      maxLength={NOTE_MAX_LENGTH}
                      aria-label={`${team.name} 메모`}
                      value={values[noteKey] ?? ""}
                      onChange={(event) => setValue(noteKey, event.target.value)}
                      className="h-[2.125rem] w-full bg-transparent px-2"
                    />
                  ) : <span className="px-2"><UiText>{values[noteKey] ?? ""}</UiText></span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="@container grid gap-3.5">
      <ObjectHeader
        id="scoring-sheet-title"
        title={title}
        meta={meta}
        finding={(
          <span className="inline-flex flex-wrap items-center gap-2">
            {deadline}
            {editing ? <Pill tone={dirty ? "warning" : "plain"}>{`미저장 항목 ${unsaved.length}개`}</Pill> : null}
          </span>
        )}
        actions={editing ? (
          <>
            <UiButton type="button" className="button-primary" disabled={!dirty || hasInvalid || saving} onClick={() => void save()}>
              <UiText>{"저장"}</UiText>
            </UiButton>
            <UiButton type="button" className="button-primary" disabled={step !== 3 || saving} onClick={() => setAsking(true)}>
              <UiText>{"최종 제출"}</UiText>
            </UiButton>
          </>
        ) : null}
      />
      <ConfirmationDialog
        open={asking}
        description="제출하면 수정할 수 없습니다"
        confirmLabel="최종 제출"
        confirmClassName="button-primary"
        onConfirm={() => void submit()}
        onCancel={() => setAsking(false)}
      />

      {editing ? (
        <UiOl aria-label="심사 단계" className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
          {STEPS.map((label, index) => (
            <li
              key={label}
              aria-current={step === index + 1 ? "step" : undefined}
              className={`flex items-center gap-1.5 ${step === index + 1 ? "font-semibold text-[var(--accent-ink)]" : "text-[var(--muted)]"}`}
            >
              {index ? <span aria-hidden="true" className="text-[var(--muted)]">{"→"}</span> : null}
              <span className={`rounded-full px-2.5 py-1 ${step === index + 1 ? "bg-[var(--accent-subtle)]" : ""}`}>
                {"①②③"[index]} <UiText>{label}</UiText>
              </span>
            </li>
          ))}
        </UiOl>
      ) : null}

      {notice?.kind === "saved" && !submittedAt ? (
        <p role="status" className="rounded-[var(--radius-panel)] bg-[var(--success-subtle)] px-3.5 py-2.5 text-sm text-[#14532d]">
          <UiText>{"저장했습니다"}</UiText>{" · "}
          {notice.empty ? (
            <><UiText>{`미입력 ${notice.empty}개`}</UiText>{" · "}<UiText>{"미입력 항목은 0점"}</UiText></>
          ) : (
            <>
              <UiText>{"모든 항목 입력 완료"}</UiText>
              {nextRubric ? <>{" · "}<UiText>{"다음 심사"}</UiText> <UiText>{nextRubric.title}</UiText> <UiDate value={nextRubric.gradingDueAt} /></> : null}
            </>
          )}
        </p>
      ) : notice?.kind === "failed" ? (
        <p role="alert" className="rounded-[var(--radius-panel)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-sm text-[#831c1e]"><UiText>{notice.message}</UiText></p>
      ) : null}

      {submittedAt ? (
        <section aria-labelledby="scoring-sheet-done" className={`${cardClass} overflow-hidden`}>
          <div className="grid gap-1.5 px-6 py-8 text-center">
            <h2 id="scoring-sheet-done" className="text-xl font-semibold text-[var(--ink)]"><UiText>{"심사가 완료되었습니다"}</UiText></h2>
            <p className="text-[var(--muted)]"><UiText>{"고생 많으셨습니다"}</UiText></p>
          </div>
          <details className="border-t border-[var(--line)]">
            <summary className="cursor-pointer px-3.5 py-2.5 text-[0.8125rem] font-medium text-[var(--ink)]"><UiText>{"내가 준 점수"}</UiText></summary>
            {table}
          </details>
          {nextRubric ? (
            <p className="border-t border-[var(--line)] px-3.5 py-2.5 text-[0.8125rem] text-[var(--muted)]">
              <UiText>{"다음 심사"}</UiText> <UiText>{nextRubric.title}</UiText> <UiDate value={nextRubric.gradingDueAt} />
            </p>
          ) : null}
          {tabs}
        </section>
      ) : (
        <div className="grid items-start gap-3.5 @min-[56.25rem]:grid-cols-[minmax(0,1fr)_17rem]">
          <div className={`${cardClass} overflow-hidden`}>
            {table}
            {tabs}
          </div>

          <aside aria-labelledby="scoring-sheet-summary" className={`${cardClass} p-3.5 @min-[56.25rem]:sticky @min-[56.25rem]:top-3`}>
            <h2 id="scoring-sheet-summary" className="text-sm font-semibold text-[var(--ink)]"><UiText>{"내 채점 현황"}</UiText></h2>
            <p className="mt-2 text-[0.8125rem] tabular-nums text-[var(--muted)]"><UiText>{`${filled} / ${pointKeys.length}개 항목`}</UiText></p>
            <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${pointKeys.length ? (filled / pointKeys.length) * 100 : 0}%` }} />
            </div>
            <UiOl aria-label="합계 순위" className="mt-3 text-[0.8125rem] tabular-nums">
              {ranking.map(({ team, total }, index) => (
                <li key={team.teamId} className="flex h-[1.875rem] items-center gap-2 border-t border-[var(--line)]">
                  <span className="w-5 text-[var(--muted)]">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate"><UiText>{team.name}</UiText></span>
                  <span className="font-semibold">{total}</span>
                </li>
              ))}
            </UiOl>
          </aside>
        </div>
      )}
    </div>
  );
}
