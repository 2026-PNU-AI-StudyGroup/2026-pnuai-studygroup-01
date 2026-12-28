"use client";

import { startTransition, useActionState, useState } from "react";

import { updateProgramManagersAction } from "@/app/topics/_management/program-actions";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import { ActionBar } from "@/app/topics/_management/program-management-forms";
import styles from "@/app/topics/_management/program-management.module.css";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiInput } from "@/modules/translation/ui/localized-elements";

export type ProgramManagerCandidate = { id: string; name: string; email: string; assigned: boolean; primary: boolean };

// 예전에는 프로젝트 등록 검토 알림이 관리자로 지정된 모든 교수·선생님에게 갔다.
// 여기서 담당자를 골라 두면 그 프로그램 알림은 담당자에게만 간다. 제목과 설명은 설정 줄의 왼쪽 칸에 있다.
export function ProgramManagerPanel({ programId, candidates }: {
  programId: string;
  candidates: ProgramManagerCandidate[];
}) {
  const [state, action, pending] = useActionState(updateProgramManagersAction, initialProgramActionState);
  const [checked, setChecked] = useState(() => new Set(candidates.filter(({ assigned }) => assigned).map(({ id }) => id)));
  const [primaryId, setPrimaryId] = useState(() => candidates.find(({ primary }) => primary)?.id ?? "");
  function toggle(id: string, on: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  // 대표는 담당자 가운데서만 고른다. 고른 대표를 담당에서 빼면 저장할 때 첫 담당자가 대표가 된다.
  const effectivePrimary = checked.has(primaryId) ? primaryId : candidates.find(({ id }) => checked.has(id))?.id ?? "";
  return <div className={styles.panel}>
    {/* form action 으로 보내면 React 가 저장 뒤 양식을 초기화해 체크가 화면에서 지워진다. 선택은 state 로 들고 있으니 직접 보낸다. */}
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => action(formData));
      }}
      aria-busy={pending}
      className={styles.form}
    >
      <input type="hidden" name="programId" value={programId} />
      <div className={styles.fields}>
        {candidates.length === 0 ? (
          <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"지정할 수 있는 관리자 계정이 없습니다."}</UiText></p>
        ) : (
          <fieldset className="grid gap-2.5">
            <legend className="sr-only"><UiText>{"담당 관리자 선택"}</UiText></legend>
            {candidates.map((candidate) => (
              <div key={candidate.id} className="flex min-w-0 items-center gap-2.5 text-sm">
                <label className="flex min-w-0 flex-1 items-center gap-2.5">
                  <UiInput name="managerIds" type="checkbox" value={candidate.id} checked={checked.has(candidate.id)} onChange={(event) => toggle(candidate.id, event.target.checked)} />
                  <span className="font-medium">{candidate.name}</span>
                  <span className="min-w-0 truncate text-[0.8125rem] text-[var(--muted)]">{candidate.email}</span>
                </label>
                {checked.has(candidate.id) ? (
                  <label className="flex shrink-0 items-center gap-1.5 text-[0.8125rem] text-[var(--muted)]">
                    <UiInput name="primaryManagerId" type="radio" value={candidate.id} checked={effectivePrimary === candidate.id} onChange={() => setPrimaryId(candidate.id)} />
                    <UiText>{"대표 담당 관리자"}</UiText>
                  </label>
                ) : null}
              </div>
            ))}
          </fieldset>
        )}
      </div>
      <ActionBar state={state} pending={pending} label="담당 관리자 저장" />
    </form>
  </div>;
}
