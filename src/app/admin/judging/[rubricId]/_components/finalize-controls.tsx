"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { finalizeRubricAction, reopenRubricAction } from "@/app/admin/judging/_actions/rubric-finalize-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton } from "@/modules/translation/ui/localized-elements";
import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";

/** 결과 확정과 확정 취소. 성공하면 화면을 다시 읽어 단계와 수정 가능 여부를 갱신한다. */
export function FinalizeControls({ rubricId, mode, unsubmittedJudges = 0 }: { rubricId: string; mode: "finalize" | "reopen"; unsubmittedJudges?: number }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const finalize = mode === "finalize";

  const run = () => {
    setAsking(false);
    startTransition(async () => {
      const result = await (finalize ? finalizeRubricAction : reopenRubricAction)(rubricId);
      if (result.ok) {
        setMessage(null);
        router.refresh();
      } else {
        setMessage(result.message);
      }
    });
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <UiButton type="button" className="button-secondary" disabled={pending} onClick={() => setAsking(true)}>
        <UiText>{finalize ? "결과 확정" : "확정 취소"}</UiText>
      </UiButton>
      {message ? <span role="alert" className="text-xs text-[var(--danger)]"><UiText>{message}</UiText></span> : null}
      <ConfirmationDialog
        open={asking}
        description={!finalize ? "확정을 취소할까요?" : unsubmittedJudges ? `결과를 확정할까요? 제출 안 한 위원 ${unsubmittedJudges}명` : "결과를 확정할까요?"}
        confirmLabel={finalize ? "결과 확정" : "확정 취소"}
        confirmClassName="button-primary"
        onConfirm={run}
        onCancel={() => setAsking(false)}
      />
    </span>
  );
}
