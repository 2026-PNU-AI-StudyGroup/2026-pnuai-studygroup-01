import Link from "next/link";

import type { JudgeTask } from "@/modules/advisor/domain/judge-task";
import { cardClass, Pill } from "@/modules/project-program/ui/work-screen";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";

const sheetHref = (rubricId: string) => `/advisor/sheet/${rubricId}`;

/** 심사위원이 지금 할 한 가지. 프로그램마다 하나. */
export function JudgeTaskCard({ programName, task }: { programName: string; task: JudgeTask }) {
  const action = task.kind === "FINISHED" ? null
    : task.kind === "MEETING" ? { label: "종합 보기", href: `${sheetHref(task.rubricId)}?tab=summary` }
    : { label: task.kind === "DONE_EARLY" ? "시트 보기" : "채점 시트 열기", href: sheetHref(task.rubricId) };
  return (
    <section aria-label={programName} className={`${cardClass} flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4`}>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="truncate text-xs text-[var(--muted)]"><UiText>{programName}</UiText></p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-[var(--ink)]">
          {task.kind === "SCORE" ? (
            <>
              <span><UiText>{task.title}</UiText></span>
              <Pill tone="accent">{`${task.total}팀 중 ${task.remaining}팀 남음`}</Pill>
              <span className="text-[var(--muted)]"><UiText>{"마감"}</UiText> <UiDate value={task.dueAt} mode="dateTime" /></span>
            </>
          ) : task.kind === "DONE_EARLY" ? <UiText>{"다 채웠습니다. 마감 전까지 고칠 수 있어요"}</UiText>
          : task.kind === "MEETING" ? <UiText>{"정리 회의 중"}</UiText>
          : task.kind === "UPCOMING" ? <><UiText>{"다음 심사"}</UiText> · <UiDate value={task.dueAt} mode="date" /></>
          : <UiText>{"심사가 끝났습니다"}</UiText>}
        </p>
      </div>
      {action ? <Link href={action.href} className="button-primary button-compact"><UiText>{action.label}</UiText></Link> : null}
    </section>
  );
}
