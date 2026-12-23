"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { pendingShowcaseSave, setPendingShowcaseSave } from "@/app/_lib/pending-showcase-save";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";
import { UiButton } from "@/modules/translation/ui/localized-elements";
import { IconButton } from "@/shared/ui/icon-button";
import { CloseIcon, EditIcon } from "@/shared/ui/workspace-icons";

/**
 * 보이는 내용 바로 옆 연필. 누르면 그 자리에서 창이 열리고, 안에 결과물 탭의 편집 부품을 그대로 넣는다.
 * version 은 고치는 내용으로 만든 값이다. 저장이 성공하면 서버가 새 값으로 다시 그리므로 그때 창을 닫는다.
 * 실패하면 값이 그대로라 창이 열린 채 부품의 오류 문구가 보인다.
 */
export function EditInPlace({ label, version, text, badge = false, children }: {
  label: string;
  /** 단추나 그림 모서리에 겹쳐 놓는 작은 연필. 편집을 켜도 배치가 밀리지 않는다. */
  badge?: boolean;
  version: string;
  /** 비어 있는 자리처럼 연필만으로는 뜻이 약할 때 옆에 붙이는 글자. */
  text?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const firstVersion = useRef(version);

  // 창 안에서 글을 고쳤는지. 저장을 누르거나 저장이 끝나 새 내용이 오면 지운다.
  const dirty = useRef(false);
  useEffect(() => {
    if (firstVersion.current === version) return;
    firstVersion.current = version;
    dirty.current = false;
    dialogRef.current?.close();
  }, [version]);

  const [askDiscard, setAskDiscard] = useState<"readme" | "edit" | null>(null);
  // 버리고 닫으면 창 안 부품을 새로 그려, 다시 열었을 때 고치던 글이 남지 않게 한다.
  const [resetKey, setResetKey] = useState(0);
  const open = () => dialogRef.current?.showModal();
  // 저장하지 않은 내용(고친 글, 불러온 README)이 있으면 닫기 전에 한 번 묻는다.
  const canClose = () => {
    if (pendingShowcaseSave()) { setAskDiscard("readme"); return false; }
    if (dirty.current) { setAskDiscard("edit"); return false; }
    return true;
  };
  const close = () => { if (canClose()) dialogRef.current?.close(); };
  const discard = () => {
    setAskDiscard(null);
    setPendingShowcaseSave(null);
    dirty.current = false;
    setResetKey((key) => key + 1);
    dialogRef.current?.close();
  };
  const markDirty = (event: React.FormEvent) => {
    const target = event.target;
    // 파일 고르기는 고르자마자 올라가 저장된다. 글을 쓰는 칸만 센다.
    if (target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== "file" && target.type !== "hidden")) dirty.current = true;
  };

  return (
    <>
      {text ? (
        <UiButton type="button" aria-label={label} title={label} className="button-secondary button-compact gap-1.5" onClick={open}>
          <EditIcon className="size-4 shrink-0" /><span className="max-sm:sr-only"><UiText>{text}</UiText></span>
        </UiButton>
      ) : (
        <IconButton type="button" aria-label={label} title={label} className={badge ? "size-6! rounded-full border border-[var(--line)] bg-[var(--surface)] shadow-sm" : "size-9"} onClick={open}>
          <EditIcon className={badge ? "size-3" : "size-4"} />
        </IconButton>
      )}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => { if (!canClose()) event.preventDefault(); }}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100%-2rem))] overflow-y-auto overflow-x-hidden rounded-[var(--radius-panel)] border border-[var(--line-strong)] bg-[var(--surface)] p-0 text-left text-[var(--ink)] [overscroll-behavior:contain] backdrop:bg-[var(--backdrop)]"
      >
        <header className="flex items-center justify-between gap-5 border-b border-[var(--line)] px-5 py-4 sm:px-6">
          <h2 id={titleId} className="text-lg font-bold tracking-[-0.02em]"><UiText>{label}</UiText></h2>
          <UiButton type="button" aria-label={`${label} 닫기`} className="button-quiet min-w-11 shrink-0 px-0" onClick={close}>
            <CloseIcon className="size-5" />
          </UiButton>
        </header>
        <div
          key={resetKey}
          className="@container grid min-w-0 gap-5 px-5 py-5 sm:px-6 [&>*]:min-w-0"
          onInput={markDirty}
          onChange={markDirty}
          onSubmit={() => { dirty.current = false; }}
        >
          {children}
        </div>
        <ConfirmationDialog
          open={askDiscard !== null}
          description={askDiscard === "readme" ? "불러온 README 를 아직 저장하지 않았습니다. 닫을까요?" : "저장하지 않은 내용이 있습니다. 닫을까요?"}
          confirmLabel="닫기"
          onConfirm={discard}
          onCancel={() => setAskDiscard(null)}
        />
      </dialog>
    </>
  );
}
