"use client";

import { useActionState, useRef, useState, useTransition } from "react";

import { saveApplicationFormSettingsAction } from "@/app/topics/_management/application-form-actions";
import { ActionBar } from "@/app/topics/_management/program-management-forms";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import formStyles from "@/app/topics/_management/program-form.module.css";
import styles from "@/app/topics/_management/program-management.module.css";
import { uploadStoredFile } from "@/modules/file/ui/upload-file";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { koreanDateTimeInput } from "@/shared/ui/date-time-input-value";
import { ChoiceCard, DateTimeInput, FileInput, FormField } from "@/shared/ui/form-system";

export const APPLICATION_FILE_ACCEPT = ".hwp,.hwpx,.pdf";

export function ProgramApplicationSettingsForm({ programId, enabled, endsAt, template }: {
  programId: string;
  enabled: boolean;
  endsAt: Date | null;
  template: { id: string; originalName: string } | null;
}) {
  const [value, setValue] = useState(enabled);
  const [state, action, pending] = useActionState(saveApplicationFormSettingsAction, initialProgramActionState);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [, startSubmit] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  // 양식 파일은 먼저 올리고, 받은 업로드 번호를 설정과 함께 저장한다. 저장한 선택이 되돌아가지 않게 onSubmit 으로 보낸다.
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.delete("templateFile");
    const file = fileRef.current?.files?.[0];
    setUploadError("");
    if (file) {
      setUploading(true);
      try {
        formData.set("templateUploadId", await uploadStoredFile({ programId, purpose: "APPLICATION_FORM" }, file));
      } catch (error) {
        setUploadError(error instanceof Error ? error.message : "양식을 올리지 못했습니다.");
        return;
      } finally {
        setUploading(false);
      }
    }
    startSubmit(() => action(formData));
    if (fileRef.current) fileRef.current.value = "";
  }
  return <form onSubmit={submit} aria-busy={pending || uploading} className={styles.form}>
    <input type="hidden" name="programId" value={programId} />
    <div className={styles.fields}>
      <fieldset className={formStyles.radioGroup}>
        <legend><UiText>{"신청서 접수"}</UiText></legend>
        <ChoiceCard variant="inline" name="enabled" value="false" checked={!value} onChange={() => setValue(false)} required label="끄기 (기본)" />
        <ChoiceCard variant="inline" name="enabled" value="true" checked={value} onChange={() => setValue(true)} required label="켜기 (학생이 프로그램 화면에서 제출)" />
      </fieldset>
      <FormField id="application-ends-at" label="마감" description="비워 두면 접수를 끌 때까지 받습니다.">
        <DateTimeInput id="application-ends-at" name="endsAt" defaultValue={endsAt ? koreanDateTimeInput(endsAt) : ""} aria-label="신청서 마감" />
      </FormField>
      <FormField id="application-template" label="빈 양식" description={template ? `지금 양식: ${template.originalName}` : "HWP, HWPX, PDF 20MB까지"}>
        <FileInput ref={fileRef} id="application-template" name="templateFile" accept={APPLICATION_FILE_ACCEPT} />
      </FormField>
      {uploadError ? <p role="alert" className="text-sm text-[var(--danger)]">{uploadError}</p> : null}
    </div>
    <ActionBar state={state} pending={pending || uploading} label="신청서 설정 저장" />
  </form>;
}
