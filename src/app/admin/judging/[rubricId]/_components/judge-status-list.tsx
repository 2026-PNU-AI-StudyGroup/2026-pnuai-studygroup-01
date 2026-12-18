"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { reopenSubmissionAction } from "@/app/admin/judging/_actions/rubric-finalize-actions";
import { cardClass } from "@/modules/project-program/ui/work-screen";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton, UiUl } from "@/modules/translation/ui/localized-elements";

/** 위원마다 저장, 제출 상태. 점수가 잠긴 화면에서도 제출 취소를 할 수 있게 표와 떼어 둔다. */
export function JudgeStatusList({ rubricId, judges, reopenable }: {
  rubricId: string;
  /** 칸 수는 점수를 읽는 화면에서만 싣는다 */
  judges: Array<{ id: string; name: string; savedAt: Date | null; submittedAt: Date | null; filled?: number; totalCells?: number }>;
  /** 마감 전이면 제출한 위원의 "제출 취소"를 보인다 */
  reopenable: boolean;
}) {
  const router = useRouter();
  const [reopening, startReopen] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const reopen = (judgeId: string) => startReopen(async () => {
    const result = await reopenSubmissionAction({ rubricId, judgeId });
    if (result.ok) router.refresh();
    else setError(result.message);
  });

  return (
    <>
      {error ? <p role="alert" className="rounded-[var(--radius-panel)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-sm text-[#831c1e]"><UiText>{error}</UiText></p> : null}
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
                <UiText>{"저장함"}</UiText>{" · "}<UiDate value={judge.savedAt} mode="dateTime" />
                {judge.totalCells !== undefined ? <>{" · "}<UiText>{`${judge.filled}/${judge.totalCells}칸`}</UiText></> : null}
              </span>
            ) : (
              <span className="block text-xs text-[var(--warning-ink)]"><UiText>{"저장 안 함 · 0점"}</UiText></span>
            )}
          </li>
        ))}
      </UiUl>
    </>
  );
}
