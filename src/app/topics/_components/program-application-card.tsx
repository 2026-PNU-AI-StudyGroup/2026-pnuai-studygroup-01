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
    if (!file) {
      setMessage({ ok: false, text: "제출할 파일을 골라 주세요." });
      return;
    }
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
      setMessage({ ok: false, text: error instanceof Error ? error.message : "신청서를 제출하지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  return (
    // 아직 안 낸 학생에게는 파란 판으로 두어 프로젝트 목록 사이에 묻히지 않게 한다. 낸 뒤에는 흰 판으로 가라앉힌다.
    <section aria-labelledby="program-application-title" className={`grid gap-3 rounded-[var(--radius-panel)] border p-4 ${open && !submitted ? "border-[var(--accent)] bg-[var(--accent-subtle)]" : "border-[var(--line)] bg-[var(--surface)]"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="program-application-title" className="text-base font-semibold text-[var(--ink)]"><UiText>{"참가 신청서"}</UiText></h2>
        {submitted
          ? <span className="rounded-full bg-[var(--success-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--success)]"><UiText>{"제출 완료"}</UiText></span>
          : open ? <span className="rounded-full bg-[var(--warning-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--warning-ink)]"><UiText>{"미제출"}</UiText></span> : null}
        <span className="text-xs text-[var(--muted)] tabular-nums">
          {open ? (endsAt ? <><UiDate value={endsAt} mode="dateTime" />{" "}<UiText>{"마감"}</UiText></> : <UiText>{"받는 중"}</UiText>) : <UiText>{"마감됨"}</UiText>}
        </span>
        {open && templateFileId ? <a href={`/api/files/${templateFileId}`} className="button-secondary button-compact ml-auto min-h-8 px-3 font-medium"><UiText>{"양식 받기"}</UiText></a> : null}
      </div>
      <p className="text-sm text-[var(--ink)]">
        {submitted ? (
          <>
            <UiText>{"제출한 파일"}</UiText>{": "}
            <a href={`/api/files/${submitted.fileId}`} className="text-[var(--primary)] hover:underline">{submitted.originalName}</a>
            {", "}<span className="tabular-nums text-[var(--muted)]"><UiDate value={submitted.submittedAt} mode="dateTime" /></span>
          </>
        ) : <UiText>{"양식을 받아 채우고 서명한 뒤 제출해 주세요."}</UiText>}
      </p>
      {open ? (
        <form onSubmit={submit} aria-busy={busy} className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><FileInput ref={fileRef} accept=".hwp,.hwpx,.pdf" aria-label="신청서 파일" /></div>
          <button type="submit" className="button-primary button-compact min-h-10 shrink-0 px-4 font-medium" disabled={busy}>
            <UiText>{busy ? "제출 중" : submitted ? "다시 제출" : "신청서 제출"}</UiText>
          </button>
        </form>
      ) : null}
      {message ? <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{message.text}</p> : null}
      {open ? <p className="text-xs text-[var(--muted)]"><UiText>{"HWP, HWPX, PDF 20MB까지. 마감 전에는 다시 제출할 수 있습니다."}</UiText></p> : null}
    </section>
  );
}
