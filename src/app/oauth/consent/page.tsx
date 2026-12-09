import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { headers } from "next/headers";

import { auth } from "@/modules/identity/infrastructure/auth";

import { OAuthConsentCard } from "./_components/oauth-consent-card";

// 서명이 맞는 인가 요청만 보여 준다. 클라이언트 이름은 등록한 쪽이 스스로 적은 값이라 그대로 믿지 않는다.
export default async function OAuthConsentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item);
  }
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  const query = new URLSearchParams([...params].filter(([key]) => signed.has(key)));
  const { secret } = await auth.$context;
  if (!(await verifyOAuthQueryParams(query.toString(), secret))) {
    return <OAuthConsentCard invalid />;
  }

  const clientId = query.get("client_id") ?? "";
  const client = await auth.api
    .getOAuthClientPublic({ query: { client_id: clientId }, headers: await headers() })
    .catch(() => null);
  if (!client) return <OAuthConsentCard invalid />;

  return (
    <OAuthConsentCard
      clientName={client.client_name ?? null}
      clientId={clientId}
      redirectTarget={describeRedirect(query.get("redirect_uri"))}
      expiresAt={Number(query.get("exp")) * 1000 || null}
    />
  );
}

function describeRedirect(redirectUri: string | null): string {
  if (!redirectUri) return "";
  try {
    const url = new URL(redirectUri);
    return url.host || redirectUri;
  } catch {
    return redirectUri;
  }
}
