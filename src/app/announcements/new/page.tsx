import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { ScreenTitle } from "@/app/_components/screen-title";
import { AnnouncementForm } from "@/app/announcements/_components/announcement-form";
import { findAnnouncementDraft } from "@/modules/ai-access/infrastructure/announcement-drafts";
import { resolveAnnouncementTargets } from "@/app/announcements/_lib/announcement-audience";
import {
  canCreateAnnouncement,
  canCreateSystemAnnouncement,
} from "@/modules/announcement/domain/announcement-policy";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";
import { ChevronIcon } from "@/shared/ui/workspace-icons";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("새 공지 작성");
}

export default async function NewAnnouncementPage({ searchParams }: { searchParams: Promise<{ target?: string | string[]; draft?: string | string[] }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (!canCreateAnnouncement(actor.role)) redirect("/announcements");
  const targets = await resolveAnnouncementTargets(actor);
  // 프로젝트 공지는 프로젝트 화면에서 전달한 소관 팀으로만 작성한다.
  const query = await searchParams;
  // AI 도구가 맡긴 초안. 맡긴 사람만 열 수 있고, 게시는 여기서 사람이 한다.
  const draftId = Array.isArray(query.draft) ? query.draft[0] : query.draft;
  const draft = findAnnouncementDraft(draftId, actor.id);
  const requested = draft?.target || query.target;
  const requestedTarget = Array.isArray(requested) ? requested[0] : requested;
  const initialTeam = targets.teams.find((team) => `team:${team.id}` === requestedTarget);
  // 프로그램 화면의 "새 공지 작성"은 그 프로그램을 대상으로 들고 온다. 교수도 소관 프로그램이면 쓸 수 있다.
  const initialProgram = initialTeam ? undefined : targets.programs.find((program) => `program:${program.id}` === requestedTarget);
  if (!initialTeam && !initialProgram && !canCreateSystemAnnouncement(actor.role)) redirect("/announcements");
  const initialTarget = initialTeam ? `team:${initialTeam.id}` : initialProgram ? `program:${initialProgram.id}` : "";
  const listHref = initialTeam ? `/projects/${initialTeam.projectId}/announcements` : initialProgram && !draft ? `/topics?programId=${encodeURIComponent(initialProgram.id)}` : "/announcements";
  const systemScope = !initialTeam;
  // 관리자가 아니면 대상을 바꿀 수 없다(고른 프로그램이나 팀 하나뿐이다).
  const lockedLabel = initialTeam?.name ?? (initialProgram && !canCreateSystemAnnouncement(actor.role) ? initialProgram.name : undefined);

  return (
    <AppShell
      role={actor.role}
      userId={actor.id}
      userName={actor.name}
      currentPath="/announcements/new"
      crumbs={[{ label: systemScope ? "공지 작성" : "프로젝트 공지 작성" }]}
    >
      <ExplorerLayout>
        <div className="grid gap-3.5">
          <ScreenTitle
            id="announcement-new-title"
            title={<UiText>{systemScope ? "공지 작성" : "프로젝트 공지 작성"}</UiText>}
            meta={<UiText>{systemScope
              ? "공지를 받을 대상을 고른 뒤 작성합니다. 전체, 프로그램, 프로젝트 중에서 고를 수 있습니다."
              : `${initialTeam.name} 구성원이 확인해야 할 프로젝트 운영 안내를 작성합니다.`}</UiText>}
            actions={<Link className="button-secondary button-compact gap-1.5" href={listHref}><ChevronIcon className="size-4 shrink-0 rotate-180" /><UiText>{"목록으로"}</UiText></Link>}
          />
          {draftId && !draft ? <p role="alert" className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--warning-subtle)] px-4 py-3 text-sm text-[var(--warning-ink)]"><UiText>{"AI 도구가 맡긴 초안이 만료되었거나 다른 계정의 초안입니다. 초안은 30분 동안만 남습니다. AI 도구에 다시 만들어 달라고 하거나 아래에서 직접 작성해 주세요."}</UiText></p> : null}
          {/* 프로젝트 화면에서 대상을 지정해 들어온 경우에만 대상을 고정한다.
              공지 목록에서 들어오면 전체, 프로그램, 프로젝트를 직접 고른다. */}
          <AnnouncementForm
            targets={targets}
            initialTitle={draft?.title}
            initialContent={draft?.content}
            initialTarget={initialTarget}
            initialVisibility={systemScope ? "AUTHENTICATED" : "TARGET_MEMBERS"}
            targetLocked={Boolean(lockedLabel)}
            targetLabel={lockedLabel}
          />
        </div>
      </ExplorerLayout>
    </AppShell>
  );
}
