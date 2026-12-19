"use client";

import { useActionState, useRef, useState, useTransition } from "react";

import { optimizeShowcaseImage } from "@/modules/file/ui/showcase-image-optimization";
import { saveProgramBannerAction } from "@/app/topics/_management/program-banner-actions";
import { ActionBar } from "@/app/topics/_management/program-management-forms";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import styles from "@/app/topics/_management/program-management.module.css";
import { PROGRAM_BANNER_MAX_BYTES } from "@/modules/file/domain/upload-policy";
import { uploadStoredFile } from "@/modules/file/ui/upload-file";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { FileInput, FormField } from "@/shared/ui/form-system";

export function ProgramBannerForm({ programId, bannerFileId }: { programId: string; bannerFileId: string | null }) {
  const [state, action, pending] = useActionState(saveProgramBannerAction, initialProgramActionState);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [, startSubmit] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  // 이미지를 먼저 올리고, 받은 업로드 번호를 저장 동작으로 보낸다.
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("programId", programId);
    const file = fileRef.current?.files?.[0];
    setUploadError("");
    if (!file) { setUploadError("배너 이미지를 골라 주세요."); return; }
    setUploading(true);
    try {
      formData.set("bannerUploadId", await uploadStoredFile({
        programId,
        purpose: "PROGRAM_BANNER",
        maxBytes: PROGRAM_BANNER_MAX_BYTES,
        maxBytesMessage: "배너는 5MB까지 올릴 수 있습니다.",
      }, await optimizeShowcaseImage(file)));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "배너를 올리지 못했습니다.");
      return;
    } finally {
      setUploading(false);
    }
    startSubmit(() => action(formData));
    if (fileRef.current) fileRef.current.value = "";
  }
  function remove() {
    const formData = new FormData();
    formData.set("programId", programId);
    formData.set("remove", "true");
    startSubmit(() => action(formData));
  }
  return <form onSubmit={submit} aria-busy={pending || uploading} className={styles.form}>
    <div className={styles.fields}>
      {bannerFileId ? <img src={`/api/files/${bannerFileId}`} alt="" className="aspect-[2/1] w-full max-w-md rounded-lg object-cover" /> : null}
      <FormField id="program-banner-file" label="배너 이미지" description="PNG, JPEG, WebP · 2:1 권장 · 큰 그림은 줄여서 올립니다">
        <FileInput ref={fileRef} id="program-banner-file" accept="image/png,image/jpeg,image/webp" />
      </FormField>
      {uploadError ? <p role="alert" className="text-sm text-[var(--danger)]">{uploadError}</p> : null}
    </div>
    <ActionBar state={state} pending={pending || uploading} label="배너 저장" />
    {bannerFileId ? <button type="button" onClick={remove} disabled={pending || uploading} className="button-secondary button-compact min-h-8 px-3 font-medium"><UiText>{"배너 지우기"}</UiText></button> : null}
  </form>;
}
