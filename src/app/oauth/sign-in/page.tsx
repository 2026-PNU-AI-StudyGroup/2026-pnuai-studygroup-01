import { isDevelopmentMockAuthEnabled } from "@/modules/identity/infrastructure/development-mock-auth";

import { OAuthSignInCard } from "./_components/oauth-sign-in-card";

// AI 도구(Codex, Claude)가 연결할 때 여는 로그인 화면. 주소에 서명된 OAuth 요청이 실려 오고,
// 로그인이 끝나면 better-auth 가 허용 화면이나 AI 도구로 이어 보낸다.
export default function OAuthSignInPage() {
  const developmentLogin = isDevelopmentMockAuthEnabled({
    nodeEnv: process.env.NODE_ENV,
    explicitlyEnabled: process.env.ENABLE_DEVELOPMENT_MOCK_AUTH,
  });
  return <OAuthSignInCard developmentLogin={developmentLogin} />;
}
