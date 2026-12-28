"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";

import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";

// 화면에 시트가 하나뿐이라 모듈 변수 하나로 충분하다
let sheetDirty = false;
export function setSheetDirty(dirty: boolean) {
  sheetDirty = dirty;
}

/** 저장 안 된 칸이 있으면 화면 안 이동 전에 묻는다. beforeunload 는 Link 이동을 못 잡는다. */
export function UnsavedGuardLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onClick"> & { href: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Link
        {...props}
        href={href}
        onClick={(event) => {
          if (!sheetDirty) return;
          event.preventDefault();
          setAsking(true);
        }}
      />
      <ConfirmationDialog
        open={asking}
        description="저장하지 않은 항목이 있습니다. 이동할까요?"
        confirmLabel="이동"
        onConfirm={() => {
          setAsking(false);
          router.push(href);
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
