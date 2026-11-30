"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import {
  registerArtifactAction,
  registerShowcaseImageAction,
  setTeamThumbnailAction,
  type ReportActionState,
} from "@/app/projects/[projectId]/_actions/team-report-actions";
import { FormSection } from "@/app/projects/[projectId]/_components/workspace-page-header";
import {
  BULK_ACCEPT,
  BULK_UPLOAD_MAX_FILES,
  defaultThumbnailKey,
  planBulkUpload,
  type BulkUploadItem,
} from "@/app/projects/[projectId]/_lib/bulk-upload-plan";
import { isUploadAbortError, uploadFailureMessage, uploadTeamFile } from "@/app/projects/[projectId]/_lib/report-form-shared";
import { optimizeShowcaseImage } from "@/app/projects/[projectId]/_lib/showcase-image-optimization";
import { ARTIFACT_MAX_BYTES, SHOWCASE_IMAGE_MAX_BYTES } from "@/modules/file/domain/upload-policy";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiInput } from "@/modules/translation/ui/localized-elements";
import { ChoiceCard, TextInput } from "@/shared/ui/form-system";

type Row = BulkUploadItem & { error?: string };

const IMAGE_LIMIT_MESSAGE = "쇼케이스 이미지는 최대 20MB까지 업로드할 수 있습니다.";
const DOCUMENT_LIMIT_MESSAGE = "결과물 파일은 최대 100MB까지 업로드할 수 있습니다.";

/**
 * 결과물 한 번에 올리기. 사진과 문서를 한꺼번에 받아 갤러리, 대표 이미지, 자료로 나눠 차례로 올린다.
 * 서버 쪽은 기존 등록 액션을 그대로 쓴다. 하나가 실패해도 나머지는 계속 올리고 실패한 줄만 남긴다.
 */
export function BulkArtifactUpload({ teamId, hasThumbnail }: { teamId: string; hasThumbnail: boolean }) {
  const router = useRouter();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const nextKeyRef = useRef(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [thumbnailKey, setThumbnailKey] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const uploading = progress !== null;
  const failedCount = rows.filter((row) => row.error).length;

  function addFiles(files: File[]) {
    if (uploading || files.length === 0) return;
    const room = Math.max(BULK_UPLOAD_MAX_FILES - rows.length, 0);
    const plan = planBulkUpload(files, nextKeyRef.current);
    nextKeyRef.current += files.length;
    const accepted = plan.items.slice(0, room);
    const overflow = plan.overflow + plan.items.length - accepted.length;
    const merged = [...rows, ...accepted];
    setRows(merged);
    if (thumbnailKey === null && rows.length === 0) setThumbnailKey(defaultThumbnailKey(merged, hasThumbnail));
    setNotices([
      ...plan.rejected.map(({ name, reason }) => `${name}: ${reason}`),
      ...(overflow > 0 ? [`한 번에 ${BULK_UPLOAD_MAX_FILES}개까지 올릴 수 있어 ${overflow}개는 빠졌습니다.`] : []),
    ]);
  }

  function updateTitle(key: string, title: string) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, title } : row)));
  }

  function removeRow(key: string) {
    setRows((current) => current.filter((row) => row.key !== key));
    if (thumbnailKey === key) setThumbnailKey(null);
  }

  async function uploadRow(row: Row, signal: AbortSignal): Promise<ReportActionState> {
    const title = row.title.trim().slice(0, 200) || (row.kind === "IMAGE" ? "이미지" : "자료");
    if (row.kind === "IMAGE") {
      const image = await optimizeShowcaseImage(row.file);
      const uploadId = await uploadTeamFile(teamId, "ARTIFACT", image, { signal, maxBytes: SHOWCASE_IMAGE_MAX_BYTES, maxBytesMessage: IMAGE_LIMIT_MESSAGE });
      const data = new FormData();
      data.set("teamId", teamId);
      data.set("type", "IMAGE");
      data.set("title", title);
      data.set("uploadId", uploadId);
      const registered = await registerShowcaseImageAction(data);
      if (registered.status !== "success" || row.key !== thumbnailKey) return registered;
      // 파일 하나는 갤러리와 대표 이미지에 같이 묶이지 않는다. 대표 이미지는 한 번 더 올린다.
      const thumbnailUploadId = await uploadTeamFile(teamId, "ARTIFACT", image, { signal, maxBytes: SHOWCASE_IMAGE_MAX_BYTES, maxBytesMessage: IMAGE_LIMIT_MESSAGE });
      const thumbnail = new FormData();
      thumbnail.set("teamId", teamId);
      thumbnail.set("uploadId", thumbnailUploadId);
      return setTeamThumbnailAction(thumbnail);
    }
    const uploadId = await uploadTeamFile(teamId, "ARTIFACT", row.file, { signal, maxBytes: ARTIFACT_MAX_BYTES, maxBytesMessage: DOCUMENT_LIMIT_MESSAGE });
    const data = new FormData();
    data.set("teamId", teamId);
    data.set("type", "OTHER");
    data.set("title", title);
    data.set("uploadId", uploadId);
    return registerArtifactAction(data);
  }

  async function uploadAll() {
    const queue = rows;
    if (queue.length === 0 || uploading) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setNotices([]);
    setProgress({ done: 0, total: queue.length });
    const remaining: Row[] = [];
    let succeeded = 0;
    for (const [index, row] of queue.entries()) {
      if (controller.signal.aborted) {
        remaining.push({ ...row, error: undefined });
        continue;
      }
      try {
        const result = await uploadRow(row, controller.signal);
        if (result.status === "success") succeeded += 1;
        else remaining.push({ ...row, error: result.message });
      } catch (error) {
        remaining.push({ ...row, error: isUploadAbortError(error) ? undefined : error instanceof Error ? error.message : uploadFailureMessage });
      }
      setProgress({ done: index + 1, total: queue.length });
    }
    controllerRef.current = null;
    setRows(remaining);
    if (thumbnailKey && !remaining.some((row) => row.key === thumbnailKey)) setThumbnailKey(null);
    setProgress(null);
    if (succeeded > 0) router.refresh();
  }

  const images = rows.filter((row) => row.kind === "IMAGE");

  return (
    <FormSection
      id={titleId}
      title={<UiText>{"한 번에 올리기"}</UiText>}
      description={<UiText>{"사진과 발표 자료를 한꺼번에 끌어다 놓으면 갤러리와 자료로 나눠 올립니다."}</UiText>}
      bodyClassName="space-y-4 px-5 py-4"
    >
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(Array.from(event.dataTransfer.files)); }}
        className={`grid justify-items-center gap-2 rounded-[var(--radius-control)] border border-dashed px-4 py-6 text-center text-[0.8125rem] ${dragging ? "border-[var(--primary)] bg-[var(--surface-subtle)]" : "border-[var(--line-strong)]"}`}
      >
        <p className="text-[var(--ink)]"><UiText>{"여기에 사진과 파일을 끌어다 놓으세요"}</UiText></p>
        <p className="text-[var(--muted)]"><UiText>{`사진 JPG, PNG, WebP 20MB, 문서 PDF, PPT, PPTX, DOC, DOCX, ZIP 100MB, 한 번에 ${BULK_UPLOAD_MAX_FILES}개까지`}</UiText></p>
        <button type="button" className="button-secondary button-compact min-h-8 px-3 font-medium" disabled={uploading} onClick={() => inputRef.current?.click()}>
          <UiText>{"파일 고르기"}</UiText>
        </button>
        <UiInput
          ref={inputRef}
          type="file"
          accept={BULK_ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="올릴 파일 고르기"
          onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; addFiles(files); }}
        />
      </div>

      {notices.length ? (
        <ul role="alert" className="space-y-1 text-[0.8125rem] text-[var(--danger)]">
          {notices.map((notice) => <li key={notice}><UiText>{notice}</UiText></li>)}
        </ul>
      ) : null}

      {rows.length ? (
        <>
          <ul className="divide-y divide-[var(--line)] rounded-[var(--radius-control)] border border-[var(--line)]">
            {rows.map((row) => (
              <li key={row.key} className="grid gap-2 px-3 py-2.5 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:items-center">
                <span className="text-xs font-medium text-[var(--muted)]"><UiText>{row.kind === "IMAGE" ? "갤러리" : "자료"}</UiText></span>
                <div className="grid gap-1">
                  <TextInput
                    value={row.title}
                    maxLength={200}
                    disabled={uploading}
                    aria-label={`${row.file.name} 제목`}
                    onChange={(event) => updateTitle(row.key, event.target.value)}
                    className="h-8 min-h-8 py-0 text-[0.8125rem]"
                  />
                  {row.error ? <p className="text-xs text-[var(--danger)]"><UiText>{row.error}</UiText></p> : null}
                </div>
                <button type="button" className="button-quiet button-compact min-h-8 px-3 font-medium" disabled={uploading} onClick={() => removeRow(row.key)}>
                  <UiText>{"빼기"}</UiText>
                </button>
              </li>
            ))}
          </ul>

          {images.length ? (
            <fieldset className="grid gap-1.5">
              <legend className="mb-1 text-[0.8125rem] font-medium text-[var(--ink)]"><UiText>{"대표 이미지"}</UiText></legend>
              <ChoiceCard variant="inline" name={`${titleId}-thumbnail`} value="" checked={thumbnailKey === null} disabled={uploading} onChange={() => setThumbnailKey(null)} label="바꾸지 않음" />
              {images.map((image) => (
                <ChoiceCard key={image.key} variant="inline" name={`${titleId}-thumbnail`} value={image.key} checked={thumbnailKey === image.key} disabled={uploading} onChange={() => setThumbnailKey(image.key)} label={image.title || image.file.name} />
              ))}
            </fieldset>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="button-primary button-compact min-h-8 px-3 font-medium" disabled={uploading} onClick={uploadAll}>
              <UiText>{failedCount === rows.length ? `${rows.length}개 다시 올리기` : `${rows.length}개 올리기`}</UiText>
            </button>
            {uploading ? (
              <>
                <span role="status" aria-live="polite" className="text-[0.8125rem] tabular-nums text-[var(--muted)]"><UiText>{`${progress.done}/${progress.total} 올리는 중`}</UiText></span>
                <button type="button" className="button-quiet button-compact min-h-8 px-3 font-medium" onClick={() => controllerRef.current?.abort()}>
                  <UiText>{"멈추기"}</UiText>
                </button>
              </>
            ) : null}
          </div>
        </>
      ) : null}
    </FormSection>
  );
}
