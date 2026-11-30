"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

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
import { UiButton, UiInput } from "@/modules/translation/ui/localized-elements";
import { TextInput } from "@/shared/ui/form-system";

type Row = BulkUploadItem & { error?: string };

const IMAGE_LIMIT_MESSAGE = "쇼케이스 이미지는 최대 20MB까지 업로드할 수 있습니다.";
const DOCUMENT_LIMIT_MESSAGE = "결과물 파일은 최대 100MB까지 업로드할 수 있습니다.";

/** 고른 사진의 미리 보기 주소. 줄이 빠지거나 화면이 닫히면 주소를 돌려준다. */
function usePreviewUrls(rows: Row[]): Map<string, string> {
  const photos = useMemo(() => rows.filter((row) => row.kind === "IMAGE"), [rows]);
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (typeof URL.createObjectURL !== "function") return;
    const next = new Map(photos.map((row) => [row.key, URL.createObjectURL(row.file)]));
    setUrls(next);
    return () => next.forEach((url) => URL.revokeObjectURL(url));
  }, [photos]);
  return urls;
}

/** "사진 3장, 자료 1개 올리기" 처럼 무엇을 올리는지 단추에 적는다. */
export function uploadButtonLabel(photoCount: number, documentCount: number): string {
  const parts = [photoCount ? `사진 ${photoCount}장` : null, documentCount ? `자료 ${documentCount}개` : null].filter(Boolean);
  return `${parts.join(", ")} 올리기`;
}

/**
 * 결과물 한 번에 올리기. 사진과 문서를 한꺼번에 받아 갤러리, 대표 이미지, 자료로 나눠 차례로 올린다.
 * 사진은 미리 보기 카드로 보여 주고 카드에서 대표 이미지를 고른다. 제목은 문서만 고친다.
 * 서버 쪽은 기존 등록 액션을 그대로 쓴다. 하나가 실패해도 나머지는 계속 올리고 실패한 것만 남긴다.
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
  const previews = usePreviewUrls(rows);
  const uploading = progress !== null;
  const photos = rows.filter((row) => row.kind === "IMAGE");
  const documents = rows.filter((row) => row.kind === "DOCUMENT");
  const allFailed = rows.length > 0 && rows.every((row) => row.error);

  function addFiles(files: File[]) {
    if (uploading || files.length === 0) return;
    const room = Math.max(BULK_UPLOAD_MAX_FILES - rows.length, 0);
    const plan = planBulkUpload(files, nextKeyRef.current, photos.length);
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
    const title = row.title.trim().slice(0, 200) || (row.kind === "IMAGE" ? "사진" : "자료");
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

  const pickFiles = (
    <button type="button" className="button-secondary button-compact min-h-8 px-3 font-medium" disabled={uploading} onClick={() => inputRef.current?.click()}>
      <UiText>{rows.length ? "더 추가" : "파일 고르기"}</UiText>
    </button>
  );

  return (
    <FormSection
      id={titleId}
      title={<UiText>{"한 번에 올리기"}</UiText>}
      description={<UiText>{"사진과 발표 자료를 한꺼번에 올립니다. 사진은 갤러리로, 문서는 자료로 들어갑니다."}</UiText>}
      bodyClassName="space-y-4 px-5 py-4"
    >
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(Array.from(event.dataTransfer.files)); }}
        className={`rounded-[var(--radius-control)] border border-dashed text-[0.8125rem] ${dragging ? "border-[var(--primary)] bg-[var(--surface-subtle)]" : "border-[var(--line-strong)]"} ${rows.length ? "flex flex-wrap items-center justify-between gap-2 px-3 py-2" : "grid justify-items-center gap-2 px-4 py-6 text-center"}`}
      >
        <p className="text-[var(--ink)]"><UiText>{rows.length ? "여기에 더 끌어다 놓아도 됩니다" : "사진과 발표 자료를 여기에 끌어다 놓으세요"}</UiText></p>
        {rows.length ? null : <p className="text-[var(--muted)]"><UiText>{"사진 20MB, 문서(PDF, PPT, DOC, ZIP) 100MB까지"}</UiText></p>}
        {pickFiles}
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

      {photos.length ? (
        <div className="grid gap-2">
          <p className="flex flex-wrap items-baseline justify-between gap-2 text-[0.8125rem]">
            <span className="font-medium text-[var(--ink)]"><UiText>{`사진 ${photos.length}장`}</UiText></span>
            <span className="text-[var(--muted)]">
              <UiText>{thumbnailKey ? "'대표' 사진이 프로젝트 목록 카드에 실립니다." : hasThumbnail ? "지금 대표 이미지를 그대로 둡니다. 바꾸려면 사진에서 '대표로' 를 누르세요." : "대표 이미지로 쓸 사진에서 '대표로' 를 누르세요."}</UiText>
            </span>
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((row) => {
              const isThumbnail = row.key === thumbnailKey;
              const preview = previews.get(row.key);
              return (
                <li key={row.key} className={`grid gap-1.5 rounded-[var(--radius-control)] border p-1.5 ${isThumbnail ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : "border-[var(--line)]"}`}>
                  <div className="relative aspect-[3/2] overflow-hidden rounded bg-[var(--surface-subtle)]">
                    {preview ? <Image src={preview} alt={row.title} fill unoptimized sizes="(min-width: 1024px) 12rem, 45vw" className="object-cover" /> : null}
                    {isThumbnail ? <span className="absolute left-1.5 top-1.5 rounded-full bg-[var(--primary)] px-2 py-0.5 text-[0.6875rem] font-bold text-white"><UiText>{"대표"}</UiText></span> : null}
                    <UiButton
                      type="button"
                      aria-label={`${row.title} 빼기`}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-[var(--ink)]/70 text-sm text-white hover:bg-[var(--danger)] disabled:opacity-50"
                      disabled={uploading}
                      onClick={() => removeRow(row.key)}
                    >✕</UiButton>
                  </div>
                  <button
                    type="button"
                    className={`button-compact min-h-7 px-2 text-xs font-medium ${isThumbnail ? "button-quiet text-[var(--primary)]" : "button-secondary"}`}
                    disabled={uploading}
                    aria-pressed={isThumbnail}
                    onClick={() => setThumbnailKey(isThumbnail ? null : row.key)}
                  >
                    <UiText>{isThumbnail ? "대표 해제" : "대표로"}</UiText>
                  </button>
                  {row.error ? <p className="text-xs text-[var(--danger)]"><UiText>{row.error}</UiText></p> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {documents.length ? (
        <div className="grid gap-2">
          <p className="text-[0.8125rem] font-medium text-[var(--ink)]"><UiText>{`자료 ${documents.length}개`}</UiText></p>
          <ul className="divide-y divide-[var(--line)] rounded-[var(--radius-control)] border border-[var(--line)]">
            {documents.map((row) => (
              <li key={row.key} className="grid gap-1 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <TextInput
                    value={row.title}
                    maxLength={200}
                    disabled={uploading}
                    aria-label={`${row.file.name} 제목`}
                    onChange={(event) => updateTitle(row.key, event.target.value)}
                    className="h-8 min-h-8 min-w-0 flex-1 py-0 text-[0.8125rem]"
                  />
                  <button type="button" className="button-quiet button-compact min-h-8 px-3 font-medium" disabled={uploading} onClick={() => removeRow(row.key)}>
                    <UiText>{"빼기"}</UiText>
                  </button>
                </div>
                {row.error ? <p className="text-xs text-[var(--danger)]"><UiText>{row.error}</UiText></p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {rows.length ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="button-primary button-compact min-h-8 px-3 font-medium" disabled={uploading} onClick={uploadAll}>
            <UiText>{allFailed ? "다시 올리기" : uploadButtonLabel(photos.length, documents.length)}</UiText>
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
      ) : null}
    </FormSection>
  );
}
