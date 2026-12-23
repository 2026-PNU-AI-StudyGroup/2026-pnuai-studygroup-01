import Link from "next/link";
import { cookies } from "next/headers";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import type { ReactNode } from "react";

import { openNotificationAction } from "@/app/_actions/notification-actions";
import { updateLanguageAction } from "@/app/_actions/language-actions";
import { HelpChat } from "@/app/_components/help-chat";
import { NotificationIndicatorContainer } from "@/app/_components/notification-indicator-container";
import { PopupAnnouncements } from "@/app/_components/popup-announcements";
import styles from "@/app/_components/app-shell.module.css";
import { hasJudgingProjects } from "@/modules/advisor/infrastructure/prisma-advisor-landing-query";
import type { UserRole } from "@/modules/identity/domain/user-role";
import { AccountPopover } from "@/modules/identity/ui/account-popover";
import { adminHasProfessorAccess } from "@/modules/identity/infrastructure/professor-access-lookup";
import { requireCompletedStudentOnboarding } from "@/modules/identity/infrastructure/student-onboarding-guard";
import type { SiteLocale } from "@/modules/translation/domain/site-locale";
import { readStoredContentTranslations } from "@/modules/translation/application/localize-stored-content";
import { ReadStoredTranslationService } from "@/modules/translation/application/read-stored-translation";
import { PrismaStoredTranslationReader } from "@/modules/translation/infrastructure/prisma-stored-translation-reader";
import { getUserLocale } from "@/modules/translation/infrastructure/user-locale";
import { I18nProvider } from "@/modules/translation/ui/i18n-provider";
import { AppToaster } from "@/shared/ui/app-toaster";
import { LanguagePopover } from "@/modules/translation/ui/language-popover";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { SIDEBAR_COOKIE, normalizeSidebarState } from "@/shared/ui/appearance";
import { Brand } from "@/shared/ui/brand";
import { sidebarRowClass } from "@/shared/ui/sidebar-row";
import { SidebarToggle } from "@/shared/ui/sidebar-toggle";

type NavigationItem = {
  href: string;
  activePath?: string;
  label: string;
  icon: "home" | "grid" | "search" | "users" | "notice" | "approval" | "settings";
};

function navigationFor(role: UserRole, locale: SiteLocale, judging = false, professorAccess = false): NavigationItem[] {
  // 심사위원(교수, 관리자, 외부)은 채점이 가장 먼저 할 일이라 메뉴 맨 위에 따로 둔다.
  const judge: NavigationItem[] = judging ? [{ href: "/advisor/sheet", activePath: "/advisor", label: locale === "ko" ? "심사" : "Judging", icon: "approval" }] : [];
  const label = locale === "ko"
    ? {
        programs: "프로그램",
        explore: "프로젝트 찾기",
        projectOverview: "프로젝트 현황",
        projectApprovals: "프로젝트 승인",
        myProjects: "내 프로젝트",
        teamRecruit: "팀 모집",
        announcements: "공지사항",
        mentoredProjects: "지도 현황",
        manageTopics: "프로젝트 관리",
        manageOps: "운영 관리",
        judgingResults: "심사 취합",
      }
    : {
        programs: "Programs",
        explore: "Explore",
        projectOverview: "Project overview",
        projectApprovals: "Project approvals",
        myProjects: "My projects",
        teamRecruit: "Recruit",
        announcements: "Notices",
        mentoredProjects: "Advising",
        manageTopics: "Topic management",
        manageOps: "Operations",
        judgingResults: "Judging results",
      };
  if (role === "STUDENT") {
    return [
      { href: "/programs", label: label.programs, icon: "grid" },
      { href: "/topics", label: label.explore, icon: "search" },
      { href: "/dashboard", label: label.myProjects, icon: "home" },
      { href: "/recruitments", label: label.teamRecruit, icon: "users" },
      { href: "/announcements", label: label.announcements, icon: "notice" },
    ];
  }
  if (role === "ADMIN") {
    return [
      ...judge,
      { href: "/programs", label: label.programs, icon: "grid" },
      { href: "/topics", label: label.projectOverview, icon: "search" },
      // 교수 권한도 가진 관리자는 교수 메뉴 두 칸이 더 붙는다. 직접 맡은 프로젝트만 보인다.
      ...(professorAccess ? [
        { href: "/dashboard", label: label.mentoredProjects, icon: "home" as const },
        { href: "/professor/topics", label: label.manageTopics, icon: "settings" as const },
      ] : []),
      { href: "/project-approvals", label: label.projectApprovals, icon: "approval" },
      { href: "/admin/judging", label: label.judgingResults, icon: "approval" },
      { href: "/announcements", label: label.announcements, icon: "notice" },
      { href: "/admin/professors", activePath: "/admin", label: label.manageOps, icon: "settings" },
    ];
  }
  if (role === "ADVISOR") {
    // 팀이 아직 없는 프로그램에 불린 위원에게 심사는 빈 화면이라 채점할 팀이 생겨야 세운다.
    return [...judge, { href: "/topics", label: label.explore, icon: "search" }];
  }
  return [
    ...judge,
    { href: "/programs", label: label.programs, icon: "grid" },
    { href: "/topics", label: label.explore, icon: "search" },
    { href: "/dashboard", label: label.mentoredProjects, icon: "home" },
    { href: "/announcements", label: label.announcements, icon: "notice" },
    { href: "/professor/topics", label: label.manageTopics, icon: "settings" },
  ];
}

function isNavigationActive(item: NavigationItem, currentPath: string, role: UserRole, professorAccess = false): boolean {
  const activePath = item.activePath ?? item.href;
  if (role === "ADMIN" && item.href === "/topics") {
    return isSectionActive("/topics", currentPath);
  }
  if (role === "STUDENT" && item.href === "/topics") {
    return isSectionActive("/topics", currentPath);
  }
  if (role === "STUDENT" && item.href === "/dashboard") return isSectionActive("/dashboard", currentPath);
  if (role === "STUDENT" && item.href === "/recruitments") {
    return isSectionActive("/recruitments", currentPath) ||
      isSectionActive("/teams", currentPath);
  }
  if (role === "ADMIN" && activePath === "/admin") {
    // 심사 취합은 따로 메뉴가 있어 운영 관리로 치지 않는다
    return (currentPath.startsWith("/admin/") && !isSectionActive("/admin/judging", currentPath)) ||
      (!professorAccess && currentPath.startsWith("/professor/"));
  }
  if (activePath !== "/professor/topics") return isSectionActive(activePath, currentPath);
  return currentPath.startsWith("/professor/");
}

function isSectionActive(href: string, currentPath: string) {
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

function NavIcon({ name, active = false }: { name: NavigationItem["icon"]; active?: boolean }) {
  const outlinePaths = {
    grid: <><rect x="4" y="4" width="6.5" height="6.5" /><rect x="13.5" y="4" width="6.5" height="6.5" /><rect x="4" y="13.5" width="6.5" height="6.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" /></>,
    home: <><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
    users: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-4 2-6 6-6s6 2 6 6M16 5c3 0 4 2 4 4s-1 3-3 3M17 14c3 0 4 2 4 5" /></>,
    notice: <><path d="M6 4h12v16H6z" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
    approval: <><path d="M6 3.5h9l3 3V20.5H6z" /><path d="M15 3.5v3h3M9 12l2 2 4-4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A8 8 0 0 0 15 6l-.3-2.6h-4L10.4 6A8 8 0 0 0 8.8 7L6.4 6 4.5 9.5 6.6 11a7 7 0 0 0 0 2L4.5 14.5 6.4 18l2.4-1a8 8 0 0 0 1.6 1l.3 2.6h4L15 18a8 8 0 0 0 1.6-1l2.4 1 2-3.4-2-1.5a7 7 0 0 0 .1-1Z" /></>,
  };
  const filledPaths = {
    grid: <path d="M3.5 3.5h8v8h-8zM12.5 3.5h8v8h-8zM3.5 12.5h8v8h-8zM12.5 12.5h8v8h-8z" />,
    home: <path d="M2.8 11.2 12 3l9.2 8.2-1.5 1.7-1.2-1.1V21H14v-6H10v6H5.5v-9.2l-1.2 1.1-1.5-1.7Z" />,
    search: <path fillRule="evenodd" d="M10.5 2.5a8 8 0 1 0 4.9 14.3l4.5 4.5 1.4-1.4-4.5-4.5a8 8 0 0 0-6.3-12.9Zm0 2.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6Z" />,
    users: <path d="M9 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM1.8 21c.2-5.1 2.6-7.6 7.2-7.6s7 2.5 7.2 7.6H1.8Zm14-9.2c2.8-.4 5.2-2.1 5.2-5 0-2.3-1.6-3.8-4.1-3.8-.5 0-1 .1-1.4.2a5.6 5.6 0 0 1 .1 7.5l.2 1.1Zm1.8 1.7c3.1.8 4.6 3.3 4.6 7.5h-4.1a9.8 9.8 0 0 0-2.2-6.4c.5-.5 1.1-.8 1.7-1.1Z" />,
    notice: <path d="M5 3h14v18H5V3Zm3 4v2h8V7H8Zm0 4v2h8v-2H8Zm0 4v2h5v-2H8Z" />,
    approval: <path fillRule="evenodd" d="M6 2.5h9.4L19.5 6v15.5H6V2.5Zm8.5 2.2V7h2.3l-2.3-2.3ZM9.2 13.4l1.8 1.8 4-4 1.6 1.6-5.6 5.6-3.4-3.4 1.6-1.6Z" />,
    settings: <path d="M19.4 13a7.7 7.7 0 0 0 .1-1 7.7 7.7 0 0 0-.1-1l2.1-1.6-2-3.5-2.6 1a7.4 7.4 0 0 0-1.7-1L14.8 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.6-1-2 3.5L6.2 11a7.7 7.7 0 0 0-.1 1 7.7 7.7 0 0 0 .1 1l-2.1 1.6 2 3.5 2.6-1a7.4 7.4 0 0 0 1.7 1l.4 2.9h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.6 1 2-3.5-2.1-1.6ZM12.8 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" />,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 shrink-0 ${active ? "fill-current" : "fill-none stroke-current stroke-[1.75]"}`}>{active ? filledPaths[name] : outlinePaths[name]}</svg>;
}

/** 위 막대 경로 한 칸. 현재 영역(주요 메뉴 이름) 뒤에 화면이 덧붙인다. */
export type ShellCrumb = { label: string; href?: string };

export async function AppShell({ role, userId, userName, currentPath, children, panel, crumbs = [], preferredLocale }: {
  role: UserRole;
  userId: string;
  userName: string;
  currentPath: string;
  children: ReactNode;
  /** 화면별 목록(프로그램, 운영 관리, 프로젝트 메뉴 등). 넓은 화면에서는 왼쪽 메뉴 아래, 휴대폰에서는 본문 위에 놓인다. */
  panel?: ReactNode;
  /** 현재 영역 뒤에 이어 붙일 경로. 마지막 칸이 지금 화면이다. */
  crumbs?: ShellCrumb[];
  preferredLocale?: SiteLocale;
}) {
  if (currentPath !== "/onboarding") {
    await requireCompletedStudentOnboarding({ id: userId, role });
  }
  const locale = preferredLocale ?? await getUserLocale(userId);
  // 목록과 경로도 저장된 번역을 쓴다. 본문만 넘기면 메뉴 칸의 프로그램 이름이 번역되지 않는다.
  const storedTranslations = await readStoredContentTranslations(
    [children, panel, crumbs],
    locale,
    new ReadStoredTranslationService(new PrismaStoredTranslationReader(prisma)),
  );
  // 심사위원으로 지정되어 채점할 팀이 있으면 메뉴에 "심사"가 생긴다.
  const judging = role !== "STUDENT" && await hasJudgingProjects(prisma, userId);
  const professorAccess = role === "ADMIN" && await adminHasProfessorAccess(prisma, userId);
  const navigation = navigationFor(role, locale, judging, professorAccess);
  // 관리자가 만든 임시 학생 계정이면 모든 화면 위에 알린다. 실제 학생으로 착각하지 않게.
  const isTestAccount = role === "STUDENT"
    && (await prisma.user.findUnique({ where: { id: userId }, select: { isTestAccount: true } }))?.isTestAccount === true;
  if (
    role === "STUDENT" &&
    await prisma.projectAssistant.count({ where: { userId } }) > 0
  ) {
    navigation.splice(2, 0, {
      href: "/professor/topics",
      label: locale === "ko" ? "조교 관리" : "Assistant",
      icon: "settings",
    });
  }
  const roleLabel = locale === "ko"
    ? role === "STUDENT" ? "학생" : role === "PROFESSOR" ? "교수" : role === "ADVISOR" ? "외부 심사위원" : professorAccess ? "관리자, 교수" : "관리자"
    : role === "STUDENT" ? "Student" : role === "PROFESSOR" ? "Professor" : role === "ADVISOR" ? "Advisor" : professorAccess ? "Administrator, Professor" : "Administrator";
  const shellCopy = locale === "ko"
    ? { skip: "본문으로 건너뛰기", navigation: "주요 메뉴", mobileNavigation: "모바일 주요 메뉴", mobileBrand: "부산대학교 학과 프로젝트 찾기 모바일", breadcrumb: "현재 위치" }
    : { skip: "Skip to content", navigation: "Primary navigation", mobileNavigation: "Mobile navigation", mobileBrand: "Pusan National University project explorer mobile", breadcrumb: "Current location" };
  const section = navigation.find((item) => isNavigationActive(item, currentPath, role, professorAccess));
  const trail: ShellCrumb[] = [...(section ? [{ label: section.label, href: section.href }] : []), ...crumbs];
  // 접힘 여부는 루트 레이아웃이 html 에 이미 적어 두었다. 여기서는 손잡이가
  // 처음부터 같은 값을 들고 있도록 같은 쿠키를 한 번 더 읽는다.
  const cookieStore = await cookies();
  const sidebarState = normalizeSidebarState(cookieStore.get(SIDEBAR_COOKIE)?.value);
  return (
    <I18nProvider locale={locale} storedTranslations={storedTranslations}>
    <div className={`${styles.root} min-h-screen bg-[var(--workspace)]`}>
      <a href="#main-content" className="skip-link">{shellCopy.skip}</a>
      {/* 접었을 때 왼쪽 가장자리에 손을 대면 메뉴가 잠깐 나온다. 손잡이가 함께 맡는다. */}
      <SidebarToggle initialState={sidebarState} />
      {/*
        넓은 화면: 왼쪽 메뉴 한 칸이 두 줄을 다 차지하고, 오른쪽은 위 막대와 본문.
        휴대폰: 위 막대, 화면별 목록, 본문 순서로 쌓인다. 그래서 위 막대를 문서 맨 앞에 두고
        넓은 화면에서는 칸 자리를 못 박는다. 메뉴가 접혀 격자에서 빠져도 본문이 당겨지지 않는다.
      */}
      <div className="lg:grid lg:min-h-screen lg:grid-cols-[var(--shell-sidebar)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <header className="shell-topbar sticky top-0 z-20 flex h-[4.5rem] items-center justify-between gap-5 border-b border-[var(--line)] bg-[var(--surface)] px-5 sm:px-8 lg:static lg:col-start-2 lg:row-start-1 lg:h-16 lg:bg-[var(--workspace)] lg:px-10">
          <div className="lg:hidden"><Brand href="/programs" ariaLabel={shellCopy.mobileBrand} /></div>
          <nav aria-label={shellCopy.breadcrumb} className="hidden min-w-0 lg:block">
            <ol className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[0.8125rem] text-[var(--muted)]">
              {trail.map((crumb, index) => {
                const last = index === trail.length - 1;
                const linked = crumb.href && !(last && crumb.href === currentPath);
                return (
                  <li key={`${index}-${crumb.label}`} className={`flex items-center gap-1.5 ${last ? "min-w-0" : "shrink-0"}`}>
                    {index > 0 ? <span aria-hidden="true">/</span> : null}
                    {linked
                      ? <Link href={crumb.href!} className="snap-color hover:text-[var(--ink)]"><UiText>{crumb.label}</UiText></Link>
                      : <span aria-current={last ? "page" : undefined} className="truncate font-medium text-[var(--ink)]"><UiText>{crumb.label}</UiText></span>}
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <NotificationIndicatorContainer
              userId={userId}
              active={currentPath === "/notifications"}
              placement="below"
              openNotification={openNotificationAction}
            />
            <LanguagePopover locale={locale} updateLanguage={updateLanguageAction} placement="below" />
            <AccountPopover userName={userName} roleLabel={roleLabel} active={isSectionActive("/account", currentPath)} accountPageCurrent={currentPath === "/account"} placement="below" locale={locale} />
          </div>
        </header>
        <aside className="shell-sidebar lg:sticky lg:top-0 lg:z-30 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-screen">
          {/*
            칸이 0 으로 줄어드는 동안 안쪽은 제 폭과 바탕색을 지킨다. 그래야 여닫는 동안
            본문 위를 덮으며 미끄러지는 그림이 되고, 글자만 붕 떠 보이지 않는다.
            목록이 길면 메뉴 칸 안에서만 스크롤한다.
          */}
          <div className="lg:flex lg:h-full lg:w-[var(--shell-sidebar-open)] lg:flex-col lg:overflow-y-auto lg:border-r lg:border-[var(--line)] lg:bg-[var(--sidebar)] lg:px-3 lg:pb-6">
            <div className="hidden shrink-0 lg:block">
              <div className="flex h-16 items-center px-2"><Brand href="/programs" variant="sidebar" /></div>
              <nav aria-label={shellCopy.navigation} className="mt-2 flex flex-col gap-0.5">
                {navigation.map((item) => {
                  const active = isNavigationActive(item, currentPath, role, professorAccess);
                  return (
                    <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={sidebarRowClass(active)}>
                      <NavIcon name={item.icon} />
                      <UiText>{item.label}</UiText>
                    </Link>
                  );
                })}
              </nav>
            </div>
            {panel ? <div className="border-b border-[var(--line)] lg:mt-6 lg:border-b-0">{panel}</div> : null}
          </div>
        </aside>
        <div id="main-content" tabIndex={-1} className={`${styles.mainContent} min-w-0 lg:col-start-2 lg:row-start-2`}>
          {isTestAccount ? (
            <p role="note" className="border-b border-[var(--line)] bg-[var(--warning-subtle)] px-4 py-2 text-center text-[0.8125rem] font-medium text-[var(--warning-ink)]">
              <UiText>{"임시 학생 계정입니다. 이 계정의 프로젝트와 투표는 공개 목록과 집계에 잡히지 않습니다."}</UiText>
            </p>
          ) : null}
          <UiText>{children}</UiText>
        </div>
      </div>
      <nav aria-label={shellCopy.mobileNavigation} className="fixed inset-x-0 bottom-0 z-30 grid border-t border-[var(--line)] bg-[var(--surface)] px-2 pb-[env(safe-area-inset-bottom)] lg:hidden" style={{ gridTemplateColumns: `repeat(${navigation.length}, minmax(0, 1fr))` }}>
        {navigation.map((item) => {
          const active = isNavigationActive(item, currentPath, role, professorAccess);
          return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`snap-color my-1 flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-xs font-semibold ${active ? "text-[var(--primary)]" : "text-[var(--muted)]"}`}><NavIcon name={item.icon} active={active} /><UiText>{item.label}</UiText></Link>;
        })}
      </nav>
      <HelpChat locale={locale} userId={userId} />
      <AppToaster />
      <PopupAnnouncements />
    </div>
    </I18nProvider>
  );
}
