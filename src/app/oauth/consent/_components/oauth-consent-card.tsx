"use client";

import { useState } from "react";

import { authClient } from "@/modules/identity/infrastructure/auth-client";
import { cardClass } from "@/modules/project-program/ui/work-screen";
import { UiText } from "@/modules/translation/ui/i18n-provider";

type Props =
  | { invalid: true; clientName?: never; clientId?: never; redirectTarget?: never; expiresAt?: never }
  | { invalid?: false; clientName: string | null; clientId: string; redirectTarget: string; expiresAt: number | null };

export function OAuthConsentCard(props: Props) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [expired, setExpired] = useState(false);

  async function decide(accept: boolean) {
    // 서명된 요청은 10분 뒤 만료된다. 보내 봐야 실패하니 바로 다시 시작하라고 한다.
    if (props.expiresAt && Date.now() > props.expiresAt) {
      setExpired(true);
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      const { data, error } = await authClient.oauth2.consent({ accept });
      if (error) throw error;
      // 보통은 클라이언트가 알아서 돌아가지만, 주소만 받고 멈추면 직접 보낸다.
      const url = (data as { url?: unknown } | null)?.url;
      if (typeof url === "string") window.location.assign(url);
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--workspace)] px-4">
      <section aria-labelledby="oauth-consent-title" className={`${cardClass} w-full max-w-md px-6 py-5`}>
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"AIPMS AI 연결"}</UiText></p>
        {props.invalid ? (
          <>
            <h1 id="oauth-consent-title" className="mt-1 text-lg font-semibold leading-6 text-[var(--ink)]">
              <UiText>{"연결 요청을 확인할 수 없습니다"}</UiText>
            </h1>
            <p role="alert" className="mt-1.5 text-sm text-[var(--muted)]">
              <UiText>{"요청이 만료되었거나 바뀌었습니다. AI 도구에서 연결을 다시 시작하세요."}</UiText>
            </p>
          </>
        ) : (
          <>
            <h1 id="oauth-consent-title" className="mt-1 text-lg font-semibold leading-6 text-[var(--ink)]">
              <UiText>{"AI 도구 연결을 허용할까요?"}</UiText>
            </h1>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 text-[var(--muted)]"><UiText>{"앱이 밝힌 이름"}</UiText></dt>
                <dd className="min-w-0 break-all text-[var(--ink)]">{props.clientName ?? props.clientId}</dd>
              </div>
              {props.redirectTarget ? (
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 text-[var(--muted)]"><UiText>{"돌아갈 곳"}</UiText></dt>
                  <dd className="min-w-0 break-all text-[var(--ink)]">{props.redirectTarget}</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-3 text-sm text-[var(--ink)]"><UiText>{"허용하면 이 앱이 나 대신 할 수 있는 일"}</UiText></p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-[var(--muted)]">
              <li><UiText>{"내 프로젝트 읽기(AI 연결이 켜진 프로그램만, 관리자는 그 프로그램 전체)"}</UiText></li>
              <li><UiText>{"결과물과 보고서 올리기"}</UiText></li>
            </ul>
            <p className="mt-3 text-[0.8125rem] text-[var(--muted)]">
              <UiText>{"직접 연결을 시작한 게 아니라면 거절하세요. 연결은 내 계정의 AI 연결 화면에서 언제든 끊을 수 있습니다."}</UiText>
            </p>
            {expired ? (
              <p role="alert" className="mt-2 text-sm text-[var(--danger)]"><UiText>{"요청이 만료되었습니다. AI 도구에서 연결을 다시 시작하세요."}</UiText></p>
            ) : null}
            {failed ? (
              <p role="alert" className="mt-2 text-sm text-[var(--danger)]"><UiText>{"처리하지 못했습니다. AI 도구에서 연결을 다시 시작하세요."}</UiText></p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="button-secondary" disabled={pending || expired} onClick={() => decide(false)}>
                <UiText>{"거절"}</UiText>
              </button>
              <button type="button" className="button-primary" disabled={pending || expired} onClick={() => decide(true)}>
                <UiText>{"허용"}</UiText>
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
