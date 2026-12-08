"use client";

import { startTransition, useActionState, useState } from "react";

import { updateProgramJudgesAction } from "@/app/topics/_management/program-actions";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import { ActionBar } from "@/app/topics/_management/program-management-forms";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiInput } from "@/modules/translation/ui/localized-elements";

export type ProgramJudgeCandidate = { id: string; name: string; email: string; role: "PROFESSOR" | "ADMIN"; assigned: boolean };

/** 이미 가입한 교수, 관리자 가운데 심사위원을 체크로 고른다. 담당 관리자 지정과 같은 꼴이다. */
export function ProgramJudgePanel({ programId, candidates }: { programId: string; candidates: ProgramJudgeCandidate[] }) {
  const [state, action, pending] = useActionState(updateProgramJudgesAction, initialProgramActionState);
  const [checked, setChecked] = useState(() => new Set(candidates.filter(({ assigned }) => assigned).map(({ id }) => id)));
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLowerCase();
  // 체크한 사람은 검색과 상관없이 늘 보인다. 누가 심사위원인지 한눈에 남아야 한다.
  const visible = candidates.filter((candidate) => checked.has(candidate.id) || !keyword || `${candidate.name} ${candidate.email}`.toLowerCase().includes(keyword));
  function toggle(id: string, on: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  return (
    // form action 으로 보내면 저장 뒤 양식이 초기화되어 체크가 지워진다. 선택은 state 로 들고 있으니 직접 보낸다.
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => action(formData));
      }}
      aria-busy={pending}
      className="grid gap-3 px-5 pb-4"
    >
      <input type="hidden" name="programId" value={programId} />
      {/* 검색으로 가려진 체크도 함께 보낸다. */}
      {[...checked].filter((id) => !visible.some((candidate) => candidate.id === id)).map((id) => <input key={id} type="hidden" name="judgeIds" value={id} />)}
      {candidates.length === 0 ? (
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"지정할 수 있는 교수, 관리자 계정이 없습니다."}</UiText></p>
      ) : (
        <>
          {candidates.length > 8 ? (
            <UiInput type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="이름이나 이메일로 찾기" aria-label="심사위원 찾기" className="form-control max-w-sm bg-[var(--surface)]" />
          ) : null}
          <fieldset className="grid max-h-80 gap-2.5 overflow-y-auto">
            <legend className="sr-only"><UiText>{"학교 심사위원 선택"}</UiText></legend>
            {visible.map((candidate) => (
              <label key={candidate.id} className="flex min-w-0 items-center gap-2.5 text-sm">
                <UiInput name="judgeIds" type="checkbox" value={candidate.id} checked={checked.has(candidate.id)} onChange={(event) => toggle(candidate.id, event.target.checked)} />
                <span className="font-medium">{candidate.name}</span>
                <span className="text-xs text-[var(--muted)]"><UiText>{candidate.role === "PROFESSOR" ? "교수" : "관리자"}</UiText></span>
                <span className="min-w-0 truncate text-[0.8125rem] text-[var(--muted)]">{candidate.email}</span>
              </label>
            ))}
          </fieldset>
        </>
      )}
      <ActionBar state={state} pending={pending} label="심사위원 저장" />
    </form>
  );
}
