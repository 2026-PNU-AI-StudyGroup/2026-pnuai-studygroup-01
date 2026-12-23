import { redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { ProgramSidebar } from "@/app/topics/_components/program-sidebar";
import { buildAdminProgramSidebarItems } from "@/app/topics/_lib/program-sidebar-items";
import { orderedProgramSidebarIds } from "@/modules/project-program/ui/program-sidebar-items";
import {
  ProgramCreateWorkspace,
  ProgramManagementWorkspace,
} from "@/app/topics/_management/program-management-workspace";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ProjectProgramService } from "@/modules/project-program/application/manage-project-programs";
import { PrismaProjectProgramRepository } from "@/modules/project-program/infrastructure/prisma-project-program-repository";
import { listProgramCategoryOrder } from "@/modules/project-program/infrastructure/prisma-program-category-order-repository";
import {
  legacyProgramManagementAnchor,
  resolveProgramManagementTab,
  type LegacyProgramManagementTab,
  programCreateHref,
  programManagementHref,
  programManagementTabs,
  type ProgramManagementTab,
} from "@/modules/project-program/ui/program-management-route";
import { TopicApprovalService } from "@/modules/topic-approval/application/manage-topic-approvals";
import { PrismaTopicApprovalRepository } from "@/modules/topic-approval/infrastructure/prisma-topic-approval-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

async function loadProgramManagementContext() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") redirect("/topics");

  const programRepository = new PrismaProjectProgramRepository(prisma);
  const [programs, pendingApprovals] = await Promise.all([
    new ProjectProgramService(programRepository).listAll(actor),
    new TopicApprovalService(
      new PrismaTopicApprovalRepository(prisma),
      programRepository,
    ).listAdminPendingCountsByProgram(actor),
  ]);
  const pendingApprovalCounts = new Map(
    pendingApprovals.map(({ programId, count }) => [programId, count]),
  );
  return { actor, programs, pendingApprovalCounts };
}

/**
 * 기본으로 열리는 프로그램. 사이드바 목록 맨 위와 같아야 한다.
 *
 * 예전에는 "아직 안 끝난 첫 프로그램" 을 골랐다. 대분류 차례를 운영자가 정하게 되면서
 * 목록 맨 위와 열리는 프로그램이 어긋났다. 목록을 세우는 함수를 그대로 쓴다.
 */
function defaultProgramId(
  programs: Awaited<ReturnType<ProjectProgramService["listAll"]>>,
  now: Date,
  pendingApprovalCounts: ReadonlyMap<string, number>,
  categoryOrder: readonly string[],
) {
  const ordered = orderedProgramSidebarIds(
    buildAdminProgramSidebarItems(programs, now, pendingApprovalCounts),
    categoryOrder,
  );
  return ordered[0] ?? programs[0]?.id;
}

// 신청서 탭 안의 구글 폼 탭(질문 | 응답 | 설정). 질문은 기본이라 주소에 붙이지 않는다.
const APPLICATION_VIEWS = ["responses", "settings"] as const;
export type ApplicationView = "questions" | (typeof APPLICATION_VIEWS)[number];

function canonicalManagementTab(tabSegments: string[] | undefined): {
  tab: ProgramManagementTab;
  canonical: boolean;
  legacy: LegacyProgramManagementTab | null;
  applicationView: ApplicationView;
} {
  if (!tabSegments?.length) return { tab: "settings", canonical: true, legacy: null, applicationView: "questions" };
  if (tabSegments.length === 2 && tabSegments[0] === "applications" && (APPLICATION_VIEWS as readonly string[]).includes(tabSegments[1])) {
    return { tab: "applications", canonical: true, legacy: null, applicationView: tabSegments[1] as ApplicationView };
  }
  if (tabSegments.length !== 1) return { tab: "settings", canonical: false, legacy: null, applicationView: "questions" };
  const [rawTab] = tabSegments;
  const { tab, legacy } = resolveProgramManagementTab(rawTab);
  return {
    tab,
    canonical: legacy === null && rawTab === tab && rawTab !== "settings" && programManagementTabs.includes(tab),
    legacy,
    applicationView: "questions",
  };
}

export async function ProgramManagementRoutePage({
  requestedProgramId,
  tabSegments,
  targetMode,
}: {
  requestedProgramId?: string;
  tabSegments?: string[];
  targetMode?: string;
}) {
  const { actor, programs, pendingApprovalCounts } = await loadProgramManagementContext();
  const now = new Date();
  const categoryOrder = await listProgramCategoryOrder(prisma);
  const fallbackProgramId = defaultProgramId(programs, now, pendingApprovalCounts, categoryOrder);
  if (!fallbackProgramId) redirect(programCreateHref());

  const selectedProgramId = programs.some(({ id }) => id === requestedProgramId)
    ? requestedProgramId!
    : fallbackProgramId;
  const { tab, canonical, legacy, applicationView } = canonicalManagementTab(tabSegments);
  if (selectedProgramId !== requestedProgramId || !canonical) {
    // 예전 일정 탭으로 직접 지원 전환을 이어 가던 링크는 targetMode 를 들고 온다. 설정으로 옮겨도 이어지게 남긴다.
    const query = targetMode === "DIRECT" ? "?targetMode=DIRECT" : "";
    redirect(`${programManagementHref(selectedProgramId, tab)}${query}${legacyProgramManagementAnchor(legacy)}`);
  }

  // 관리 화면에서는 다른 프로그램을 눌러도 보던 탭 그대로 연다(집계를 보다 옮기면 그 프로그램의 집계).
  const sidebarItems = buildAdminProgramSidebarItems(
    programs,
    now,
    pendingApprovalCounts,
  ).map((item) => ({ ...item, href: programManagementHref(item.id, tab) }));
  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={programManagementHref(selectedProgramId, tab)} panel={<ProgramSidebar items={sidebarItems} selectedId={selectedProgramId} title="프로그램 관리" showSettings selectedItemLinkable categoryOrder={categoryOrder} />}>
      <ExplorerLayout>
        <ProgramManagementWorkspace
          actor={actor}
          programId={selectedProgramId}
          tab={tab}
          applicationView={applicationView}
          targetMode={targetMode === "DIRECT" ? "DIRECT" : "CURRENT"}
          pendingApprovalCount={pendingApprovalCounts.get(selectedProgramId) ?? 0}
        />
      </ExplorerLayout>
    </AppShell>
  );
}

export async function ProgramCreateRoutePage() {
  const { actor, programs, pendingApprovalCounts } = await loadProgramManagementContext();
  const now = new Date();
  const categoryOrder = await listProgramCategoryOrder(prisma);
  const fallbackProgramId = defaultProgramId(programs, now, pendingApprovalCounts, categoryOrder);
  const sidebarItems = buildAdminProgramSidebarItems(
    programs,
    now,
    pendingApprovalCounts,
  );
  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={programCreateHref()} panel={<ProgramSidebar items={sidebarItems} title="프로그램 관리" showSettings categoryOrder={categoryOrder} />}>
      <ExplorerLayout>
        <ProgramCreateWorkspace cancelHref={fallbackProgramId ? programManagementHref(fallbackProgramId) : "/topics"} />
      </ExplorerLayout>
    </AppShell>
  );
}
