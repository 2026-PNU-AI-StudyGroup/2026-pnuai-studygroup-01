"use client";

import Link from "next/link";
import { useState } from "react";

import { acceptPrivacyConsentAction } from "@/app/onboarding/_actions/accept-privacy-consent-action";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { PRIVACY_POLICY_EFFECTIVE_DATE } from "@/shared/content/privacy-policy";
import { cardClass, CardHead } from "@/modules/project-program/ui/work-screen";
import { ChoiceCard } from "@/shared/ui/form-system";

export type PrivacyNoticeVariant = "member" | "advisor";

const MEMBER_SUMMARY = [
  "부산대학교 Google 계정의 이름·이메일로 구성원 여부를 확인합니다.",
  "학과·학번·연락처는 선택 입력이며, 같은 팀 구성원과 운영진에게 공개됩니다.",
  "완료된 프로젝트의 결과물과 참여자 성명은 탈퇴 후에도 서비스에 남습니다.",
  "연락처와 로그인 정보는 탈퇴 시 삭제합니다.",
];

/**
 * 자문위원이 겪는 절차는 구성원과 다르다. 구글 로그인을 쓰지 않고(교내 주소는 등록 자체가
 * 거부된다) 입력 화면도 없으며, 스스로 탈퇴할 수도 없다. 구성원용 문구를 그대로 보여 주면
 * 사실과 어긋난 항목만 네 줄 읽히므로 자문위원에게 실제로 해당하는 내용만 세운다.
 */
const ADVISOR_SUMMARY = [
  "운영진이 등록한 성명과 이메일 주소로 본인을 확인합니다. 따로 입력하실 정보는 없습니다.",
  "남기신 심사 의견은 성명과 함께 해당 팀과 운영진에게 공개되고, 채점 점수는 운영진에게만 공개됩니다. 투표는 집계로만 공개됩니다.",
  "초대 링크 접속 기록(접속 시각·IP·브라우저 정보)과 심사 기록은 프로그램 종료 후에도 운영 기록으로 보존됩니다.",
  "외부 심사위원 계정은 직접 탈퇴할 수 없으며, 운영진이 초대를 회수하면 접속 권한이 사라집니다.",
];

const PURPOSE = {
  member: "교육과정 운영에 필요한 범위에서 개인정보를 처리합니다. 아래 내용에 동의해야 서비스를 이용할 수 있습니다.",
  advisor: "외부 심사위원 심사 운영에 필요한 범위에서 개인정보를 처리합니다. 아래 내용에 동의해야 심사를 시작할 수 있습니다.",
} as const;

export function PrivacyNoticeStep({ variant = "member" }: { variant?: PrivacyNoticeVariant }) {
  const [agreed, setAgreed] = useState(false);
  const summary = variant === "advisor" ? ADVISOR_SUMMARY : MEMBER_SUMMARY;
  return (
    <section aria-labelledby="privacy-notice-title" className={cardClass}>
      <CardHead id="privacy-notice-title" title={<UiText>{"개인정보 수집·이용 동의"}</UiText>} />
      <p className="px-5 text-sm leading-6 text-[var(--muted)]">
        <UiText>{PURPOSE[variant]}</UiText>
      </p>
      <ul className="mx-5 mt-3 border-y border-[var(--line)] text-sm leading-6 text-[var(--ink)]">
        {summary.map((item) => (
          <li key={item} className="py-2.5 [&+li]:border-t [&+li]:border-[var(--line)]">
            <UiText>{item}</UiText>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 px-5 pt-3 text-[0.8125rem] text-[var(--muted)]">
        <Link href="/privacy" className="font-medium text-[var(--primary)] hover:underline hover:underline-offset-[3px]">
          <UiText>{"개인정보 처리방침 전문 보기"}</UiText>
        </Link>
        <span className="tabular-nums"><UiText>{"시행일"}</UiText> {PRIVACY_POLICY_EFFECTIVE_DATE}</span>
      </p>
      {/* 서비스 이용에 반드시 필요한 항목이라 선택 동의는 두지 않는다. 대신 필수임을 분명히 밝힌다. */}
      <form action={acceptPrivacyConsentAction} className="mt-4 grid gap-3 border-t border-[var(--line)] px-5 py-4">
        {/* 맨 체크박스는 어두운 화면에서 거의 안 보였다. 칸 전체를 눌러 체크하고, 체크하면 테두리가 바뀐다. */}
        <ChoiceCard
          type="checkbox"
          name="privacyConsent"
          value="on"
          required
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          label="[필수] 개인정보 수집 및 이용에 동의합니다"
          description="위 내용과 개인정보 처리방침을 확인했습니다"
          density="compact"
        />
        <div className="flex justify-end">
          {/* 체크 전에는 버튼을 막는다. required 만 두면 눌러 본 뒤에야 막힌 걸 안다. */}
          <button type="submit" className="button-primary button-compact max-sm:w-full" disabled={!agreed}>
            <UiText>{"동의하고 시작하기"}</UiText>
          </button>
        </div>
      </form>
    </section>
  );
}
