"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { saveShowcaseBasicsAction } from "@/app/projects/[projectId]/_actions/team-report-actions";
import { inactiveSegmentClass, ViewSwitch } from "@/app/_components/view-switch";
import { pendingShowcaseSave } from "@/app/projects/[projectId]/_lib/pending-showcase-save";
import { initialReportActionState } from "@/app/projects/[projectId]/_lib/report-form-shared";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";

/** 고친 채 저장하지 않은 소개 글, 영상, 서비스 링크 폼이나 불러와 둔 README 가 있는지. */
function hasUnsavedShowcase() {
  return Boolean(document.querySelector("form[data-showcase-form]") || pendingShowcaseSave());
}

// 소개 글, 영상 링크 폼은 각자 저장 버튼을 갖고 있다. "방문자 화면" 전환은 고친 폼의 값과
// 불러와 두고 저장하지 않은 README 를 저장하고 방문자에게 보이는 프로젝트 상세로 보낸다.
// 사진, 대표 이미지, 자료는 고르는 즉시 올라가므로 여기서 다시 저장할 것이 없다.
export function ShowcaseSaveAllBar({ teamId, topicId }: { teamId: string; topicId: string }) {
  const router = useRouter();
  const [state, setState] = useState(initialReportActionState);
  const [pending, startTransition] = useTransition();
  const [leaveHref, setLeaveHref] = useState<string | null>(null);

  // 쓰던 소개 글을 저장 없이 왼쪽 메뉴나 다른 링크로 떠나면 사라진다. 떠나기 전에 묻는다.
  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (hasUnsavedShowcase()) event.preventDefault();
    }
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.origin !== location.origin) return;
      if (link.pathname === location.pathname || !hasUnsavedShowcase()) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveHref(link.pathname + link.search + link.hash);
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  function saveAll() {
    setState(initialReportActionState);
    startTransition(async () => {
      // 고친 칸이 있는 폼만 data-showcase-form 을 단다. 오가기만 할 때는 아무것도 저장하지 않는다.
      const edited = [...document.querySelectorAll<HTMLFormElement>("form[data-showcase-form]")];
      if (edited.length) {
        const data = new FormData();
        for (const form of edited) {
          for (const [key, value] of new FormData(form)) {
            if (typeof value === "string") data.set(key, value);
          }
        }
        data.set("teamId", teamId);
        const result = await saveShowcaseBasicsAction(data);
        if (result.status !== "success") return setState(result);
      }
      // 불러온 README 는 소개 글 칸보다 나중에 고른 것이라 뒤에 저장해 덮어쓰게 한다.
      const github = await pendingShowcaseSave()?.();
      if (github?.status === "error") return setState(github);
      router.push(`/topics/${topicId}?view=public`);
    });
  }

  // 편집과 방문자 화면을 오가는 전환. 방문자 화면으로 갈 때 쓰던 내용을 먼저 저장한다.
  return (
    <>
      <ConfirmationDialog
        open={leaveHref !== null}
        title="저장하지 않은 내용이 있습니다"
        description="이 화면을 떠나면 고친 내용이 사라집니다. 저장하려면 머물러서 저장 버튼을 누르세요."
        confirmLabel="저장하지 않고 떠나기"
        cancelLabel="머무르기"
        onConfirm={() => { const href = leaveHref; setLeaveHref(null); if (href) router.push(href); }}
        onCancel={() => setLeaveHref(null)}
      />
      {state.status === "error" ? <p role="alert" className="text-[0.8125rem] font-medium text-[var(--danger)]"><UiText>{state.message}</UiText></p> : null}
      <ViewSwitch
        active="edit"
        other={(
          <button type="button" className={inactiveSegmentClass} disabled={pending} onClick={saveAll}>
            <UiText>{pending ? "저장 중" : "방문자 화면"}</UiText>
          </button>
        )}
      />
    </>
  );
}
