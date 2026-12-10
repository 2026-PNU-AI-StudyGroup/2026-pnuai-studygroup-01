"use client";

import { useState } from "react";

import { GoogleSignInButton } from "@/modules/identity/ui/google-sign-in-button";
import { cardClass } from "@/modules/project-program/ui/work-screen";
import { UiText } from "@/modules/translation/ui/i18n-provider";

export function OAuthSignInCard({ developmentLogin }: { developmentLogin: boolean }) {
  const [pending, setPending] = useState(false);

  // 개발용 로그인은 OAuth 흐름을 모른다. 세션을 만든 뒤 같은 서명 요청으로 인가를 다시 시작한다.
  async function signInAsDevelopmentStudent() {
    setPending(true);
    const form = new FormData();
    form.set("role", "STUDENT");
    await fetch("/api/development-auth/sign-in", { method: "POST", body: form, redirect: "manual" });
    window.location.href = `/api/auth/oauth2/authorize${window.location.search}`;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--workspace)] px-4">
      <section aria-labelledby="oauth-sign-in-title" className={`${cardClass} w-full max-w-sm px-6 py-5`}>
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"AIPMS AI 연결"}</UiText></p>
        <h1 id="oauth-sign-in-title" className="mt-1 text-lg font-semibold leading-6 text-[var(--ink)]">
          <UiText>{"로그인하고 AI 도구를 연결하세요"}</UiText>
        </h1>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          <UiText>{"로그인하면 연결을 허용할지 묻는 화면이 나옵니다."}</UiText>
        </p>
        <div className="mt-4 space-y-2">
          <GoogleSignInButton disabled={developmentLogin} callbackURL="/topics" />
          {developmentLogin ? (
            <button type="button" className="button-primary w-full" disabled={pending} onClick={signInAsDevelopmentStudent}>
              <UiText>{"개발용 학생 계정으로 로그인"}</UiText>
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}
