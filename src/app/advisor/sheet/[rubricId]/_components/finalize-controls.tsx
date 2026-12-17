"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { finalizeRubricAction, reopenRubricAction } from "@/app/advisor/_actions/rubric-finalize-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton } from "@/modules/translation/ui/localized-elements";
import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";

/** 점수 확정과 확정 취소. 성공하면 화면을 다시 읽어 단계와 수정 가능 여부를 갱신한다. */
export function FinalizeControls({ rubricId, mode }: { rubricId: string; mode: "finalize" | "reopen" }) {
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
      <UiButton type="button" className="button-primary button-compact" disabled={pending} onClick={() => setAsking(true)}>
        <UiText>{finalize ? "점수 확정" : "확정 취소"}</UiText>
      </UiButton>
      {message ? <span role="alert" className="text-xs text-[var(--danger)]"><UiText>{message}</UiText></span> : null}
      <ConfirmationDialog
        open={asking}
        description={finalize ? "점수를 확정할까요? 확정 뒤에는 위원이 점수를 고칠 수 없습니다." : "확정을 취소할까요? 위원이 다시 점수를 고칠 수 있습니다."}
        confirmLabel={finalize ? "점수 확정" : "확정 취소"}
        confirmClassName="button-primary"
        onConfirm={run}
        onCancel={() => setAsking(false)}
      />
    </span>
  );
}
