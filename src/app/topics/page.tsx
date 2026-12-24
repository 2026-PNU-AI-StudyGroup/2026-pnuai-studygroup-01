import { loadApplicationCardState } from "@/modules/program-application/infrastructure/prisma-application-entries";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ActiveProjectsView } from "@/app/topics/_components/active-projects-view";
import { AdminProjectOperationsSummary } from "@/app/topics/_components/admin-project-operations-summary";
import { PastProjectsView } from "@/app/topics/_components/past-projects-view";
import { ProjectExplorerView } from "@/app/topics/_components/project-explorer-view";
import { ProgramAnnouncementRail } from "@/app/topics/_components/program-announcement-rail";
import { ProgramApprovalLink } from "@/app/topics/_components/program-approval-link";
import { ProgramApplicationCard } from "@/app/topics/_components/program-application-card";
import { isApplicationFormOpen } from "@/modules/program-application/domain/application-form";
import { hasQuestions } from "@/modules/program-application/domain/application-definition";
import { findOwnApplication } from "@/modules/program-application/infrastructure/prisma-program-applications";
import { ProjectSearchForm } from "@/app/topics/_components/project-search-form";
import { ProgramSidebar } from "@/app/topics/_components/program-sidebar";
import { ProjectRegistrationModal } from "@/app/topics/_components/project-registration-modal";
import { StudentProjectRegistrationLink } from "@/app/topics/_components/student-project-registration-link";
import { isTopicRecruiting } from "@/app/topics/_components/project-application-action";
import { programFinding } from "@/app/topics/_lib/program-finding";
import { topicsHref, type ProjectView } from "@/app/topics/_lib/topics-query";
import { buildAdminProgramSidebarItems, buildProgramSidebarItems } from "@/app/topics/_lib/program-sidebar-items";
import { orderedProgramSidebarIds } from "@/modules/project-program/ui/program-sidebar-items";
import { Pill } from "@/modules/project-program/ui/work-screen";
import { keepInvitedProgramsForAdvisor } from "@/app/topics/_lib/advisor-invited-programs";
import { listInvitedProgramIds } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";
import { findAdvisorProgramBanner } from "@/modules/advisor/infrastructure/prisma-advisor-workspace-banner-query";
import { AdvisorProgramBannerView } from "@/modules/advisor/ui/advisor-program-banner";
import { isProgramVotingOpen } from "@/modules/project-program/domain/project-program-policy";
import { resolveProgramSelection } from "@/app/topics/_lib/resolve-program-selection";
import {
  AnnouncementService,
  canWriteAnnouncementTarget,
} from "@/modules/announcement/application/manage-announcements";
import { canCreateAnnouncement } from "@/modules/announcement/domain/announcement-policy";
import { resolveAnnouncementAudience } from "@/modules/announcement/infrastructure/announcement-audience";
import { PrismaAnnouncementRepository } from "@/modules/announcement/infrastructure/prisma-announcement-repository";
import { announcementDeleteControls } from "@/app/_components/announcement-delete-controls";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ProjectProgramService } from "@/modules/project-program/application/manage-project-programs";
import { PrismaProjectProgramRepository } from "@/modules/project-program/infrastructure/prisma-project-program-repository";
import { listProgramCategoryOrder } from "@/modules/project-program/infrastructure/prisma-program-category-order-repository";
import { parseProgramManagementTab, programCreateHref, programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { PrismaStudentTeamRecruitmentQueryRepository } from "@/modules/student-team/infrastructure/prisma-student-team-recruitment-query-repository";
import { ListPublishedTopicsService } from "@/modules/topic/application/list-published-topics";
import { ListAdminTopicPreviewService } from "@/modules/topic/application/list-admin-topic-preview";
import { PrismaTopicQueryRepository } from "@/modules/topic/infrastructure/prisma-topic-query-repository";
import { TopicApprovalService } from "@/modules/topic-approval/application/manage-topic-approvals";
import { PrismaTopicApprovalRepository } from "@/modules/topic-approval/infrastructure/prisma-topic-approval-repository";
import { ARCHIVE_LIST_PAGE_SIZE, ListArchivedProjectsService } from "@/modules/team/application/archive-projects";
import { ListAdminProjectCardDataService } from "@/modules/team/application/list-admin-project-card-data";
import {
  ListAdminProgramProjectOperationsService,
  parseAdminProjectOperationFilters,
} from "@/modules/team/application/list-admin-program-project-operations";
import { PrismaAdminProjectCardDataReader } from "@/modules/team/infrastructure/prisma-admin-project-card-data-reader";
import { PrismaAdminProgramProjectOperationsReader } from "@/modules/team/infrastructure/prisma-admin-program-project-operations-reader";
import { PrismaTeamArchiveQueryRepository } from "@/modules/team/infrastructure/prisma-team-archive-query-repository";
import { ProjectVotingService } from "@/modules/project-voting/application/manage-project-voting";
import { PrismaProjectVotingRepository } from "@/modules/project-voting/infrastructure/prisma-project-voting-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { AppShell } from "@/app/_components/app-shell";
import { firstSearchParam, type SearchParamValue } from "@/shared/ui/search-param";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";
import { EmptyState } from "@/shared/ui/page-primitives";
import { DocumentIcon, SettingsIcon } from "@/shared/ui/workspace-icons";
import { UiText } from "@/modules/translation/ui/i18n-provider";

// 관리자 메뉴 이름이 "프로젝트 현황"이라 탭 제목도 같은 이름을 쓴다.
export async function generateMetadata(): Promise<Metadata> {
  const actor = await getCurrentActor();
  return getLocalizedMetadata(actor?.role === "ADMIN" ? "프로젝트 현황" : "프로젝트 찾기");
}

type TopicsSearchParams = {
  view?: SearchParamValue;
  programId?: SearchParamValue;
  page?: SearchParamValue;
  q?: SearchParamValue;
  divisionId?: SearchParamValue;
  modal?: SearchParamValue;
  mode?: SearchParamValue;
  tab?: SearchParamValue;
  teamStatus?: SearchParamValue;
  reportStatus?: SearchParamValue;
  operation?: SearchParamValue;
};

function ProgramManageLink({ programId, programName }: {
  programId: string;
  programName: string;
}) {
  return (
    <Link
      href={programManagementHref(programId)}
      aria-label={`${programName} 관리`}
      className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] focus-visible:bg-[var(--surface-subtle)] focus-visible:text-[var(--ink)]"
    >
      <SettingsIcon className="size-4" />
    </Link>
  );
}

function ProgramAdminTitleActions({ programId, programName, pendingApprovalCount }: {
  programId: string;
  programName: string;
  pendingApprovalCount: number;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <ProgramManageLink programId={programId} programName={programName} />
      {pendingApprovalCount > 0 ? <ProgramApprovalLink programId={programId} count={pendingApprovalCount} /> : null}
    </div>
  );
}

/** 관리자 머리 오른쪽. 팀 x 보고서 현황표로 간다. */
function ReportStatusLink({ programId }: { programId: string }) {
  return (
    <Link href={programManagementHref(programId, "reports")} className="button-secondary button-compact gap-1.5">
      <DocumentIcon className="size-4 shrink-0" /><UiText>{"보고서 현황"}</UiText>
    </Link>
  );
}

/** 머리의 한 줄. 손봐야 할 일은 굵게, 지금 걸린 기간은 그 뒤에. */
function FindingText({ finding }: { finding: { alert?: string; phase?: string[] } }) {
  if (!finding.alert && !finding.phase) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {finding.alert ? <b className="font-semibold"><UiText>{finding.alert}</UiText></b> : null}
      {finding.phase?.map((chip) => <Pill key={chip} tone="plain">{chip}</Pill>)}
    </span>
  );
}

export default async function TopicsPage({ searchParams }: { searchParams: Promise<TopicsSearchParams> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");

  const params = await searchParams;
  if (actor.role === "STUDENT" && firstSearchParam(params.modal) === "project-proposal") {
    const canonicalParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      const item = firstSearchParam(value);
      if (item) canonicalParams.set(key, key === "modal" ? "project-registration" : item);
    }
    redirect(`/topics?${canonicalParams.toString()}`);
  }
  const view: ProjectView = firstSearchParam(params.view) === "past" ? "past" : "active";
  const requestedMode = firstSearchParam(params.mode);
  const now = new Date();
  // 대분류를 세우는 차례는 운영자가 정한다. 사이드바와 기본 선택이 같은 값을 봐야 한다.
  const categoryOrder = await listProgramCategoryOrder(prisma);
  const requestedPage = Number(firstSearchParam(params.page) ?? "1");
  const query = firstSearchParam(params.q)?.trim().slice(0, 100) ?? "";
  const requestedTeamStatus = firstSearchParam(params.teamStatus);
  const legacyOperation = firstSearchParam(params.operation);
  const operationFilters = actor.role === "ADMIN"
    ? parseAdminProjectOperationFilters({
      teamStatus: requestedTeamStatus,
      reportStatus: firstSearchParam(params.reportStatus),
      operation: legacyOperation,
    })
    : undefined;
  const registrationRequested = actor.role === "STUDENT" && firstSearchParam(params.modal) === "project-registration";
  const topicAudience = actor.role === "ADMIN" ? "ADMIN" : actor.role === "PROFESSOR" ? "FACULTY" : "STUDENT";
  const topicRepository = new PrismaTopicQueryRepository(prisma, topicAudience);
  const topicService = new ListPublishedTopicsService(topicRepository);
  const programRepository = new PrismaProjectProgramRepository(prisma);
  const programService = new ProjectProgramService(programRepository);
  const approvalService = new TopicApprovalService(new PrismaTopicApprovalRepository(prisma), programRepository);
  const archiveAudience = actor.role === "ADMIN" ? "ADMIN" : actor.role === "PROFESSOR" ? "FACULTY" : "STUDENT";
  const archiveService = new ListArchivedProjectsService(new PrismaTeamArchiveQueryRepository(prisma, archiveAudience));
  const votingService = new ProjectVotingService(new PrismaProjectVotingRepository(prisma));
  const loadVotingResults = async (programId?: string) => {
    if (!programId) return null;
    if (actor.role === "ADMIN") {
      const results = await votingService.getResults(actor, programId);
      return results ? { mode: "ADMIN" as const, results } : null;
    }
    const results = await votingService.getPublicResults(actor, programId);
    return results ? { mode: "PUBLIC" as const, results } : null;
  };
  const adminProjectCardDataService = new ListAdminProjectCardDataService(
    new PrismaAdminProjectCardDataReader(prisma),
  );
  const adminProgramProjectOperationsService = new ListAdminProgramProjectOperationsService(
    new PrismaAdminProgramProjectOperationsReader(prisma),
    () => now,
  );
  const announcementService = new AnnouncementService(new PrismaAnnouncementRepository(prisma));
  const announcementAudiencePromise = resolveAnnouncementAudience(actor);
  const listProgramAnnouncements = async (programId: string | undefined) => {
    if (!programId) return [];
    return announcementService.listForProgram(await announcementAudiencePromise, programId);
  };
  const programAnnouncementCreateHref = async (programId: string | undefined) => {
    if (!programId || !canCreateAnnouncement(actor.role)) return undefined;
    const audience = await announcementAudiencePromise;
    if (!canWriteAnnouncementTarget(actor, audience, { teamId: null, programId })) return undefined;
    // 공지 작성은 한 화면(공지 작성)에서 한다. 이 프로그램을 대상으로 골라 둔 채 연다.
    return `/announcements/new?target=${encodeURIComponent(`program:${programId}`)}`;
  };
  let content: ReactNode;
  let panel: ReactNode;

  const [adminPrograms, adminPendingApprovalCounts] = actor.role === "ADMIN"
    ? await Promise.all([
        programService.listAll(actor),
        approvalService.listAdminPendingCountsByProgram(actor),
      ])
    : [undefined, []];
  const pendingApprovalCounts = new Map(adminPendingApprovalCounts.map(({ programId, count }) => [programId, count]));
  // 자문위원은 불려 온 프로그램만 본다. 프로그램 목록을 여기서 한 번 좁혀 두면 사이드바·기본
  // 선택·주제 목록이 전부 같은 범위를 보게 된다.
  const invitedProgramIds = new Set(
    actor.role === "ADVISOR" ? await listInvitedProgramIds(prisma, actor.id) : [],
  );
  const forAdvisor = <T extends { id: string }>(programs: T[]) =>
    keepInvitedProgramsForAdvisor(programs, actor.role, invitedProgramIds);
  const advisorBanner = async (programId: string | undefined) => {
    if (actor.role !== "ADVISOR" || !programId) return undefined;
    const banner = await findAdvisorProgramBanner(prisma, { userId: actor.id, programId }, now);
    return banner ? <AdvisorProgramBannerView banner={banner} now={now} /> : undefined;
  };
  // 학생에게만 참가 신청서 칸을 보인다. 받기가 꺼졌어도 이미 낸 것은 보인다.
  const applicationBanner = async (programId: string | undefined) => {
    if (actor.role !== "STUDENT" || !programId) return undefined;
    const [program, own, card] = await Promise.all([
      prisma.projectProgram.findUnique({ where: { id: programId }, select: { applicationFormEnabled: true, applicationFormEndsAt: true, applicationFields: true } }),
      findOwnApplication(prisma, programId, actor.id),
      loadApplicationCardState(prisma, actor.id, programId),
    ]);
    // 질문이 없는 신청서(화면 입력 전에 켜 둔 프로그램)는 받는 중이 아니다. 낸 것도 없으면 칸을 숨긴다.
    const ready = Boolean(program?.applicationFormEnabled) && hasQuestions(program?.applicationFields);
    if (!program || (!ready && !own && !card.status && !card.invited)) return undefined;
    return <ProgramApplicationCard
      programId={programId}
      open={ready && isApplicationFormOpen(program, now)}
      endsAt={program.applicationFormEndsAt}
      status={card.status}
      waiting={card.waiting}
      invited={card.invited}
      oldFile={own ? { submittedAt: own.submittedAt, fileId: own.file.id, originalName: own.file.originalName } : null}
    />;
  };
  // 초대가 하나도 없으면 프로그램을 고르지 못해 필터가 풀린 목록(=전체 프로젝트)이 나간다.
  // 여기서 끊어 회수된 위원이 남의 프로그램을 훑지 못하게 한다.
  if (actor.role === "ADVISOR" && invitedProgramIds.size === 0) {
    return (
      <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/topics">
        <main className="content-shell">
          <EmptyState
            title="심사할 프로그램이 없습니다"
            description="초대 담당자에게 문의해 주세요."
          />
        </main>
      </AppShell>
    );
  }

  if (actor.role === "ADMIN" && requestedMode === "create") {
    redirect(programCreateHref());
  }
  if (actor.role === "ADMIN" && requestedMode === "manage") {
    const requestedProgramId = firstSearchParam(params.programId)?.trim().slice(0, 200) || undefined;
    const defaultProgram = adminPrograms?.find(({ endsAt }) => endsAt > now) ?? adminPrograms?.[0];
    const programId = adminPrograms?.some(({ id }) => id === requestedProgramId) ? requestedProgramId : defaultProgram?.id;
    if (firstSearchParam(params.tab) === "overview") {
      redirect(programId ? topicsHref({ programId }) : "/topics");
    }
    redirect(programId
      ? programManagementHref(programId, parseProgramManagementTab(firstSearchParam(params.tab)))
      : programCreateHref());
  }

  if (view === "past") {
    const requestedArchiveProgramId = firstSearchParam(params.programId)?.trim().slice(0, 200) || undefined;
    const requestedDivisionId = firstSearchParam(params.divisionId)?.trim().slice(0, 200) || undefined;
    const [initialArchive, sidebarProgramsRaw] = await Promise.all([
      archiveService.execute(requestedPage, ARCHIVE_LIST_PAGE_SIZE, { query, programId: requestedArchiveProgramId }),
      actor.role === "ADMIN" ? Promise.resolve([]) : programService.listSidebarVisible(now),
    ]);
    initialArchive.programs = forAdvisor(initialArchive.programs);
    const sidebarPrograms = forAdvisor(sidebarProgramsRaw);
    // 종료된 프로그램은 사이드바(공개 프로그램)엔 있지만 아카이브 목록(닫힌 팀 보유 프로그램)엔
    // 없을 수 있다. 선택 후보를 둘의 합집합으로 넓혀야 클릭 시 다른 프로그램으로 튕기지 않는다.
    const adminClosedPrograms = adminPrograms?.filter((program) => program.endsAt <= now) ?? [];
    const programId = resolveProgramSelection(requestedArchiveProgramId, actor.role === "ADMIN" ? adminClosedPrograms : [...initialArchive.programs, ...sidebarPrograms]);
    if (programId && programId !== requestedArchiveProgramId) {
      redirect(topicsHref({ view: "past", programId, q: query, page: requestedPage }));
    }
    const selectedProgram = adminPrograms?.find((program) => program.id === programId)
      ?? initialArchive.programs.find((program) => program.id === programId)
      ?? sidebarPrograms.find((program) => program.id === programId);
    const divisionId = selectedProgram?.divisions?.some((division) => division.id === requestedDivisionId)
      ? requestedDivisionId
      : undefined;
    if (requestedDivisionId && divisionId !== requestedDivisionId) {
      redirect(topicsHref({ view: "past", programId, q: query, page: requestedPage }));
    }
    const archive = divisionId
      ? await archiveService.execute(requestedPage, ARCHIVE_LIST_PAGE_SIZE, { query, programId, divisionId })
      : initialArchive;
    const closeAnnouncementHref = topicsHref({ view: "past", programId, divisionId, q: query, page: requestedPage });
    const [ballot, votingResults, programAnnouncements, announcementCreateHref] = await Promise.all([
      programId ? votingService.getBallot(actor, programId) : Promise.resolve(undefined),
      loadVotingResults(programId),
      listProgramAnnouncements(programId),
      programAnnouncementCreateHref(programId),
    ]);
    const adminProjectData = actor.role === "ADMIN"
      ? await adminProjectCardDataService.execute(actor, archive.projects.map(({ topicId }) => topicId))
      : undefined;
    const sidebarItems = actor.role === "ADMIN"
      ? buildAdminProgramSidebarItems(adminPrograms ?? [], now, pendingApprovalCounts)
      : buildProgramSidebarItems(sidebarPrograms, initialArchive.programs, "past", { query }, now);
    const manageAction = actor.role === "ADMIN" && programId && selectedProgram
      ? <ProgramAdminTitleActions programId={programId} programName={selectedProgram.name} pendingApprovalCount={pendingApprovalCounts.get(programId) ?? 0} />
      : undefined;
    panel = <ProgramSidebar items={sidebarItems} selectedId={programId} title={actor.role === "ADMIN" ? "프로그램 관리" : "프로그램"} showSettings={actor.role === "ADMIN"} categoryOrder={categoryOrder} />;
    content = (
      <ExplorerLayout>
        <ProjectExplorerView
          view="past"
          program={selectedProgram}
          titleAction={manageAction}
          actions={actor.role === "ADMIN" && programId ? <ReportStatusLink programId={programId} /> : undefined}
          finding={selectedProgram ? <FindingText finding={programFinding({ now, program: selectedProgram })} /> : undefined}
          now={now}
          banner={await advisorBanner(programId)}
          announcementRail={(
            <ProgramAnnouncementRail
              announcements={programAnnouncements}
              createHref={announcementCreateHref}
              manageableAnnouncementIds={programAnnouncements.filter((announcement) => announcementService.canManage(actor, announcement)).map((announcement) => announcement.id)}
              deleteControls={announcementDeleteControls(programAnnouncements.filter((announcement) => announcementService.canManage(actor, announcement)).map((announcement) => announcement.id))}
              returnHref={closeAnnouncementHref}
            />
          )}
        >
          <PastProjectsView {...archive} query={query} programId={programId} divisionId={divisionId} divisions={selectedProgram?.divisions ?? []} ballot={ballot ?? undefined} votingResults={votingResults ?? undefined} adminProjectData={adminProjectData} search={<ProjectSearchForm view="past" programId={programId} query={query} divisionId={divisionId} />} />
        </ProjectExplorerView>
      </ExplorerLayout>
    );
  } else {
    const [programsRaw, sidebarProgramsRaw] = await Promise.all([
      actor.role === "ADMIN" ? Promise.resolve(adminPrograms ?? []) : programService.listPublic(),
      actor.role === "ADMIN" ? Promise.resolve([]) : programService.listSidebarVisible(now),
    ]);
    const programs = actor.role === "ADMIN"
      ? (adminPrograms ?? []).filter((program) => program.endsAt > now)
      : forAdvisor(programsRaw);
    const sidebarPrograms = forAdvisor(sidebarProgramsRaw);
    const requestedProgramId = firstSearchParam(params.programId)?.trim().slice(0, 200) || undefined;
    // 프로그램을 고르지 않고 들어오면 사이드바 맨 위 프로그램을 연다. 운영자가 정한 대분류
    // 차례가 곧 처음 화면이다. 예전에는 진행 중인 것만 골라, 맨 위 대분류가 모두 끝났으면
    // 아래쪽 대분류의 프로그램이 열려 차례를 정한 보람이 없었다. 맨 위가 끝난 프로그램이면
    // 지난 프로젝트 화면으로 연다.
    if (!requestedProgramId || !programs.some(({ id }) => id === requestedProgramId)) {
      const items = actor.role === "ADMIN"
        ? buildAdminProgramSidebarItems(adminPrograms ?? [], now, pendingApprovalCounts)
        : buildProgramSidebarItems(sidebarPrograms, forAdvisor(await archiveService.listPrograms()), "active", { query }, now);
      const topId = orderedProgramSidebarIds(items, categoryOrder)[0];
      const top = items.find(({ id }) => id === topId);
      if (top) redirect(top.status === "past" ? topicsHref({ view: "past", programId: top.id, q: query }) : topicsHref({ programId: top.id, q: query }));
    }
    const programId = resolveProgramSelection(requestedProgramId, programs);
    const requestedDivisionId = firstSearchParam(params.divisionId)?.trim().slice(0, 200) || undefined;
    if (programId && programId !== requestedProgramId) {
      redirect(topicsHref({ programId, q: query, teamStatus: operationFilters?.team, reportStatus: operationFilters?.report, page: requestedPage }));
    }
    const selectedProgram = programs.find((program) => program.id === programId);
    // 투표 기간에는 사람마다 다른 순서로 보여 상단 노출 이득을 흩는다.
    // 같은 사람에게는 같은 순서라 스크롤과 페이지 넘김이 어긋나지 않는다.
    const showcaseShuffleSeed = programId && isProgramVotingOpen(selectedProgram?.votingPolicy ?? null, now)
      ? `${programId}:${actor.id}`
      : undefined;
    const divisionId = selectedProgram?.divisions?.some((division) => division.id === requestedDivisionId)
      ? requestedDivisionId
      : requestedDivisionId === "UNASSIGNED" && programId ? "UNASSIGNED" : undefined;
    if (requestedDivisionId && divisionId !== requestedDivisionId) redirect(topicsHref({ programId, q: query, teamStatus: operationFilters?.team, reportStatus: operationFilters?.report, page: requestedPage }));
    const projectFilters = {
      team: selectedProgram?.studentProjectCreationEnabled ? "all" as const : operationFilters?.team ?? "all",
      report: operationFilters?.report ?? "all",
    };
    const hasTeamFilterToNormalize = requestedTeamStatus !== undefined
      || legacyOperation === "operating"
      || legacyOperation === "unassigned";
    if (selectedProgram?.studentProjectCreationEnabled && hasTeamFilterToNormalize) {
      redirect(topicsHref({ programId, divisionId, q: query, reportStatus: projectFilters.report, page: requestedPage }));
    }
    const closeRegistrationHref = topicsHref({ programId, divisionId, q: query, teamStatus: projectFilters.team, reportStatus: projectFilters.report, page: requestedPage });
    const operations = actor.role === "ADMIN" && programId
      ? await adminProgramProjectOperationsService.execute(actor, programId, projectFilters, divisionId)
      : undefined;
    const [topics, archivedProgramsRaw, leaderTeams, ballot, votingResults, programAnnouncements, announcementCreateHref, registrationPrograms, registrationProfessors] = await Promise.all([
      actor.role === "ADMIN"
        ? new ListAdminTopicPreviewService(topicRepository).execute(actor, { programId, divisionId, query, page: requestedPage, now, topicIds: operations?.matchingTopicIds })
        : topicService.execute({ viewerId: actor.role === "STUDENT" ? actor.id : undefined, programId, divisionId, query, page: requestedPage, now, shuffleSeed: showcaseShuffleSeed }),
      archiveService.listPrograms(),
      actor.role === "STUDENT"
        ? new PrismaStudentTeamRecruitmentQueryRepository(prisma).listLeaderTeams(actor.id)
        : Promise.resolve([]),
      programId ? votingService.getBallot(actor, programId) : Promise.resolve(undefined),
      loadVotingResults(programId),
      listProgramAnnouncements(programId),
      programAnnouncementCreateHref(programId),
      registrationRequested ? programService.listStudentCreatableOpen() : Promise.resolve([]),
      registrationRequested
        ? approvalService.listProfessors()
        : Promise.resolve([]),
    ]);
    const adminProjectData = actor.role === "ADMIN"
      ? await adminProjectCardDataService.execute(actor, topics.items.map(({ id }) => id))
      : undefined;
    const hasUnassigned = programId && selectedProgram?.divisions?.length
      ? Boolean(await prisma.topic.findFirst({ where: { programId, divisionId: null, status: "ACTIVE" }, select: { id: true } }))
      : false;
    if (registrationRequested && registrationPrograms.length && !registrationPrograms.some(({ id }) => id === programId)) {
      const registrationProgramHref = topicsHref({ programId: registrationPrograms[0].id, q: query });
      redirect(`${registrationProgramHref}${registrationProgramHref.includes("?") ? "&" : "?"}modal=project-registration`);
    }
    if (divisionId === "UNASSIGNED" && !hasUnassigned) {
      redirect(topicsHref({ programId, q: query, teamStatus: projectFilters.team, reportStatus: projectFilters.report, page: requestedPage }));
    }
    const archivedPrograms = forAdvisor(archivedProgramsRaw);
    const sidebarItems = actor.role === "ADMIN"
      ? buildAdminProgramSidebarItems(adminPrograms ?? [], now, pendingApprovalCounts)
      : buildProgramSidebarItems(sidebarPrograms, archivedPrograms, "active", { query }, now);
    const openRegistrationHref = `${closeRegistrationHref}${closeRegistrationHref.includes("?") ? "&" : "?"}modal=project-registration`;
    const manageAction = actor.role === "ADMIN" && programId && selectedProgram
      ? <ProgramAdminTitleActions programId={programId} programName={selectedProgram.name} pendingApprovalCount={pendingApprovalCounts.get(programId) ?? 0} />
      : undefined;
    panel = <ProgramSidebar items={sidebarItems} selectedId={programId} title={actor.role === "ADMIN" ? "프로그램 관리" : "프로그램"} showSettings={actor.role === "ADMIN"} categoryOrder={categoryOrder} />;
    const finding = selectedProgram ? programFinding({
      now,
      program: selectedProgram,
      operations: operations ? { ...operations.summary, showTeam: !selectedProgram.studentProjectCreationEnabled } : undefined,
      pendingApprovals: programId ? pendingApprovalCounts.get(programId) ?? 0 : 0,
      recruitingCount: actor.role === "STUDENT" ? topics.items.filter((topic) => isTopicRecruiting(topic, now)).length : undefined,
    }) : undefined;
    content = (
      <ExplorerLayout>
        <ProjectExplorerView
          view="active"
          program={selectedProgram}
          titleAction={manageAction}
          actions={actor.role === "ADMIN" && programId
            ? <ReportStatusLink programId={programId} />
            : <StudentProjectRegistrationLink role={actor.role} program={selectedProgram} now={now} href={openRegistrationHref} />}
          finding={finding ? <FindingText finding={finding} /> : undefined}
          now={now}
          banner={await advisorBanner(programId)}
          privatePreview={actor.role === "ADMIN" && selectedProgram?.isPublic === false}
          summary={actor.role === "ADMIN" && programId && operations ? (
            <AdminProjectOperationsSummary
              programId={programId}
              operations={operations}
              selectedTeamFilter={projectFilters.team}
              selectedReportFilter={projectFilters.report}
              showTeamFilter={!selectedProgram?.studentProjectCreationEnabled}
              divisionId={divisionId}
              query={query}
            />
          ) : await applicationBanner(programId)}
          announcementRail={(
            <ProgramAnnouncementRail
              announcements={programAnnouncements}
              createHref={announcementCreateHref}
              manageableAnnouncementIds={programAnnouncements.filter((announcement) => announcementService.canManage(actor, announcement)).map((announcement) => announcement.id)}
              deleteControls={announcementDeleteControls(programAnnouncements.filter((announcement) => announcementService.canManage(actor, announcement)).map((announcement) => announcement.id))}
              returnHref={closeRegistrationHref}
            />
          )}
          overlays={(
            <>
              {registrationRequested && registrationPrograms.length ? (
                <ProjectRegistrationModal
                  programs={registrationPrograms.filter(({ id }) => id === programId)}
                  defaultProgramId={programId}
                  professors={registrationProfessors}
                  studentTeams={leaderTeams}
                  closeHref={closeRegistrationHref}
                />
              ) : null}
            </>
          )}
        >
          <ActiveProjectsView programId={programId} topics={topics} canApply={actor.role === "STUDENT" && !selectedProgram?.studentProjectCreationEnabled} leaderTeams={leaderTeams} query={query} divisionId={divisionId} divisions={selectedProgram?.divisions ?? []} hasUnassigned={hasUnassigned} now={now} ballot={ballot ?? undefined} votingResults={votingResults ?? undefined} adminProjectData={adminProjectData} teamStatus={projectFilters.team} reportStatus={projectFilters.report} search={<ProjectSearchForm view="active" programId={programId} query={query} divisionId={divisionId} teamStatus={projectFilters.team} reportStatus={projectFilters.report} />} />
        </ProjectExplorerView>
      </ExplorerLayout>
    );
  }

  return <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/topics" panel={panel}>{content}</AppShell>;
}
