import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { nextJudgeTask } from "@/modules/advisor/domain/judge-task";
import { listJudgeRubrics } from "@/modules/advisor/infrastructure/prisma-scoring-sheet-query";
import { listAssignedProjects, reviewProgress } from "@/modules/advisor/infrastructure/prisma-advisor-workspace-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { cardClass, CardHead, Missing, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

import { JudgeTaskCard } from "@/app/_components/judge-task-card";
import { JudgeTimeline } from "@/app/advisor/_components/judge-timeline";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("심사");
}

// 프로젝트, 팀, 채점, 피드백, 다음 할 일. 목록 폭이 44rem 아래면 나머지 칸이 이름 밑으로 흐른다.
const rowGrid = "@min-[44rem]:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_6rem_4.5rem_4rem]";

export default async function AdvisorAssignmentsPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");

  const now = new Date();
  const [projects, judged] = await Promise.all([listAssignedProjects(prisma, actor.id), listJudgeRubrics(prisma, actor.id, now)]);
  const progress = await reviewProgress(prisma, actor.id, projects.flatMap(({ team }) => team ? [team.id] : []));
  const isUnscored = ({ team }: (typeof projects)[number]) => {
    const row = team ? progress.get(team.id) : undefined;
    return row ? row.scored < row.rubrics : false;
  };
  const unscored = projects.filter(isUnscored).length;
  // 목록은 이미 프로그램 순서로 정렬되어 온다. 같은 프로그램끼리 한 칸에 묶는다.
  const groups = projects.reduce<Array<{ id: string; name: string; projects: typeof projects }>>((result, topic) => {
    const last = result.at(-1);
    if (last?.id === topic.program.id) last.projects.push(topic);
    else result.push({ id: topic.program.id, name: topic.program.name, projects: [topic] });
    return result;
  }, []);
  const anyRubric = [...progress.values()].some(({ rubrics }) => rubrics > 0);
  const finding = !projects.length ? undefined : unscored
    ? <b className="font-semibold"><UiText>{`채점이 남은 프로젝트가 ${unscored}개 있습니다.`}</UiText></b>
    : anyRubric ? <UiText>{"모든 팀의 채점표를 저장했습니다."}</UiText> : <UiText>{"아직 채점표가 준비되지 않았습니다."}</UiText>;

  return (
    <ExplorerLayout>
      <div className="@container grid gap-3.5">
        <header>
          <h1 className="text-2xl font-bold leading-[1.875rem] text-[var(--ink)]"><UiText>{"심사"}</UiText></h1>
          {finding ? <p className="mt-1.5 text-sm text-[var(--ink)]">{finding}</p> : null}
        </header>

        {judged.filter(({ rubrics }) => rubrics.length > 0).map((program) => (
          <div key={program.programId} className="grid gap-2">
            <JudgeTaskCard programName={program.programName} task={nextJudgeTask(program.rubrics, now)} />
            <JudgeTimeline rubrics={program.rubrics} programEndsAt={program.programEndsAt} now={now} />
          </div>
        ))}

        {projects.length === 0 ? (
          <section aria-labelledby="advisor-assignments-title" className={cardClass}>
            <CardHead id="advisor-assignments-title" title={<UiText>{"채점할 팀"}</UiText>} count={<>0<UiText>{"개"}</UiText></>} />
            <div role="status" className="border-t border-[var(--line)] px-5 py-4 text-[0.8125rem]">
              <h3 className="font-medium text-[var(--ink)]"><UiText>{"채점할 팀이 없습니다"}</UiText></h3>
              <p className="mt-0.5 text-[var(--muted)]"><UiText>{"심사위원으로 지정된 프로그램에 팀이 생기면 이곳에 표시됩니다."}</UiText></p>
            </div>
          </section>
        ) : groups.map((group) => {
          const remaining = group.projects.filter(isUnscored).length;
          return (
            // 프로그램마다 접는 칸. 채점이 남은 프로그램은 펼친 채로 열린다.
            <details key={group.id} open={remaining > 0 || groups.length === 1} className={`${cardClass} @container group/program`}>
              <summary className="flex cursor-pointer list-none items-center gap-2.5 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0 fill-none stroke-[var(--muted)] stroke-[1.8] transition-transform group-open/program:rotate-90"><path d="m8 4 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <h2 className="min-w-0 truncate text-base font-semibold leading-[1.375rem] text-[var(--ink)]"><UiText>{group.name}</UiText></h2>
                <span className="text-[0.8125rem] tabular-nums text-[var(--muted)]">{group.projects.length}<UiText>{"팀"}</UiText></span>
                {remaining ? <span className="ml-auto"><Pill tone="accent"><UiText>{`채점 남음 ${remaining}`}</UiText></Pill></span> : null}
              </summary>
              <div aria-hidden="true" className={`hidden h-9 items-center gap-x-4 border-t border-[var(--line)] px-5 text-xs text-[var(--muted)] @min-[44rem]:grid ${rowGrid}`}>
                <span><UiText>{"프로젝트"}</UiText></span>
                <span><UiText>{"팀"}</UiText></span>
                <span className="text-right"><UiText>{"채점"}</UiText></span>
                <span className="text-right"><UiText>{"피드백"}</UiText></span>
                <span />
              </div>
              <ul>
                {group.projects.map((topic) => {
                  const row = topic.team ? progress.get(topic.team.id) : undefined;
                  const toScore = isUnscored(topic);
                  return (
                    <li key={topic.id} className={`group relative grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-[var(--line)] px-5 py-3 transition-colors hover:bg-[#fafbfc] @min-[44rem]:items-center ${rowGrid}`}>
                      {/* 줄 전체가 상세로 가는 손잡이다. 줄 안에 다른 버튼이 없어 겹치지 않는다. */}
                      <Link href={`/advisor/${topic.id}`} aria-labelledby={`advisor-topic-${topic.id}`} className="absolute inset-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--primary)]" />
                      <div className="min-w-0">
                        <h3 id={`advisor-topic-${topic.id}`} className="truncate text-sm font-medium leading-5 text-[var(--ink)] group-hover:text-[var(--primary)] [overflow-wrap:anywhere]"><UiText>{topic.title}</UiText></h3>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.8125rem] @min-[44rem]:contents">
                        <div className="flex min-w-0 items-center gap-2">
                          {topic.team ? <span className="truncate text-[var(--ink)]"><UiText>{topic.team.name}</UiText></span> : null}
                          <Pill>{topic.team ? topic.team.confirmedAt ? "팀 확정" : "팀 구성 중" : "팀 미구성"}</Pill>
                        </div>
                        {/* 값이 없는 칸은 넓은 표에서만 회색 줄표로 남기고, 좁은 줄에서는 칸째 뺀다. */}
                        {row && row.rubrics ? (
                          <span className="whitespace-nowrap tabular-nums @min-[44rem]:text-right">
                            <span className="text-[var(--muted)] @min-[44rem]:hidden"><UiText>{"채점"}</UiText> </span>
                            <span className={toScore ? "font-medium text-[var(--ink)]" : "text-[var(--muted)]"}>{row.scored} / {row.rubrics}</span>
                          </span>
                        ) : <span className="hidden text-right @min-[44rem]:block"><Missing /></span>}
                        {row ? (
                          <span className="whitespace-nowrap tabular-nums @min-[44rem]:text-right">
                            <span className="text-[var(--muted)] @min-[44rem]:hidden"><UiText>{"피드백"}</UiText> </span>
                            <span className="text-[var(--ink)]">{row.feedback}<UiText>{"건"}</UiText></span>
                          </span>
                        ) : <span className="hidden text-right @min-[44rem]:block"><Missing /></span>}
                        <span aria-hidden="true" className="ml-auto whitespace-nowrap font-medium text-[var(--primary)] @min-[44rem]:ml-0 @min-[44rem]:justify-self-end">
                          <UiText>{toScore ? "채점" : "열기"}</UiText>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </div>
    </ExplorerLayout>
  );
}
