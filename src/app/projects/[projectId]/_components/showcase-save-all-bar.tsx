"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveShowcaseBasicsAction } from "@/app/projects/[projectId]/_actions/team-report-actions";
import { inactiveSegmentClass, ViewSwitch } from "@/app/_components/view-switch";
import { pendingShowcaseSave } from "@/app/projects/[projectId]/_lib/pending-showcase-save";
import { initialReportActionState } from "@/app/projects/[projectId]/_lib/report-form-shared";
import { UiText } from "@/modules/translation/ui/i18n-provider";

// 소개 글, 영상 링크 폼은 각자 저장 버튼을 갖고 있다. "방문자 화면" 전환은 고친 폼의 값과
// 불러와 두고 저장하지 않은 README 를 저장하고 방문자에게 보이는 프로젝트 상세로 보낸다.
// 사진, 대표 이미지, 자료는 고르는 즉시 올라가므로 여기서 다시 저장할 것이 없다.
export function ShowcaseSaveAllBar({ teamId, topicId }: { teamId: string; topicId: string }) {
  const router = useRouter();
  const [state, setState] = useState(initialReportActionState);
  const [pending, startTransition] = useTransition();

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
