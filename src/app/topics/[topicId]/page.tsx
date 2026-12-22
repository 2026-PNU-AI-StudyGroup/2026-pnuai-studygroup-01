import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ProjectRepositoryCallout, ServiceLinkButton } from "@/app/_components/project-link-buttons";
import { AppShell } from "@/app/_components/app-shell";
import { VisitorViewSwitch } from "@/app/_components/view-switch";
import { ArchivedProjectDetail } from "@/app/topics/_components/archived-project-detail";
import {
  ArtifactAddEdit,
  artifactRowAction,
  EmptySlot,
  GithubEdit,
  IntroEdit,
  MediaEdit,
  ServiceLinkEdit,
  ShowcaseViewSwitch,
  ThumbnailEdit,
  WithBadge,
} from "@/app/topics/_components/showcase-edit-blocks";
import { loadShowcaseEditContext } from "@/app/projects/[projectId]/_lib/showcase-edit-context";
import { ProjectDetailShell } from "@/app/topics/_components/project-detail-shell";
import { isTopicRecruiting, ProjectApplicationAction } from "@/app/topics/_components/project-application-action";
import { ProjectMediaCarousel } from "@/app/_components/project-media-carousel";
import { ArchivedProjectVoteAction } from "@/app/topics/_components/project-vote-control";
import {
  buildShowcaseMedia,
  ProjectArtifactSection,
  resolveShowcaseRepository,
} from "@/app/_components/project-showcase-sections";
import { LocalizedMarkdown } from "@/modules/translation/ui/localized-markdown";
import { ProgramSidebar } from "@/app/topics/_components/program-sidebar";
import { ProgramScheduleCard } from "@/app/topics/_components/project-portal-chrome";
import { cardClass, CardHead, daysUntil, KpiStrip, ObjectHeader, Pill, Thumb } from "@/modules/project-program/ui/work-screen";
import { buildAdminProgramSidebarItems } from "@/app/topics/_lib/program-sidebar-items";
import { loadProgramSidebarItems } from "@/app/topics/_lib/load-program-sidebar-items";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ProjectProgramService } from "@/modules/project-program/application/manage-project-programs";
import { PrismaProjectProgramRepository } from "@/modules/project-program/infrastructure/prisma-project-program-repository";
import { listProgramCategoryOrder } from "@/modules/project-program/infrastructure/prisma-program-category-order-repository";
import { ProjectVotingService } from "@/modules/project-voting/application/manage-project-voting";
import { PrismaProjectVotingRepository } from "@/modules/project-voting/infrastructure/prisma-project-voting-repository";
import { ListArchivedProjectsService } from "@/modules/team/application/archive-projects";
import { TeamWorkspaceQueryService } from "@/modules/team/application/manage-team-workspace";
import { PrismaStudentTeamRecruitmentQueryRepository } from "@/modules/student-team/infrastructure/prisma-student-team-recruitment-query-repository";
import { PrismaTeamArchiveQueryRepository } from "@/modules/team/infrastructure/prisma-team-archive-query-repository";
import { PrismaTeamWorkspaceQueryRepository } from "@/modules/team/infrastructure/prisma-team-workspace-query-repository";
import { ListAdminTopicPreviewService } from "@/modules/topic/application/list-admin-topic-preview";
import { ListPublishedTopicsService } from "@/modules/topic/application/list-published-topics";
import { PrismaTopicQueryRepository } from "@/modules/topic/infrastructure/prisma-topic-query-repository";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { teamStatusPresentation } from "@/modules/team/ui/team-status-presentation";
import { ProgramIcon } from "@/shared/ui/program-icon";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { SettingsIcon } from "@/shared/ui/workspace-icons";
import { judgedTopicWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";

const monthDay = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" });

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("프로젝트 상세");
}

export default async function TopicDetailPage({ params, searchParams }: { params: Promise<{ topicId: string }>; searchParams: Promise<{ view?: string; edit?: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { topicId } = await params;
  // 팀원과 담당 교수, 조교에게 프로젝트 주소는 하나다. 소개와 작업 공간이 따로 있으면 둘 사이를
  // 오가며 같은 정보를 두 번 읽는다. 방문자에게 어떻게 보이는지는 작업 공간에서 ?view=public 으로 연다.
  // 관리자는 모든 작업 공간이 열리지만 상세를 보며 평가하는 일이 많아 바로 보내지 않고 버튼만 둔다.
  // 자문위원도 권한 조건상 작업 공간이 열리지만 심사는 /advisor 화면에서 하므로 버튼도 두지 않는다.
  const canOpenWorkspace = actor.role !== "ADVISOR"
    && await new TeamWorkspaceQueryService(new PrismaTeamWorkspaceQueryRepository(prisma)).canOpen(actor, topicId);
  const query = await searchParams;
  if (canOpenWorkspace && actor.role !== "ADMIN" && query.view !== "public") redirect(`/projects/${topicId}`);
  // 결과물을 고칠 수 있는 사람(팀원 학생, 관리자)에게 이 화면이 곧 편집 화면이다. ?edit=1 이면 덩어리마다 연필.
  // 권한이 없으면 ?edit=1 이 붙어 와도 방문자 화면 그대로다.
  const editContext = canOpenWorkspace ? await loadShowcaseEditContext(topicId) : null;
  const editing = query.edit === "1" && editContext !== null && !editContext.firstUpload;
  const editSwitch = editContext
    ? <ShowcaseViewSwitch topicId={topicId} mode={editing ? "edit" : "visitor"} firstUpload={editContext.firstUpload} />
    : null;
  // 팀원 학생은 결과물을 고치다 방문자 화면을 확인하러 오므로 편집으로 바로 돌아가는 전환을 둔다.
  const workspaceLink = editSwitch && actor.role === "STUDENT"
    ? editSwitch
    : canOpenWorkspace && actor.role === "STUDENT"
    ? <VisitorViewSwitch topicId={topicId} />
    : canOpenWorkspace
    ? <Link href={`/projects/${topicId}`} className="button-secondary button-compact gap-1.5"><SettingsIcon className="size-4 shrink-0" /><UiText>{"진행 현황"}</UiText></Link>
    // 팀이 아직 없는 프로젝트는 작업 공간이 없다. 관리자는 주제 관리 화면에서 고치거나 지운다.
    : actor.role === "ADMIN"
    ? <Link href={`/professor/topics/${topicId}`} className="button-secondary button-compact gap-1.5"><SettingsIcon className="size-4 shrink-0" /><UiText>{"프로젝트 관리"}</UiText></Link>
    : null;
  const audience = actor.role === "ADMIN" ? "ADMIN" : actor.role === "PROFESSOR" ? "FACULTY" : "STUDENT";
  const archivedProject = await new ListArchivedProjectsService(new PrismaTeamArchiveQueryRepository(prisma, audience)).find(topicId);

  if (archivedProject) {
    const [sidebarItems, ballot, categoryOrder] = await Promise.all([
      loadProgramSidebarItems("past", {}, audience),
      new ProjectVotingService(new PrismaProjectVotingRepository(prisma)).getBallot(actor, archivedProject.programId),
      listProgramCategoryOrder(prisma),
    ]);
    return <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={`/topics/${topicId}`} crumbs={[{ label: archivedProject.programName, href: `/topics?view=past&programId=${encodeURIComponent(archivedProject.programId)}` }, { label: archivedProject.topicTitle }]} panel={<ProgramSidebar selectedItemLinkable items={sidebarItems} selectedId={archivedProject.programId} showSettings={actor.role === "ADMIN"} categoryOrder={categoryOrder} />}><ExplorerLayout>
      <ArchivedProjectDetail project={archivedProject} ballot={ballot ?? undefined} workspaceLink={workspaceLink} /></ExplorerLayout></AppShell>;
  }

  const topicRepository = new PrismaTopicQueryRepository(prisma, audience);
  const topic = actor.role === "ADMIN"
    ? await new ListAdminTopicPreviewService(topicRepository).find(actor, topicId)
    : await new ListPublishedTopicsService(topicRepository).find(topicId, actor.role === "STUDENT" ? actor.id : undefined);
  if (!topic) notFound();

  const now = new Date();
  const recruiting = isTopicRecruiting(topic, now);
  const canApply = actor.role === "STUDENT" && !topic.studentProjectCreationEnabled;
  const [sidebarItems, categoryOrder, leaderTeams, ballot, judging] = await Promise.all([
    actor.role === "ADMIN"
      ? new ProjectProgramService(new PrismaProjectProgramRepository(prisma)).listAll(actor).then((programs) => buildAdminProgramSidebarItems(programs, now))
      : loadProgramSidebarItems("active", {}, audience),
    listProgramCategoryOrder(prisma),
    canApply && recruiting && !topic.ownApplicationStatus
      ? new PrismaStudentTeamRecruitmentQueryRepository(prisma).listLeaderTeams(actor.id)
      : Promise.resolve([]),
    new ProjectVotingService(new PrismaProjectVotingRepository(prisma)).getBallot(actor, topic.programId),
    // 이 프로젝트를 채점하는 심사위원이면 상세에서 바로 채점 화면으로 간다.
    prisma.topic.count({ where: { id: topicId, ...judgedTopicWhere(actor.id) } }).then((count) => count > 0),
  ]);
  // 지난 프로젝트 상세처럼 진행 중 상세에서도 바로 투표한다. 목록으로 돌아가지 않아도 된다.
  const canVoteHere = ballot?.phase === "OPEN" && ballot.candidates.some(({ id }) => id === topic.id);
  // 방문자가 이 프로젝트에 어떻게 들어오는지 한 자리에 둔다. 교수 제안 프로젝트는 여기서 지원하고,
  // 학생이 팀을 꾸리는 프로그램은 팀 모집에서 합류한다.
  const applicationAction = <ProjectApplicationAction topic={topic} canApply={canApply} recruiting={recruiting} leaderTeams={leaderTeams} />;
  // 이미 이 팀에 있는 학생에게 합류 안내는 필요 없다.
  const onThisTeam = topic.authorId === actor.id || Boolean(topic.teamMembers?.some(({ userId }) => userId === actor.id));
  const joinGuide = actor.role === "STUDENT" && !onThisTeam && topic.studentProjectCreationEnabled && topic.programExecutionEndsAt > now
    ? <Link href="/recruitments" className="button-secondary button-compact"><UiText>{"팀 모집에서 합류"}</UiText></Link>
    : null;
  const { media, embeddedIds, galleryIds } = buildShowcaseMedia({
    artifacts: topic.artifacts,
    title: topic.title,
    thumbnailPath: topic.thumbnailPath,
    posterPath: topic.posterPath,
  });
  // 심사는 저장소의 리드미를 읽고 이뤄진다. 사진과 소개 아래에 묻히지 않게 머리말로 올린다.
  const repository = resolveShowcaseRepository({ artifacts: topic.artifacts, sourceUrl: topic.sourceUrl });
  const teamLeader = topic.teamMembers?.find(({ role }) => role === "LEADER");
  const teamMembers = topic.teamMembers?.filter(({ role }) => role === "MEMBER") ?? [];

  const status = recruiting
    ? { label: "모집 중", tone: "accent" as const }
    : topic.effectiveStatus === "PENDING_APPROVAL" ? { label: "승인 대기", tone: "warning" as const }
      : topic.effectiveStatus === "REJECTED" ? { label: "반려됨", tone: "danger" as const }
        : { label: teamStatusPresentation[topic.effectiveStatus].label, tone: topic.effectiveStatus === "IN_PROGRESS" ? "accent" as const : "plain" as const };
  // 머리 한 줄. 모집 중이면 남은 자리와 마감, 투표 중이면 투표 마감. 수행 기간은 숫자 판에 있어 되풀이하지 않는다.
  const finding = recruiting && topic.programRecruitmentEndsAt
    ? (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Pill tone="accent">{`남은 자리 ${topic.capacity - topic.memberCount}명`}</Pill>
        <Pill tone="plain">{`${monthDay.format(topic.programRecruitmentEndsAt)} 마감`}</Pill>
      </span>
    )
    : topic.programVotingStartsAt && topic.programVotingEndsAt && topic.programVotingStartsAt <= now && now < topic.programVotingEndsAt
      ? <Pill tone="accent">{`투표 ${monthDay.format(topic.programVotingEndsAt)}까지`}</Pill>
      : undefined;
  const executionDaysLeft = daysUntil(topic.programExecutionEndsAt, now);
  const people: Array<[string, string[]]> = topic.studentProjectCreationEnabled && !topic.studentProjectInstantPublish
    ? [["팀장", teamLeader ? [teamLeader.name] : []], ["팀원", teamMembers.map(({ name }) => name)]]
    : [["등록자", [topic.authorName]], ...(topic.teamMembers?.length ? [["팀원", topic.teamMembers.map(({ name }) => name)] as [string, string[]]] : [])];
  if (topic.professorName) people.push([topic.studentProjectInstantPublish ? "담당자" : "지도교수", [topic.professorName]]);
  const hasApplicationAction = Boolean(topic.ownApplicationStatus || (canApply && recruiting));

  return <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={`/topics/${topic.id}`} crumbs={[{ label: topic.programName, href: `/topics?programId=${encodeURIComponent(topic.programId)}` }, { label: topic.title }]} panel={<ProgramSidebar selectedItemLinkable items={sidebarItems} selectedId={topic.programId} selectedName={topic.programName} title={actor.role === "ADMIN" ? "프로그램 관리" : "프로그램"} showSettings={actor.role === "ADMIN"} categoryOrder={categoryOrder} />}>
    <ExplorerLayout>
      <ProjectDetailShell
        header={(
          <ObjectHeader
            id="project-title"
            media={editing && editContext
              ? <WithBadge pencil={<ThumbnailEdit context={editContext} />}><Thumb src={topic.thumbnailPath} fallback={<ProgramIcon icon={topic.programIcon} />} className="h-[3.875rem] w-[3.125rem]" /></WithBadge>
              : <Thumb src={topic.thumbnailPath} fallback={<ProgramIcon icon={topic.programIcon} />} className="h-[3.875rem] w-[3.125rem]" />}
            title={<UiText>{topic.title}</UiText>}
            titleAside={<Pill tone={status.tone}>{status.label}</Pill>}
            meta={<><UiText>{topic.programName}</UiText>{topic.divisionName ? <>, <UiText>{topic.divisionName}</UiText></> : null}{topic.teamName ? <>, <UiText>{`${topic.teamName} 팀`}</UiText></> : null}</>}
            finding={finding}
            actions={(
              <>
                {topic.serviceUrl
                  ? editing && editContext
                    ? <WithBadge pencil={<ServiceLinkEdit context={editContext} />}><ServiceLinkButton url={topic.serviceUrl} primary={!hasApplicationAction} /></WithBadge>
                    : <ServiceLinkButton url={topic.serviceUrl} primary={!hasApplicationAction} />
                  : editing && editContext ? <ServiceLinkEdit context={editContext} /> : null}
                {actor.role === "ADMIN" && editSwitch ? editSwitch : null}
                {workspaceLink}
                {judging ? <Link href={`/advisor/${topic.id}`} className="button-secondary button-compact"><UiText>{"채점하기"}</UiText></Link> : null}
                {repository
                  ? editing && editContext?.githubArtifactId
                    ? <WithBadge pencil={<GithubEdit context={editContext} />}><ProjectRepositoryCallout repository={repository} primary={!hasApplicationAction && !topic.serviceUrl} /></WithBadge>
                    : <ProjectRepositoryCallout repository={repository} primary={!hasApplicationAction && !topic.serviceUrl} />
                  : editing && editContext ? <GithubEdit context={editContext} /> : null}
                {joinGuide}
                {hasApplicationAction ? <div className="min-w-32">{applicationAction}</div> : null}
              </>
            )}
          />
        )}
        kpis={(
          <KpiStrip items={[
            { label: "팀원", value: topic.memberCount, unit: "명", note: <UiText>{`정원 ${topic.capacity}명`}</UiText> },
            { label: "결과물", value: topic.artifacts.length, unit: "개" },
            { label: "수행 종료까지", value: Math.max(0, executionDaysLeft), unit: "일", note: <UiDate value={topic.programExecutionEndsAt} /> },
          ]} />
        )}
        side={(
          <>
            {canVoteHere ? (
              <section aria-labelledby="project-vote-title" className={`${cardClass} pb-4`}>
                <CardHead id="project-vote-title" title={<UiText>{"투표"}</UiText>} />
                <div className="px-5"><ArchivedProjectVoteAction ballot={ballot ?? undefined} topicId={topic.id} /></div>
              </section>
            ) : null}
            <section aria-labelledby="project-people-title" className={cardClass}>
              <CardHead id="project-people-title" title={<UiText>{"팀"}</UiText>} count={<UiText>{`${topic.memberCount}명`}</UiText>} />
              <dl className="px-5 pb-3 text-[0.8125rem]">
                {people.map(([label, names]) => (
                  <div key={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 py-2 [&+div]:border-t [&+div]:border-[var(--line)]">
                    <dt className="text-[var(--muted)]"><UiText>{label}</UiText></dt>
                    <dd className="min-w-0 text-[var(--ink)]">{names.length ? names.join(", ") : <span className="text-[var(--muted)]">-</span>}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <ProgramScheduleCard now={now} program={{
              name: topic.programName,
              category: topic.programCategory,
              recruitmentStartsAt: topic.programRecruitmentStartsAt,
              recruitmentEndsAt: topic.programRecruitmentEndsAt,
              executionStartsAt: topic.programExecutionStartsAt,
              executionEndsAt: topic.programExecutionEndsAt,
              votingPolicy: topic.programVotingStartsAt && topic.programVotingEndsAt ? { startsAt: topic.programVotingStartsAt, endsAt: topic.programVotingEndsAt } : null,
            }} />
          </>
        )}
      >
        <section aria-labelledby="topic-description" className={`${cardClass} pb-5`}>
          <CardHead id="topic-description" title={<UiText>{"프로젝트 소개"}</UiText>} action={editing && editContext ? <MediaEdit context={editContext} /> : undefined} />
          {media.length ? <div className="px-5 pb-4"><ProjectMediaCarousel items={media} /></div> : editing && editContext ? <div className="px-5 pb-4"><EmptySlot><UiText>{"사진·영상"}</UiText></EmptySlot></div> : null}
          {editing && editContext ? (
            <div className="flex items-start gap-2 px-5">
              <div className="min-w-0 flex-1">
                {(topic.showcaseIntro ?? topic.description)?.trim()
                  ? <LocalizedMarkdown text={topic.showcaseIntro ?? topic.description} allowHtml className="max-w-3xl space-y-3 text-[0.9375rem] leading-7 text-[var(--ink)]" />
                  : <EmptySlot><UiText>{"소개 글"}</UiText></EmptySlot>}
              </div>
              <IntroEdit context={editContext} />
            </div>
          ) : <LocalizedMarkdown text={topic.showcaseIntro ?? topic.description} allowHtml className="max-w-3xl space-y-3 px-5 text-[0.9375rem] leading-7 text-[var(--ink)]" />}
        </section>
        <ProjectArtifactSection
          artifacts={topic.artifacts}
          sourceUrl={topic.sourceUrl}
          embeddedIds={embeddedIds}
          galleryIds={galleryIds}
          repositoryShownAbove={Boolean(repository)}
          renderRowAction={editing && editContext ? (artifactId) => artifactRowAction(editContext, artifactId) : undefined}
          footer={editing && editContext ? <ArtifactAddEdit context={editContext} /> : undefined}
        />
        {recruiting ? (
          <section aria-labelledby="topic-requirements" className={cardClass}>
            <CardHead id="topic-requirements" title={<UiText>{"지원 조건"}</UiText>} />
            <dl className="px-5 pb-3">
              {[["필수 기술", topic.requiredSkills.join(", ") || "별도 조건 없음"], ["우대 기술", topic.preferredSkills.join(", ") || "별도 조건 없음"], ["예상 역할", topic.roleExpectations], ["활동 조건", topic.availabilityRequirement]].map(([label, value]) => (
                <div key={label} className="grid gap-1 py-2.5 text-sm [&+div]:border-t [&+div]:border-[var(--line)] sm:grid-cols-[7rem_minmax(0,1fr)]">
                  <dt className="text-[var(--muted)]"><UiText>{label}</UiText></dt>
                  <dd className="leading-6 text-[var(--ink)]"><UiText>{value}</UiText></dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </ProjectDetailShell>
    </ExplorerLayout>
  </AppShell>;
}
