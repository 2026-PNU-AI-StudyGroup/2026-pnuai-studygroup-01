"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { saveSheetCellAction, saveSheetNoteAction } from "@/app/advisor/_actions/scoring-sheet-actions";
import { setSheetDirty } from "@/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link";
import type { ScoringPhase } from "@/modules/advisor/domain/scoring-phase";
import type { ScoringSheet, SheetCell } from "@/modules/advisor/domain/sheet-summary";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton, UiInput, UiTextarea } from "@/modules/translation/ui/localized-elements";

type SaveStatus = "saving" | "saved" | "failed";
// 칸 키는 "팀:항목", 메모는 "팀:note"
const NOTE = "note";
const keyOf = (teamId: string, field: string) => `${teamId}:${field}`;
// ADVISOR_NOTE_MAX_LENGTH 와 같다. 그 모듈은 토큰 생성(node crypto)까지 끌고 와 클라이언트에서 부르지 않는다
const NOTE_MAX_LENGTH = 500;

// 빈 칸은 null, 범위 밖이거나 숫자가 아니면 undefined
function parsePoints(raw: string, maxPoints: number): number | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return undefined;
  const points = Number(value);
  return points <= maxPoints ? points : undefined;
}

/** 위원 한 명의 시트. 칸마다 바로 저장하고 줄 끝에 저장 상태를 둔다. */
export function ScoringSheetTable({ rubricId, criteria, teams, cells, notes, judgeId, editable, phase }: {
  rubricId: string;
  criteria: ScoringSheet["rubric"]["criteria"];
  teams: ScoringSheet["teams"];
  cells: SheetCell[];
  notes: ScoringSheet["notes"];
  judgeId: string;
  editable: boolean;
  phase: ScoringPhase;
}) {
  const mine = cells.filter((cell) => cell.judgeId === judgeId);
  const [initial] = useState(() => {
    const saved: Record<string, number | string | null> = {};
    const atDeadline: Record<string, number | null> = {};
    for (const cell of mine) {
      const key = keyOf(cell.teamId, cell.criterionId);
      saved[key] = cell.points;
      atDeadline[key] = cell.changedAfterDeadline ? cell.pointsAtDeadline : cell.points;
    }
    for (const note of notes) if (note.judgeId === judgeId) saved[keyOf(note.teamId, NOTE)] = note.note;
    return { saved, atDeadline };
  });
  const [values, setValues] = useState(() => Object.fromEntries(Object.entries(initial.saved).map(([key, value]) => [key, String(value ?? "")])));
  const [saved, setSaved] = useState(initial.saved);
  const [status, setStatus] = useState<Record<string, SaveStatus | undefined>>({});
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});
  // 서버가 거절한 이유. 줄마다 하나
  const [rejected, setRejected] = useState<Record<string, string | undefined>>({});
  const inputs = useRef(new Map<string, HTMLInputElement>());

  const topicOf = new Map(teams.map((team) => [team.teamId, team.topicId]));
  const maxOf = new Map(criteria.map((criterion) => [criterion.id, criterion.maxPoints]));

  // 메모는 다듬은 글, 점수는 숫자로 바꾼다. 잘못된 값은 undefined
  function valueOf(key: string): number | string | null | undefined {
    const [, field] = key.split(":");
    const raw = values[key] ?? "";
    return field === NOTE ? raw.trim() : parsePoints(raw, maxOf.get(field) ?? 0);
  }
  const savedOf = (key: string) => saved[key] ?? (key.endsWith(`:${NOTE}`) ? "" : null);

  async function send(key: string, value: number | string | null) {
    const [teamId, field] = key.split(":");
    const topicId = topicOf.get(teamId) ?? "";
    const previousValue = savedOf(key);
    setStatus((previous) => ({ ...previous, [key]: "saving" }));
    let result: Awaited<ReturnType<typeof saveSheetCellAction>>;
    try {
      result = field === NOTE
        ? await saveSheetNoteAction({ topicId, rubricId, note: String(value ?? "") })
        : await saveSheetCellAction({ topicId, rubricId, criterionId: field, points: value as number | null });
    } catch {
      // 연결 문제만 다시 보낼 수 있는 실패로 둔다
      setStatus((previous) => ({ ...previous, [key]: "failed" }));
      return;
    }
    if (result.ok) {
      setSaved((previous) => ({ ...previous, [key]: value }));
      setRejected((previous) => ({ ...previous, [teamId]: undefined }));
      setStatus((previous) => ({ ...previous, [key]: "saved" }));
      return;
    }
    // 서버가 거절하면(마감, 확정, 회의 중 비우기) 다시 보내도 소용없어 저장된 값으로 되돌린다
    setValues((previous) => ({ ...previous, [key]: String(previousValue ?? "") }));
    setRejected((previous) => ({ ...previous, [teamId]: result.message }));
    setStatus((previous) => ({ ...previous, [key]: undefined }));
  }

  // 값이 바뀌었을 때만 보낸다. 실패한 칸은 저장된 값과 다르므로 다시 부르면 다시 보낸다
  function commit(key: string) {
    if (!editable) return;
    const value = valueOf(key);
    setInvalid((previous) => ({ ...previous, [key]: value === undefined }));
    if (value === undefined) return;
    if (value === savedOf(key)) {
      if (status[key] === "failed") setStatus((previous) => ({ ...previous, [key]: undefined }));
      return;
    }
    void send(key, value);
  }

  const failedKeys = Object.keys(status).filter((key) => status[key] === "failed");
  const dirty = Object.values(status).includes("saving") || Object.keys(values).some((key) => valueOf(key) !== savedOf(key));

  // 연결이 돌아오면 실패한 칸을 모두 다시 보낸다
  useEffect(() => {
    const retry = () => failedKeys.forEach(commit);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  });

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

  // Enter 는 다음 팀의 같은 항목으로. 포커스가 옮겨 가며 blur 에서 저장한다
  function moveDown(event: KeyboardEvent<HTMLInputElement>, teamIndex: number, criterionId: string) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const next = teams[teamIndex + 1] && inputs.current.get(keyOf(teams[teamIndex + 1].teamId, criterionId));
    if (next) next.focus();
    else event.currentTarget.blur();
  }

  const setValue = (key: string, value: string) => setValues((previous) => ({ ...previous, [key]: value }));

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[0.8125rem]">
        <thead>
          <tr className="text-left text-xs text-[var(--muted)]">
            <th scope="col" className="sticky left-0 z-10 bg-[var(--surface)] px-5 py-2 font-medium"><UiText>{"팀"}</UiText></th>
            {criteria.map((criterion) => (
              <th key={criterion.id} scope="col" className="min-w-[5.5rem] px-2 py-2 font-medium">
                <UiText>{criterion.label}</UiText> <span className="tabular-nums">/ {criterion.maxPoints}</span>
              </th>
            ))}
            <th scope="col" className="px-2 py-2 text-right font-medium"><UiText>{"합계"}</UiText></th>
            <th scope="col" className="min-w-[12rem] px-2 py-2 font-medium"><UiText>{"메모"}</UiText></th>
            <th scope="col" className="px-5 py-2"><span className="sr-only"><UiText>{"저장 상태"}</UiText></span></th>
          </tr>
        </thead>
        <tbody>
          {teams.map((team, teamIndex) => {
            const rowKeys = [...criteria.map((criterion) => keyOf(team.teamId, criterion.id)), keyOf(team.teamId, NOTE)];
            const rowStatus = rowKeys.map((key) => status[key]);
            const rowFailed = rowKeys.filter((key) => status[key] === "failed");
            const total = criteria.reduce((sum, criterion) => {
              const points = valueOf(keyOf(team.teamId, criterion.id));
              return typeof points === "number" ? sum + points : sum;
            }, 0);
            const noteKey = keyOf(team.teamId, NOTE);
            return (
              <tr key={team.teamId} className="border-t border-[var(--line)] align-top">
                <th scope="row" className="sticky left-0 z-10 max-w-[14rem] bg-[var(--surface)] px-5 py-2 text-left font-normal">
                  <Link href={`/advisor/${team.topicId}`} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--ink)] hover:underline">
                    {team.number !== null ? <span className="mr-1 tabular-nums text-[var(--muted)]">{team.number}</span> : null}
                    <UiText>{team.name}</UiText>
                  </Link>
                  <p className="truncate text-xs text-[var(--muted)]"><UiText>{team.projectTitle}</UiText></p>
                </th>
                {criteria.map((criterion) => {
                  const key = keyOf(team.teamId, criterion.id);
                  const current = saved[key] ?? null;
                  const original = initial.atDeadline[key] ?? null;
                  return (
                    <td key={criterion.id} className="px-2 py-2">
                      <UiInput
                        ref={(element) => { if (element) inputs.current.set(key, element); else inputs.current.delete(key); }}
                        type="text"
                        inputMode="numeric"
                        aria-label={`${team.name} ${criterion.label}`}
                        aria-invalid={invalid[key] || undefined}
                        readOnly={!editable}
                        value={values[key] ?? ""}
                        onChange={(event) => setValue(key, event.target.value)}
                        onBlur={() => commit(key)}
                        onKeyDown={(event) => moveDown(event, teamIndex, criterion.id)}
                        className="form-control min-h-[2.125rem] w-16 py-1 text-right text-sm tabular-nums"
                      />
                      {phase === "MEETING" && current !== null && current !== original ? (
                        <p className="mt-0.5 text-[0.6875rem] tabular-nums text-[var(--muted)]">{`${original ?? "—"} → ${current}`}</p>
                      ) : null}
                    </td>
                  );
                })}
                <td className="px-2 py-2 pt-3.5 text-right font-semibold tabular-nums text-[var(--ink)]">{total}</td>
                <td className="px-2 py-2">
                  <UiTextarea
                    rows={1}
                    maxLength={NOTE_MAX_LENGTH}
                    aria-label={`${team.name} 메모`}
                    readOnly={!editable}
                    value={values[noteKey] ?? ""}
                    onChange={(event) => setValue(noteKey, event.target.value)}
                    onBlur={() => commit(noteKey)}
                    className="form-control min-h-[2.125rem] w-full py-1 text-sm"
                  />
                </td>
                <td className="whitespace-nowrap px-5 py-2 pt-3.5 text-xs">
                  {rowFailed.length ? (
                    <UiButton type="button" className="font-medium text-[var(--danger)] hover:underline" onClick={() => rowFailed.forEach(commit)}>
                      <UiText>{"저장 실패 · 다시 시도"}</UiText>
                    </UiButton>
                  ) : rowStatus.includes("saving") ? (
                    <span className="text-[var(--muted)]"><UiText>{"저장 중"}</UiText></span>
                  ) : rowStatus.includes("saved") ? (
                    <span className="text-[var(--success)]"><UiText>{"저장됨"}</UiText></span>
                  ) : null}
                  {rejected[team.teamId] ? (
                    <p role="alert" className="mt-0.5 whitespace-normal text-[var(--danger)]"><UiText>{rejected[team.teamId]}</UiText></p>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
