import Link from "next/link";
import type { ReactNode } from "react";

import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiNav } from "@/modules/translation/ui/localized-elements";

const frameClass = "inline-flex shrink-0 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] p-0.5";
const segmentBase = "inline-flex min-h-8 items-center rounded-[calc(var(--radius-control)-2px)] px-3 text-[0.8125rem] font-medium";
const activeClass = `${segmentBase} bg-[var(--surface)] text-[var(--ink)] shadow-sm`;
export const inactiveSegmentClass = `${segmentBase} text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-60`;

/**
 * 결과물 편집 화면과 방문자 화면을 오가는 두 칸 전환. 지금 화면 칸은 눌린 모양, 다른 칸은 그쪽으로 가는 링크나 단추다.
 */
export function ViewSwitch({ active, other }: { active: "edit" | "visitor"; other: ReactNode }) {
  const current = <span aria-current="page" className={activeClass}><UiText>{active === "edit" ? "편집" : "방문자 화면"}</UiText></span>;
  return (
    <UiNav aria-label="화면 전환" className={frameClass}>
      {active === "edit" ? <>{current}{other}</> : <>{other}{current}</>}
    </UiNav>
  );
}

/** 방문자 화면에서 결과물 편집으로 돌아가는 전환. */
export function VisitorViewSwitch({ topicId }: { topicId: string }) {
  return <ViewSwitch active="visitor" other={<Link href={`/projects/${topicId}/artifacts`} className={inactiveSegmentClass}><UiText>{"편집"}</UiText></Link>} />;
}
