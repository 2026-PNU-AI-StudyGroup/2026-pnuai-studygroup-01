import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ProjectRepositoryCallout, ServiceLinkButton } from "@/app/_components/project-link-buttons";
import { AdvisorFeedbackForm } from "@/app/advisor/_components/advisor-feedback-form";
import { AdvisorScoringForm } from "@/app/advisor/_components/advisor-scoring-form";
import { scoringPhase } from "@/modules/advisor/domain/scoring-phase";
import { findAdvisorReview, findAssignedProject, listAssignedProjects, nextAssignedProject, reviewProgress } from "@/modules/advisor/infrastructure/prisma-advisor-workspace-query";
import { ProjectMediaCarousel } from "@/app/_components/project-media-carousel";
import { buildShowcaseMedia, ProjectArtifactSection } from "@/app/_components/project-showcase-sections";
import { resolveShowcaseRepository } from "@/modules/team/domain/showcase-repository";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { cardClass, CardHead, daysUntil, ObjectHeader, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { LocalizedMarkdown } from "@/modules/translation/ui/localized-markdown";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("심사");
}

export default async function AdvisorProjectDetailPage({ params }: { params: Promise<{ topicId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { topicId } = await params;
  const topic = await findAssignedProject(prisma, actor.id, topicId);
  if (!topic) notFound();
  const [review, projects] = await Promise.all([
    topic.team ? findAdvisorReview(prisma, actor.id, topic.team.id) : null,
    listAssignedProjects(prisma, actor.id),
  ]);
  // 목록으로 돌아가지 않고 다음 프로젝트로 바로 넘어간다.
  const progress = await reviewProgress(prisma, actor.id, projects.flatMap(({ team }) => team ? [team.id] : []));
  const next = nextAssignedProject(projects, topic.id, progress);
  // 채점표가 붙은 팀 가운데 아직 다 저장하지 않은 팀. 전체에서 몇 번째인지, 다 끝났는지 알려 준다.
  const scorable = [...progress.values()].filter(({ rubrics }) => rubrics > 0);
  const remainingTeams = scorable.filter(({ rubrics, scored }) => scored < rubrics).length;
  const allScored = scorable.length > 0 && remainingTeams === 0;
  const nextStep = next?.unscored
    ? { href: `/advisor/${next.project.id}`, label: "다음 채점할 프로젝트" }
    : allScored ? { href: "/advisor", label: "심사 목록으로" } : undefined;
  const now = new Date();
  const repository = topic.team ? resolveShowcaseRepository({ artifacts: topic.team.artifacts, sourceUrl: topic.sourceUrl }) : null;
  const showcaseArtifacts = (topic.team?.artifacts ?? []).map(({ fileId, externalUrl, ...artifact }) => ({ ...artifact, fileId: fileId ?? undefined, externalUrl: externalUrl ?? undefined }));
  const showcase = topic.team ? buildShowcaseMedia({ artifacts: showcaseArtifacts, title: topic.title, thumbnailPath: topic.thumbnailPath, posterPath: topic.posterPath }) : null;
  const rubrics = review?.rubrics ?? [];
  // 한 번이라도 저장한 채점표는 항목마다 점수가 들어 있다(빈 칸은 저장되지 않는다).
  const savedCount = rubrics.filter(({ criteria }) => criteria.every(({ points }) => points !== null)).length;
  const nextDue = rubrics.map(({ gradingDueAt }) => gradingDueAt).filter((due) => due >= now).sort((a, b) => a.getTime() - b.getTime())[0];
  const dueDays = nextDue ? daysUntil(nextDue, now) : null;
  const programEnded = now > topic.program.endsAt;
  const finding = rubrics.length ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      <b className="font-semibold"><UiText>{`채점표 ${savedCount}/${rubrics.length} 저장`}</UiText></b>
      {dueDays !== null ? <Pill tone={dueDays <= 2 ? "warning" : "accent"}>{dueDays === 0 ? "오늘 마감" : `D-${dueDays}`}</Pill> : null}
      {scorable.length ? <Pill tone={allScored ? "success" : "plain"}>{allScored ? "전 팀 완료" : `남은 팀 ${remainingTeams}/${scorable.length}`}</Pill> : null}
    </span>
  ) : programEnded ? <UiText>{"프로그램이 종료되어 더 이상 작성할 수 없습니다."}</UiText> : undefined;

  return (
    <ExplorerLayout>
      <div className="@container grid gap-3.5">
        <ObjectHeader
          id="advisor-project-title"
          title={<UiText>{topic.title}</UiText>}
          titleAside={topic.team ? undefined : <Pill>{"팀 미구성"}</Pill>}
          meta={<><UiText>{topic.program.name}</UiText>{topic.team ? <>, <UiText>{topic.team.name}</UiText></> : null}</>}
          finding={finding}
          actions={(
            <>
              <Link href="/advisor" className="button-secondary button-compact"><UiText>{"심사 목록"}</UiText></Link>
              {/* 심사는 서비스와 저장소를 직접 열어 보며 한다. 결과물 목록 속에서 찾지 않게 머리에 둔다. */}
              {topic.serviceUrl ? <ServiceLinkButton url={topic.serviceUrl} primary={false} /> : null}
              {repository ? <ProjectRepositoryCallout repository={repository} /> : null}
              {next ? (
                <Link href={`/advisor/${next.project.id}`} className={`${next.unscored ? "button-primary" : "button-secondary"} button-compact`}>
                  <UiText>{next.unscored ? "다음 채점할 프로젝트" : "다음 프로젝트"}</UiText>
                </Link>
              ) : null}
            </>
          )}
        />

        {!topic.team ? (
          <section aria-labelledby="advisor-project-empty" className={`${cardClass} px-5 py-4 text-[0.8125rem]`}>
            <h2 id="advisor-project-empty" className="font-medium text-[var(--ink)]"><UiText>{"팀이 아직 구성되지 않았습니다"}</UiText></h2>
          </section>
        ) : (
          // 넓으면 왼쪽에 볼 것(소개, 결과물, 보고서), 오른쪽에 할 것(채점, 피드백).
          <div className="grid items-start gap-3.5 @min-[64rem]:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="grid min-w-0 gap-3.5">
              {/* 방문자 화면, 학생 편집 화면과 같은 순서로 본다. 시연 영상과 사진, 소개 글, 자료, 그리고 심사용 보고서. */}
              <section aria-labelledby="advisor-project-intro" className={`${cardClass} pb-5`}>
                <CardHead id="advisor-project-intro" title={<UiText>{"프로젝트 소개"}</UiText>} />
                {showcase && showcase.media.length ? <div className="px-5 pb-4"><ProjectMediaCarousel items={showcase.media} /></div> : null}
                <LocalizedMarkdown text={topic.team.showcaseIntro ?? topic.description} allowHtml className="space-y-3 px-5 text-[0.9375rem] leading-7 text-[var(--ink)]" />
              </section>

              {showcase ? <ProjectArtifactSection artifacts={showcaseArtifacts} sourceUrl={topic.sourceUrl} embeddedIds={showcase.embeddedIds} galleryIds={showcase.galleryIds} repositoryShownAbove={Boolean(repository)} /> : null}

              <section aria-labelledby="advisor-project-reports" className={cardClass}>
                <CardHead
                  id="advisor-project-reports"
                  title={<UiText>{"보고서"}</UiText>}
                  count={topic.team.reports.length ? <UiText>{`${topic.team.reports.filter(({ versions }) => versions.length).length} / ${topic.team.reports.length}건 제출`}</UiText> : undefined}
                />
                {topic.team.reports.length === 0 ? (
                  <p className="px-5 pb-4 text-[0.8125rem] text-[var(--muted)]"><UiText>{"제출된 보고서가 없습니다."}</UiText></p>
                ) : (
                  <ul>
                    {topic.team.reports.map((report) => {
                      const latest = report.versions[0];
                      return (
                        <li key={report.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-[var(--line)] px-5 py-2.5">
                          <div className="min-w-0 leading-5">
                            <p className="truncate text-sm font-medium text-[var(--ink)]"><UiText>{report.titleSnapshot}</UiText></p>
                            {latest ? (
                              <p className="truncate text-xs tabular-nums text-[var(--muted)]">
                                <UiText>{"버전"}</UiText> {latest.version}, {latest.file.originalName}, <UiDate value={latest.submittedAt} mode="dateTime" />
                              </p>
                            ) : <p className="text-xs text-[var(--muted)]"><UiText>{"제출 전"}</UiText></p>}
                          </div>
                          {latest ? (
                            <a className="button-secondary button-compact font-medium" href={`/api/files/${latest.fileId}`}><UiText>{"파일 다운로드"}</UiText></a>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <div className="grid min-w-0 gap-3.5">
              {rubrics.length ? rubrics.map((rubric) => (
                <AdvisorScoringForm
                  key={rubric.id}
                  topicId={topic.id}
                  rubricId={rubric.id}
                  title={rubric.title}
                  dueAt={rubric.gradingDueAt}
                  criteria={rubric.criteria}
                  finalized={Boolean(rubric.finalizedAt)}
                  submitted={rubric.submitted}
                  readOnly={scoringPhase(rubric, topic.program.endsAt, now) !== "SCORING" || rubric.submitted}
                  next={nextStep}
                />
              )) : (
                <section aria-labelledby="advisor-project-scoring" className={cardClass}>
                  <CardHead id="advisor-project-scoring" title={<UiText>{"채점표"}</UiText>} />
                  <p className="px-5 pb-4 text-[0.8125rem] text-[var(--muted)]"><UiText>{"채점표가 준비되지 않았습니다."}</UiText></p>
                </section>
              )}
              <AdvisorFeedbackForm topicId={topic.id} feedback={review?.feedback ?? []} readOnly={programEnded} />
            </div>
          </div>
        )}
      </div>
    </ExplorerLayout>
  );
}
