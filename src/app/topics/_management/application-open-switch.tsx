"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setApplicationOpenAction } from "@/app/topics/_management/application-form-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { Toggle } from "@/shared/ui/form-system";

/** 응답 받기 스위치. 구글 폼처럼 누르면 바로 저장된다. */
export function ApplicationOpenSwitch({ programId, enabled }: { programId: string; enabled: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Toggle
        label="응답 받기"
        checked={on}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.checked;
          startTransition(async () => {
            const result = await setApplicationOpenAction(programId, next);
            setMessage(result.ok ? "" : result.message);
            if (result.ok) { setOn(next); router.refresh(); }
          });
        }}
      />
      {message ? <span role="alert" className="text-[0.8125rem] text-[var(--danger)]"><UiText>{message}</UiText></span> : null}
    </span>
  );
}
