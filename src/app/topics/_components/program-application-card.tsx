"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { submitProgramApplicationAction } from "@/app/topics/_actions/application-actions";
import { uploadStoredFile } from "@/modules/file/ui/upload-file";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { FileInput } from "@/shared/ui/form-system";

export function ProgramApplicationCard({ programId, open, endsAt, templateFileId, submitted }: {
  programId: string;
  open: boolean;
  endsAt: Date | null;
  templateFileId: string | null;
  submitted: { submittedAt: Date; fileId: string; originalName: string } | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const uploadId = await uploadStoredFile({ programId, purpose: "APPLICATION_FORM" }, file);
      const result = await submitProgramApplicationAction(programId, uploadId);
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      }
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "신청서를 내지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="program-application-title" className="grid gap-3 rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="program-application-title" className="text-sm font-semibold text-[var(--ink)]"><UiText>{"참가 신청서"}</UiText></h2>
        <span className="text-xs text-[var(--muted)] tabular-nums">
          {open ? (endsAt ? <><UiDate value={endsAt} mode="dateTime" />{" "}<UiText>{"마감"}</UiText></> : <UiText>{"받는 중"}</UiText>) : <UiText>{"마감됨"}</UiText>}
        </span>
        {open && templateFileId ? <a href={`/api/files/${templateFileId}`} className="button-secondary button-compact ml-auto min-h-8 px-3 font-medium"><UiText>{"양식 받기"}</UiText></a> : null}
      </div>
      <p className="text-sm text-[var(--ink)]">
        {submitted ? (
          <>
            <UiText>{"냄"}</UiText>{": "}
            <a href={`/api/files/${submitted.fileId}`} className="text-[var(--primary)] hover:underline">{submitted.originalName}</a>
            {", "}<span className="tabular-nums text-[var(--muted)]"><UiDate value={submitted.submittedAt} mode="dateTime" /></span>
          </>
        ) : <UiText>{"아직 내지 않았습니다."}</UiText>}
      </p>
      {open ? (
        <form onSubmit={submit} aria-busy={busy} className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><FileInput ref={fileRef} required accept=".hwp,.hwpx,.pdf" aria-label="신청서 파일" /></div>
          <button type="submit" className="button-primary button-compact min-h-10 shrink-0 px-4 font-medium" disabled={busy}>
            <UiText>{busy ? "내는 중" : submitted ? "다시 내기" : "신청서 내기"}</UiText>
          </button>
        </form>
      ) : null}
      {message ? <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{message.text}</p> : null}
      {open ? <p className="text-xs text-[var(--muted)]"><UiText>{"HWP, HWPX, PDF 20MB까지. 마감 전에는 다시 낼 수 있습니다."}</UiText></p> : null}
    </section>
  );
}
