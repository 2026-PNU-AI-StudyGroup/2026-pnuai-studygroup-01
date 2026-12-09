import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";

// oauthProviderClient 는 주소에 서명된 OAuth 요청이 있을 때만 로그인과 허용 요청에 그것을 실어 보낸다.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
