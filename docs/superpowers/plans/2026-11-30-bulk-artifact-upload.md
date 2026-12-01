# 결과물 한 번에 올리기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 결과물 화면에서 사진과 문서를 한꺼번에 끌어다 놓아 갤러리, 대표 이미지, 자료로 나눠 올린다.

**Architecture:** 서버와 DB 는 바꾸지 않는다. 파일을 줄 목록으로 나누는 순수 함수(`bulk-upload-plan.ts`)와 그 목록을 편집하고 차례로 올리는 클라이언트 화면(`bulk-artifact-upload.tsx`)을 만들고, 기존 `uploadTeamFile` 과 서버 액션(`registerShowcaseImageAction`, `setTeamThumbnailAction`, `registerArtifactAction`)을 그대로 부른다.

**Tech Stack:** Next.js 16 App Router 클라이언트 컴포넌트, React 19, vitest + Testing Library.

설계: `docs/superpowers/specs/2026-11-30-bulk-artifact-upload-design.md`

---

## 파일

- Create: `src/app/projects/[projectId]/_lib/bulk-upload-plan.ts` (순수 함수, 형식과 크기 규칙)
- Create: `src/app/projects/[projectId]/_lib/bulk-upload-plan.test.ts`
- Create: `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx` (화면)
- Create: `src/app/projects/[projectId]/_components/bulk-artifact-upload.test.tsx`
- Modify: `src/app/projects/[projectId]/artifacts/page.tsx` (등록 권한이 있을 때 맨 위에 끼움)
- Modify: `src/shared/i18n/ui-messages.en.json` (새 한국어 문구의 영어, 파일 끝에 추가. `tests/architecture/ui-localization.test.ts` 가 검사)

규칙: 화면에 날 것의 `<input>` 을 쓰지 않는다(`tests/architecture/form-control-system.test.ts`). 파일 입력은 기존처럼 `UiInput`(sr-only), 텍스트는 `TextInput`, 선택은 `ChoiceCard` 를 쓴다. 문구에 가운뎃점과 긴 줄표를 쓰지 않는다.

시험 실행: 워크트리에서는 `.env` 를 읽혀야 한다. `node --env-file=.env node_modules/vitest/vitest.mjs run <경로>`

---

### Task 1: 줄 목록 만들기 (순수 함수)

**Files:**
- Create: `src/app/projects/[projectId]/_lib/bulk-upload-plan.ts`
- Test: `src/app/projects/[projectId]/_lib/bulk-upload-plan.test.ts`

- [ ] **Step 1: 실패하는 시험을 쓴다**

```ts
import { describe, expect, it } from "vitest";

import { BULK_UPLOAD_MAX_FILES, defaultThumbnailKey, planBulkUpload } from "@/app/projects/[projectId]/_lib/bulk-upload-plan";

const file = (name: string, type: string, size = 1000) => new File([new Uint8Array(size)], name, { type });

describe("planBulkUpload", () => {
  it("사진은 갤러리, 문서는 자료로 나누고 제목은 확장자를 뺀 파일 이름이다", () => {
    const plan = planBulkUpload([file("메인 화면.png", "image/png"), file("최종 발표.pdf", "application/pdf")]);
    expect(plan.items.map(({ kind, title }) => [kind, title])).toEqual([["IMAGE", "메인 화면"], ["DOCUMENT", "최종 발표"]]);
    expect(plan.rejected).toEqual([]);
  });

  it("문서는 확장자로도 알아본다", () => {
    const plan = planBulkUpload([file("slides.pptx", ""), file("report.hwp", "")]);
    expect(plan.items.map(({ kind }) => kind)).toEqual(["DOCUMENT"]);
    expect(plan.rejected).toEqual([{ name: "report.hwp", reason: "올릴 수 없는 형식입니다." }]);
  });

  it("문서는 100MB 를 넘으면 받지 않는다", () => {
    const plan = planBulkUpload([file("big.zip", "application/zip", 100 * 1024 * 1024 + 1)]);
    expect(plan.items).toEqual([]);
    expect(plan.rejected[0]?.reason).toBe("100MB 를 넘는 문서는 올릴 수 없습니다.");
  });

  it(`한 번에 ${BULK_UPLOAD_MAX_FILES}개까지만 받는다`, () => {
    const files = Array.from({ length: BULK_UPLOAD_MAX_FILES + 2 }, (_, index) => file(`${index}.jpg`, "image/jpeg"));
    const plan = planBulkUpload(files);
    expect(plan.items).toHaveLength(BULK_UPLOAD_MAX_FILES);
    expect(plan.overflow).toBe(2);
  });

  it("제목이 비면 사진은 이미지, 문서는 자료다", () => {
    const plan = planBulkUpload([file(".png", "image/png"), file(".pdf", "application/pdf")]);
    expect(plan.items.map(({ title }) => title)).toEqual(["이미지", "자료"]);
  });
});

describe("defaultThumbnailKey", () => {
  const plan = planBulkUpload([file("a.pdf", "application/pdf"), file("b.png", "image/png"), file("c.png", "image/png")]);

  it("대표 이미지가 비어 있으면 첫 사진이다", () => {
    expect(defaultThumbnailKey(plan.items, false)).toBe(plan.items[1]!.key);
  });

  it("대표 이미지가 있으면 바꾸지 않는다", () => {
    expect(defaultThumbnailKey(plan.items, true)).toBeNull();
  });
});
```

- [ ] **Step 2: 시험이 실패하는지 본다**

Run: `node --env-file=.env node_modules/vitest/vitest.mjs run "src/app/projects/[projectId]/_lib/bulk-upload-plan.test.ts"`
Expected: FAIL, 모듈이 없음

- [ ] **Step 3: 구현한다**

```ts
import { ARTIFACT_MAX_BYTES } from "@/modules/file/domain/upload-policy";

export const BULK_UPLOAD_MAX_FILES = 20;
export const BULK_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
export const BULK_DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ".zip"] as const;
export const BULK_ACCEPT = [BULK_IMAGE_ACCEPT, ...BULK_DOCUMENT_EXTENSIONS].join(",");

export type BulkUploadItem = {
  /** 목록 안에서만 쓰는 열쇠. 같은 이름 파일이 둘이어도 겹치지 않는다. */
  key: string;
  kind: "IMAGE" | "DOCUMENT";
  title: string;
  file: File;
};

export type BulkUploadPlan = {
  items: BulkUploadItem[];
  rejected: Array<{ name: string; reason: string }>;
  /** 한 번에 받는 개수를 넘어 빠진 파일 수. */
  overflow: number;
};

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function extension(name: string): string {
  const match = name.toLowerCase().match(/\.[^./\\]+$/);
  return match ? match[0] : "";
}

function titleOf(name: string, kind: BulkUploadItem["kind"]): string {
  return name.replace(/\.[^./\\]+$/, "").trim().slice(0, 200) || (kind === "IMAGE" ? "이미지" : "자료");
}

/**
 * 고른 파일을 올릴 줄로 나눈다. 사진은 갤러리, 문서는 자료로 간다.
 * 사진 크기는 올리기 전에 줄이므로 여기서 막지 않는다. 줄인 뒤의 한도는 올릴 때 검사한다.
 */
export function planBulkUpload(files: readonly File[], startKey = 0): BulkUploadPlan {
  const items: BulkUploadItem[] = [];
  const rejected: BulkUploadPlan["rejected"] = [];
  let overflow = 0;
  files.forEach((file, index) => {
    const isImage = IMAGE_TYPES.has(file.type);
    const isDocument = !isImage && (BULK_DOCUMENT_EXTENSIONS as readonly string[]).includes(extension(file.name));
    if (!isImage && !isDocument) {
      rejected.push({ name: file.name, reason: "올릴 수 없는 형식입니다." });
      return;
    }
    if (isDocument && file.size > ARTIFACT_MAX_BYTES) {
      rejected.push({ name: file.name, reason: "100MB 를 넘는 문서는 올릴 수 없습니다." });
      return;
    }
    if (items.length >= BULK_UPLOAD_MAX_FILES) {
      overflow += 1;
      return;
    }
    const kind = isImage ? "IMAGE" : "DOCUMENT";
    items.push({ key: `f${startKey + index}`, kind, title: titleOf(file.name, kind), file });
  });
  return { items, rejected, overflow };
}

/** 대표 이미지 기본값. 비어 있으면 첫 사진, 이미 있으면 바꾸지 않는다(null). */
export function defaultThumbnailKey(items: readonly BulkUploadItem[], hasThumbnail: boolean): string | null {
  if (hasThumbnail) return null;
  return items.find(({ kind }) => kind === "IMAGE")?.key ?? null;
}
```

- [ ] **Step 4: 시험이 통과하는지 본다**

Run: `node --env-file=.env node_modules/vitest/vitest.mjs run "src/app/projects/[projectId]/_lib/bulk-upload-plan.test.ts"`
Expected: PASS (7 tests)

- [ ] **Step 5: 커밋**

```bash
git add "src/app/projects/[projectId]/_lib/bulk-upload-plan.ts" "src/app/projects/[projectId]/_lib/bulk-upload-plan.test.ts"
git commit -m "feat: 한 번에 올릴 파일을 갤러리와 자료로 나눈다"
```

---

### Task 2: 한 번에 올리기 화면

**Files:**
- Create: `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx`
- Test: `src/app/projects/[projectId]/_components/bulk-artifact-upload.test.tsx`

- [ ] **Step 1: 실패하는 시험을 쓴다**

```tsx
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const registerShowcaseImageAction = vi.fn();
const setTeamThumbnailAction = vi.fn();
const registerArtifactAction = vi.fn();
const uploadTeamFile = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/projects/[projectId]/_actions/team-report-actions", () => ({
  registerShowcaseImageAction: (data: FormData) => registerShowcaseImageAction(data),
  setTeamThumbnailAction: (data: FormData) => setTeamThumbnailAction(data),
  registerArtifactAction: (data: FormData) => registerArtifactAction(data),
}));
vi.mock("@/app/projects/[projectId]/_lib/report-form-shared", () => ({
  uploadTeamFile: (...args: unknown[]) => uploadTeamFile(...args),
  isUploadAbortError: () => false,
  uploadFailureMessage: "업로드에 실패했습니다.",
}));
vi.mock("@/app/projects/[projectId]/_lib/showcase-image-optimization", () => ({ optimizeShowcaseImage: async (file: File) => file }));

import { BulkArtifactUpload } from "@/app/projects/[projectId]/_components/bulk-artifact-upload";

const ok = { status: "success" as const, message: "" };
const file = (name: string, type: string) => new File(["x"], name, { type });

function pick(files: File[]) {
  const input = screen.getByLabelText("올릴 파일 고르기") as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
}

describe("BulkArtifactUpload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let n = 0;
    uploadTeamFile.mockImplementation(async () => `upload-${++n}`);
    registerShowcaseImageAction.mockResolvedValue(ok);
    setTeamThumbnailAction.mockResolvedValue(ok);
    registerArtifactAction.mockResolvedValue(ok);
  });

  it("사진과 문서를 섞어 올리면 각자 맞는 곳에 등록하고 대표 이미지도 건다", async () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail={false} />);
    pick([file("화면.png", "image/png"), file("발표.pdf", "application/pdf")]);

    expect(screen.getByDisplayValue("화면")).toBeInTheDocument();
    expect(screen.getByDisplayValue("발표")).toBeInTheDocument();

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "2개 올리기" })); });

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(registerShowcaseImageAction).toHaveBeenCalledTimes(1);
    expect(registerShowcaseImageAction.mock.calls[0]![0].get("title")).toBe("화면");
    expect(setTeamThumbnailAction).toHaveBeenCalledTimes(1);
    expect(registerArtifactAction).toHaveBeenCalledTimes(1);
    expect(registerArtifactAction.mock.calls[0]![0].get("type")).toBe("OTHER");
    expect(registerArtifactAction.mock.calls[0]![0].get("title")).toBe("발표");
  });

  it("대표 이미지가 이미 있으면 기본으로 바꾸지 않는다", async () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail />);
    pick([file("화면.png", "image/png")]);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "1개 올리기" })); });
    await waitFor(() => expect(registerShowcaseImageAction).toHaveBeenCalled());
    expect(setTeamThumbnailAction).not.toHaveBeenCalled();
  });

  it("하나가 실패해도 나머지를 올리고 실패한 줄만 남긴다", async () => {
    registerShowcaseImageAction
      .mockResolvedValueOnce({ status: "error", message: "이미지 정보를 확인해 주세요." })
      .mockResolvedValue(ok);
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail />);
    pick([file("실패.png", "image/png"), file("성공.png", "image/png")]);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "2개 올리기" })); });

    await waitFor(() => expect(registerShowcaseImageAction).toHaveBeenCalledTimes(2));
    expect(screen.getByDisplayValue("실패")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("성공")).not.toBeInTheDocument();
    expect(screen.getByText("이미지 정보를 확인해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1개 다시 올리기" })).toBeInTheDocument();
  });

  it("올릴 수 없는 형식은 목록에 넣지 않고 알린다", () => {
    render(<BulkArtifactUpload teamId="team-1" hasThumbnail />);
    pick([file("메모.hwp", "")]);
    expect(screen.getByText("메모.hwp: 올릴 수 없는 형식입니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /올리기$/ })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: 시험이 실패하는지 본다**

Run: `node --env-file=.env node_modules/vitest/vitest.mjs run "src/app/projects/[projectId]/_components/bulk-artifact-upload.test.tsx"`
Expected: FAIL, 모듈이 없음

- [ ] **Step 3: 구현한다**

```tsx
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
```

- [ ] **Step 4: 시험이 통과하는지 본다**

Run: `node --env-file=.env node_modules/vitest/vitest.mjs run "src/app/projects/[projectId]/_components/bulk-artifact-upload.test.tsx"`
Expected: PASS (4 tests)

- [ ] **Step 5: 커밋**

```bash
git add "src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx" "src/app/projects/[projectId]/_components/bulk-artifact-upload.test.tsx"
git commit -m "feat: 결과물 한 번에 올리기 화면"
```

---

### Task 3: 결과물 화면에 끼우고 영어 문구 추가

**Files:**
- Modify: `src/app/projects/[projectId]/artifacts/page.tsx` (소개 글 편집기 위)
- Modify: `src/shared/i18n/ui-messages.en.json`

- [ ] **Step 1: 결과물 화면에 넣는다**

import 추가:

```tsx
import { BulkArtifactUpload } from "@/app/projects/[projectId]/_components/bulk-artifact-upload";
```

`<div className="@container grid gap-6">` 바로 안, `<ShowcaseIntroEditor` 위에:

```tsx
        {canRegisterArtifact ? <BulkArtifactUpload teamId={workspace.id} hasThumbnail={Boolean(reportWorkspace.thumbnailPath)} /> : null}
```

- [ ] **Step 2: 구조 시험으로 빠진 영어 문구를 찾는다**

Run: `node --env-file=.env node_modules/vitest/vitest.mjs run tests/architecture`
Expected: ui-localization 실패, 빠진 한국어 문구 목록이 나온다(템플릿 문자열은 `{0}` 자리표시로 나온다).

- [ ] **Step 3: 빠진 문구의 영어를 `ui-messages.en.json` 끝에 넣는다**

목록에 나온 문구마다 영어를 붙인다. 예:

```json
  "한 번에 올리기": "Upload all at once",
  "사진과 발표 자료를 한꺼번에 끌어다 놓으면 갤러리와 자료로 나눠 올립니다.": "Drop photos and presentation files together to upload them to the gallery and files.",
  "여기에 사진과 파일을 끌어다 놓으세요": "Drop photos and files here",
  "파일 고르기": "Choose files",
  "빼기": "Remove",
  "바꾸지 않음": "Keep current",
  "멈추기": "Stop",
  "{0}개 올리기": "Upload {0}",
  "{0}개 다시 올리기": "Retry {0}",
  "{0}/{1} 올리는 중": "Uploading {0}/{1}"
```

이미 있는 키는 넣지 않는다(JSON 키 중복 금지).

- [ ] **Step 4: 전체 확인**

Run:
```bash
npx tsc --noEmit -p .
node --env-file=.env node_modules/vitest/vitest.mjs run
npm run lint
```
Expected: 타입 오류 없음, 전체 시험 통과, 린트 오류 없음(기존 경고 3개)

- [ ] **Step 5: 커밋**

```bash
git add "src/app/projects/[projectId]/artifacts/page.tsx" src/shared/i18n/ui-messages.en.json
git commit -m "feat: 결과물 화면에 한 번에 올리기를 둔다"
```

---

### Task 4: 로컬에서 직접 확인

- [ ] 개발 서버를 띄우고 관리자로 로그인해 끝난 AWS 시험 프로그램의 한 팀 결과물 화면을 연다.
- [ ] 사진 3장과 PDF 1개를 고른다. 목록이 "갤러리 3, 자료 1" 로 나뉘고 제목이 파일 이름인지 본다.
- [ ] 대표 이미지를 두 번째 사진으로 바꾸고 올린다. 진행 표시 뒤 갤러리 3장, 대표 이미지, 자료 1건이 보이는지 본다.
- [ ] `.hwp` 같은 파일을 섞어 "올릴 수 없는 형식" 안내가 뜨는지 본다.
