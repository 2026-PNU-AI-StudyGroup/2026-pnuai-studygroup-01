import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminSidebar } from "@/app/_components/admin-sidebar";
import { AdminPager, AdminWorkspace, adminHeadRow, adminRow } from "@/app/_components/admin-workspace";
import { AppShell } from "@/app/_components/app-shell";
import { HELP_QUESTION_PAGE_SIZE, listHelpQuestions, NOT_IN_REFERENCE, summarizeHelpQuestions } from "@/modules/help-assistant/infrastructure/prisma-help-question-log";
import type { UserRole } from "@/modules/identity/domain/user-role";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { cardClass, CardHead, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { firstSearchParam, type SearchParamValue } from "@/shared/ui/search-param";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("도움말 질문");
}

const roleLabel: Record<UserRole, string> = { STUDENT: "학생", PROFESSOR: "교수", ADMIN: "관리자", ADVISOR: "외부 심사위원" };

// 일시, 역할, 질문과 답, 결과. 좁으면 앞 칸 아래로 흐른다.
const columns = "@min-[48rem]:grid-cols-[9.5rem_4.5rem_minmax(0,1fr)_5.5rem]";

export default async function HelpQuestionsPage({ searchParams }: { searchParams: Promise<{ page?: SearchParamValue }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") redirect("/topics");
  const params = await searchParams;
  const page = Math.max(1, Number(firstSearchParam(params.page) ?? "1") || 1);
  const [data, usage] = await Promise.all([listHelpQuestions(page), summarizeHelpQuestions()]);
  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/admin/help-questions" crumbs={[{ label: "도움말 질문" }]} panel={<AdminSidebar currentPath="/admin/help-questions" />}>
      <AdminWorkspace
        title="도움말 질문"
        description={(
          <span className="inline-flex flex-wrap items-center gap-2">
            <Pill tone="plain">{"질문자 기록 안 함"}</Pill>
            <Pill tone="warning">{"답 없음: 빠른 참조에 없음"}</Pill>
            <Pill tone="danger">{"실패: 챗봇 연결 오류"}</Pill>
          </span>
        )}
      >
        <section aria-labelledby="help-usage-title" className={`${cardClass} @container`}>
          <CardHead id="help-usage-title" title={<UiText>{"사용 현황"}</UiText>} count={<UiText>{"전체 기간"}</UiText>} />
          <div className="grid gap-x-8 gap-y-6 border-t border-[var(--line)] p-5 @min-[52rem]:grid-cols-3">
            <RankList title="많이 물어본 기능" empty="아직 답한 질문이 없습니다." items={usage.topTasks} />
            <RankList title="질문이 나온 메뉴" empty="아직 질문이 없습니다." items={usage.topMenus} />
            <RankList title="답하지 못한 질문이 나온 메뉴" empty="답하지 못한 질문이 없습니다." items={usage.unansweredMenus} tone="warning" />
          </div>
        </section>
        <section aria-labelledby="help-question-list-title" className={`${cardClass} @container`}>
          <CardHead
            id="help-question-list-title"
            title={<UiText>{"질문 기록"}</UiText>}
            count={<>{data.total.toLocaleString("ko-KR")}<UiText>{"건"}</UiText>{", "}<UiText>{"답 없음"}</UiText>{" "}{data.unanswered.toLocaleString("ko-KR")}{", "}<UiText>{"실패"}</UiText>{" "}{data.failed.toLocaleString("ko-KR")}</>}
          />
          {data.items.length === 0 ? (
            <p role="status" className="border-t border-[var(--line)] px-5 py-4 text-[0.8125rem] text-[var(--muted)]"><UiText>{"아직 들어온 질문이 없습니다."}</UiText></p>
          ) : (
            <>
              <div aria-hidden="true" className={`${adminHeadRow} ${columns}`}>
                <span><UiText>{"일시"}</UiText></span>
                <span><UiText>{"역할"}</UiText></span>
                <span><UiText>{"질문과 답"}</UiText></span>
                <span><UiText>{"결과"}</UiText></span>
              </div>
              <ol>
                {data.items.map((entry) => {
                  const unanswered = !entry.failed && entry.answer?.includes(NOT_IN_REFERENCE);
                  return (
                    <li key={entry.id} className={`${adminRow} grid-cols-[minmax(0,1fr)_auto] text-[0.8125rem] ${columns}`}>
                      <time className="tabular-nums text-[var(--muted)]" dateTime={entry.createdAt.toISOString()}><UiDate value={entry.createdAt} mode="dateTime" /></time>
                      <span className="justify-self-end text-[var(--muted)] @min-[48rem]:justify-self-start @min-[48rem]:text-[var(--ink)]"><UiText>{roleLabel[entry.role]}</UiText></span>
                      <div className="col-span-2 min-w-0 @min-[48rem]:col-span-1">
                        <p className="break-words text-sm font-medium text-[var(--ink)]">{entry.question}</p>
                        {entry.answer ? <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-[var(--muted)]">{entry.answer}</p> : null}
                        {entry.page ? <p className="mt-0.5 truncate font-mono text-xs text-[var(--muted)]">{entry.page}</p> : null}
                      </div>
                      <span className="col-span-2 @min-[48rem]:col-span-1">
                        {entry.failed ? <Pill tone="danger">{"실패"}</Pill> : unanswered ? <Pill tone="warning">{"답 없음"}</Pill> : <Pill>{"답함"}</Pill>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          <AdminPager label="도움말 질문 페이지" page={data.page} totalPages={data.totalPages} pageSize={HELP_QUESTION_PAGE_SIZE} total={data.total} href={(next) => `/admin/help-questions?page=${next}`} />
        </section>
      </AdminWorkspace>
    </AppShell>
  );
}

/** 이름과 건수를 막대로. 가장 많은 항목이 꽉 찬 막대다. */
function RankList({ title, empty, items, tone = "accent" }: { title: string; empty: string; items: Array<{ name: string; count: number }>; tone?: "accent" | "warning" }) {
  const max = items[0]?.count ?? 0;
  return (
    <div className="min-w-0">
      <h3 className="text-[0.8125rem] font-semibold text-[var(--ink)]"><UiText>{title}</UiText></h3>
      {items.length === 0 ? (
        <p className="mt-2 text-[0.8125rem] text-[var(--muted)]"><UiText>{empty}</UiText></p>
      ) : (
        <ol className="mt-3 flex flex-col gap-2.5">
          {items.map((item) => (
            <li key={item.name} className="text-[0.8125rem]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[var(--ink)]"><UiText>{item.name}</UiText></span>
                <span className="shrink-0 tabular-nums text-[var(--muted)]">{item.count}<UiText>{"건"}</UiText></span>
              </div>
              <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div className={`h-full rounded-full ${tone === "warning" ? "bg-[var(--warning-ink)] opacity-60" : "bg-[var(--primary)]"}`} style={{ width: `${Math.max(6, Math.round((item.count / max) * 100))}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
