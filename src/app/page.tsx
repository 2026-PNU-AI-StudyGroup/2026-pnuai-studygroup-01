import { redirect } from "next/navigation";

import { SignInLanding } from "@/app/_components/sign-in-landing";
import { digestPublicArchive, type PublicArchiveDigest } from "@/app/_components/landing-archive";
import { findAdvisorLandingPath, findTodaySheetPath } from "@/modules/advisor/infrastructure/prisma-advisor-landing-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { isDevelopmentMockAuthEnabled } from "@/modules/identity/infrastructure/development-mock-auth";
import { listProgramCategoryOrder } from "@/modules/project-program/infrastructure/prisma-program-category-order-repository";
import { PrismaTeamArchiveQueryRepository } from "@/modules/team/infrastructure/prisma-team-archive-query-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { safeNextPath } from "@/shared/navigation/safe-next-path";

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{ mockLogin?: string; next?: string }>;
}) {
  const actor = await getCurrentActor();
  const params = await searchParams;
  if (actor) {
    const registration = await prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        privacyConsentAt: true,
        onboardingRequired: true,
        onboardingCompletedAt: true,
      },
    });
    // 처리방침 확인은 역할과 무관하게 1회 필요하다.
    if (!registration?.privacyConsentAt) redirect("/onboarding");
    if (
      actor.role === "STUDENT" &&
      registration.onboardingRequired &&
      !registration.onboardingCompletedAt
    ) {
      redirect("/onboarding");
    }
    // 자문위원은 담당 프로젝트 배정과 프로그램 초대 중 무엇을 받았는지에 따라 첫 화면이
    // 갈린다. 초대만 받은 위원에게 담당 목록은 언제나 비어 있다.
    // 메일 링크처럼 가려던 화면이 있으면 그리로 돌려보낸다.
    const next = safeNextPath(params?.next);
    if (next) redirect(next);
    // 심사날에는 학생이 아닌 심사위원을 오늘 채점 시트로 바로 보낸다.
    if (actor.role !== "STUDENT") {
      const sheet = await findTodaySheetPath(prisma, actor.id, new Date());
      if (sheet) redirect(sheet);
    }
    if (actor.role === "ADVISOR") redirect(await findAdvisorLandingPath(prisma, actor.id));
    // 교수와 진행 중인 팀이 있는 학생은 할 일이 모인 화면부터 본다.
    if (actor.role === "PROFESSOR") redirect("/dashboard");
    if (actor.role === "STUDENT" && await hasActiveProject(actor.id)) redirect("/dashboard");
    redirect("/programs");
  }

  const showDevelopmentLogin = isDevelopmentMockAuthEnabled({
    nodeEnv: process.env.NODE_ENV,
    explicitlyEnabled: process.env.ENABLE_DEVELOPMENT_MOCK_AUTH,
  });

  return (
    <SignInLanding
      showDevelopmentLogin={showDevelopmentLogin}
      seedRequired={params?.mockLogin === "seed-required"}
      archive={await loadArchiveDigest()}
    />
  );
}

async function hasActiveProject(userId: string): Promise<boolean> {
  const count = await prisma.projectTeamMembership.count({
    where: { userId, endedAt: null, projectTeam: { project: { program: { endsAt: { gt: new Date() } } } } },
  });
  return count > 0;
}

/** 첫 화면의 결과물 목록과 숫자. 공개 아카이브와 같은 조회다. 로그인 화면이 이 조회 때문에 막히면 안 되므로 실패하면 빼고 그린다. */
async function loadArchiveDigest(): Promise<PublicArchiveDigest | null> {
  try {
    const [projects, categoryOrder] = await Promise.all([
      new PrismaTeamArchiveQueryRepository(prisma).listPublic(),
      listProgramCategoryOrder(prisma),
    ]);
    return projects.length > 0 ? digestPublicArchive(projects, categoryOrder) : null;
  } catch {
    return null;
  }
}
