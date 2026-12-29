import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";

import { AppShell } from "@/app/_components/app-shell";
import { ScreenTitle } from "@/app/_components/screen-title";
import { PrivacyNoticeStep } from "@/app/onboarding/_components/privacy-notice-step";
import { StaffExitNote } from "@/app/onboarding/_components/staff-exit-note";
import { StudentOnboardingForm } from "@/app/onboarding/_components/student-onboarding-form";
import { findAdvisorLandingPath } from "@/modules/advisor/infrastructure/prisma-advisor-landing-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

// 탭 제목과 본문 제목이 같은 판단을 쓴다. 동의만 받는 화면인데 탭에 "가입 정보 입력" 이
// 뜨던 것을 고친다. cache 로 묶어 한 요청 안에서 사용자를 한 번만 읽는다.
const loadOnboarding = cache(async () => {
  const actor = await getCurrentActor();
  if (!actor) return null;
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: {
      name: true,
      privacyConsentAt: true,
      onboardingRequired: true,
      onboardingCompletedAt: true,
    },
  });
  if (!user) return null;
  // 자문위원은 초대 링크를 받아 심사하러 온 외부 인원이다. "로그인" 이라는 말도, 학생용
  // 가입 안내도 이들이 겪는 절차와 다르다.
  return { actor, user, needsPrivacyNotice: !user.privacyConsentAt, isAdvisor: actor.role === "ADVISOR" };
});

function onboardingTitle(state: { needsPrivacyNotice: boolean; isAdvisor: boolean } | null) {
  if (!state?.needsPrivacyNotice) return "가입 정보 입력";
  return state.isAdvisor ? "심사 전 동의" : "이용 전 동의";
}

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata(onboardingTitle(await loadOnboarding()));
}

// 자문위원의 첫 화면은 담당 프로젝트 배정 여부에 따라 갈린다. 초대만 받은 위원에게
// 담당 목록은 언제나 비어 있어 어디로 가야 할지 알 수 없다.
async function landingPathFor(role: string, userId: string) {
  if (role !== "ADVISOR") return "/topics";
  return findAdvisorLandingPath(prisma, userId);
}

export default async function OnboardingPage() {
  const state = await loadOnboarding();
  if (!state) redirect("/");
  const { actor, user, needsPrivacyNotice, isAdvisor } = state;

  // 처리방침 동의가 먼저고, 학생만 그 뒤 가입 정보를 채운다. 둘 다 끝났으면 각자 첫 화면으로 보낸다.
  const needsStudentProfile =
    actor.role === "STUDENT" && user.onboardingRequired && !user.onboardingCompletedAt;
  if (!needsPrivacyNotice && !needsStudentProfile) {
    redirect(await landingPathFor(actor.role, actor.id));
  }

  // 학생은 동의 다음에 가입 정보를 채운다. 두 단계가 다 걸린 사람에게만 지금 몇 번째인지 보여 준다.
  const steps = needsStudentProfile ? 2 : 1;
  const step = needsPrivacyNotice ? 1 : steps;

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/onboarding" crumbs={[{ label: onboardingTitle(state) }]}>
      <ExplorerLayout>
        {/* 한 번 읽고 끝내는 절차라 읽기 좋은 폭의 한 단으로 둔다. */}
        <div className="mx-auto grid max-w-[48rem] gap-3.5">
          <ScreenTitle
            id="onboarding-title"
            title={<UiText>{onboardingTitle(state)}</UiText>}
            aside={steps > 1 ? <span className="text-[0.8125rem] tabular-nums text-[var(--muted)]"><UiText>{`${steps}단계 중 ${step}단계`}</UiText></span> : null}
            meta={
              <UiText>
                {needsPrivacyNotice
                  ? isAdvisor
                    ? "초대 링크로 처음 들어오실 때 한 번만 동의하면 됩니다."
                    : "최초 로그인 시 한 번만 동의하면 됩니다."
                  : "최초 한 번만 입력하며, 팀과 프로젝트 참여에 필요한 연락 정보로 사용됩니다."}
              </UiText>
            }
          />
          {needsPrivacyNotice ? (
            <PrivacyNoticeStep variant={isAdvisor ? "advisor" : "member"} />
          ) : (
            <>
              <StudentOnboardingForm defaultName={user.name} />
              <StaffExitNote />
            </>
          )}
        </div>
      </ExplorerLayout>
    </AppShell>
  );
}
