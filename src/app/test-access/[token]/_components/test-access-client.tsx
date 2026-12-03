"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { cardClass } from "@/modules/project-program/ui/work-screen";
import { UiText } from "@/modules/translation/ui/i18n-provider";

export function TestAccessClient({ token }: { token: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/test-account-token/sign-in", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((response) => {
        if (cancelled) return;
        if (!response.ok) return setFailed(true);
        router.replace("/topics");
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [router, token]);

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--workspace)] px-4">
      <section aria-labelledby="test-access-title" className={`${cardClass} w-full max-w-sm px-6 py-5`}>
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"AIPMS 임시 학생 계정"}</UiText></p>
        <h1 id="test-access-title" className="mt-1 text-lg font-semibold leading-6 text-[var(--ink)]">
          <UiText>{failed ? "임시 학생 계정 링크를 열 수 없습니다" : "임시 학생 계정 확인 중입니다."}</UiText>
        </h1>
        <p role={failed ? "alert" : "status"} className="mt-1.5 text-sm text-[var(--muted)]">
          <UiText>{failed ? "링크가 만료되었거나 회수되었습니다. 관리자에게 새 링크를 요청해 주세요." : "확인이 끝나면 학생 화면으로 이동합니다."}</UiText>
        </p>
        {failed ? <Link href="/" className="button-secondary button-compact mt-4"><UiText>{"첫 화면으로"}</UiText></Link> : null}
      </section>
    </main>
  );
}
