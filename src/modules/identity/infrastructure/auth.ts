import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { jwt, testUtils } from "better-auth/plugins";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";

import { Prisma } from "@/generated/prisma/client";
import { advisorTokenAuth } from "@/modules/advisor/infrastructure/advisor-token-auth-plugin";
import { testAccountTokenAuth } from "@/modules/test-account/infrastructure/test-account-token-auth-plugin";
import {
  canProvisionInstitutionUser,
  normalizeEmail,
  USER_ROLES,
} from "@/modules/identity/domain/user-role";
import { needsStudentOnboardingAfterRoleChange } from "@/modules/identity/domain/student-onboarding";
import { parseAuthEnvironment } from "@/modules/identity/infrastructure/auth-environment";
import { isDevelopmentMockAuthEnabled } from "@/modules/identity/infrastructure/development-mock-auth";
import { prisma } from "@/shared/infrastructure/database/prisma";

const authEnvironment = parseAuthEnvironment(process.env);
const developmentMockAuthEnabled = isDevelopmentMockAuthEnabled({
  nodeEnv: authEnvironment.NODE_ENV,
  explicitlyEnabled: authEnvironment.ENABLE_DEVELOPMENT_MOCK_AUTH,
});

async function reconcileProfessorRole(userId: string): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        role: true,
        department: true,
        studentNumber: true,
        grade: true,
        phoneNumber: true,
        contactEmail: true,
        onboardingCompletedAt: true,
        isTestAccount: true,
      },
    });
    // 임시 학생 계정은 교수 대상이 아니고 학번도 없다. 재조정하면 가입 정보 입력에 갇힌다.
    if (user?.isTestAccount) return;
    // ADVISOR는 교수 허용목록 대상이 아니므로 재조정에서 제외한다. 제외하지 않으면
    // 자문위원이 토큰 로그인할 때마다 STUDENT로 강등된다.
    if (!user || user.role === "ADMIN" || user.role === "ADVISOR") return;
    const email = normalizeEmail(user.email);
    await transaction.$queryRaw(Prisma.sql`
      SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))::text AS "lock"
    `);
    const professorEntry = await transaction.professorAllowlist.findFirst({
      where: { email, revokedAt: null },
      select: { id: true },
    });
    await transaction.user.updateMany({
      where: { id: userId, role: { not: "ADMIN" } },
      // 교수로 지정되면 학생 온보딩 요구를 해제한다. 이 값이 남아 있으면
      // 이후 관리자가 권한을 회수해 STUDENT로 강등할 때 온보딩 폼에 갇힌다.
      data: professorEntry
        ? { role: "PROFESSOR", onboardingRequired: false }
        : {
          role: "STUDENT",
          onboardingRequired: needsStudentOnboardingAfterRoleChange(user),
        },
    });
  });
}

// AI 도구(Codex, Claude)가 MCP 로 붙을 때 쓰는 보호 자원 주소. 토큰의 aud 가 이 값이다.
export const MCP_RESOURCE = `${authEnvironment.BETTER_AUTH_URL.replace(/\/$/, "")}/api/mcp`;
export const MCP_SCOPES = ["openid", "offline_access", "projects:write"] as const;

// MCP 용 OAuth 제공자. 로그인은 지금 쓰는 부산대 Google 로그인을 그대로 쓴다.
const mcpPlugins = [
  // 세션 JWT 는 쓰지 않는다. 액세스 토큰과 서명 키를 나눠 쓰므로 /token 과 헤더를 끈다.
  jwt({ disableSettingJwtHeader: true }),
  mcp({
    loginPage: "/oauth/sign-in",
    consentPage: "/oauth/consent",
    resource: MCP_RESOURCE,
    scopes: [...MCP_SCOPES],
    // Prisma 는 목록 칸에 null 을 못 쓴다. 자원마다 allowedScopes 를 적어야 저장된다.
    resources: [{ identifier: MCP_RESOURCE, name: "AIPMS MCP", allowedScopes: [...MCP_SCOPES] }],
    // CIMD 를 아직 못 쓰는 AI 도구(일부 Codex, Claude Code 버전)를 위해 동적 등록도 연다.
    // 등록만으로는 아무것도 못 한다. 학생이 로그인하고 허용해야 토큰이 나온다.
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    clientRegistrationDefaultApplicationType: "infer",
    clientRegistrationDefaultScopes: [...MCP_SCOPES],
    // 사람 없이 토큰을 받는 client_credentials 는 쓸 일이 없다. 학생 로그인을 거친 토큰만 낸다.
    grantTypes: ["authorization_code", "refresh_token"],
    // 관리용 엔드포인트(클라이언트, 자원 생성과 수정)는 아무도 못 쓰게 막는다. 기본값은 로그인한 누구나다.
    clientPrivileges: () => false,
    resourcePrivileges: () => false,
  }),
  cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
];

export const auth = betterAuth({
  appName: "PNU AIPMS",
  // jwt 플러그인의 세션 JWT 발급 경로. MCP 액세스 토큰과 서명 키가 같아 열어 두면 위험하다.
  disabledPaths: ["/token"],
  baseURL: authEnvironment.BETTER_AUTH_URL,
  secret: authEnvironment.BETTER_AUTH_SECRET,
  advanced: {
    // 목 인증 개발 배포는 http 터널로도 접근하는데, https baseURL이면 better-auth가
    // 세션 쿠키에 `__Secure-` 접두사를 붙여 브라우저가 http에서 거부한다. 목 인증일 때만
    // Secure 쿠키를 끈다. 실제 운영(목 인증 off)은 https 기준 Secure 쿠키를 유지한다.
    useSecureCookies: !developmentMockAuthEnabled,
  },
  // 목 인증 개발 배포는 http 터널(localhost)로 접근하는데, better-auth는 요청 origin을
  // baseURL과 대조해 로그아웃 등 정식 엔드포인트를 막는다. 목 인증일 때만 localhost origin을
  // 신뢰 목록에 더한다. 실제 운영(목 인증 off)은 기본값(baseURL)만 신뢰한다.
  trustedOrigins: developmentMockAuthEnabled
    ? (request?: Request) => {
        const origins = [authEnvironment.BETTER_AUTH_URL];
        const origin = request?.headers.get("origin");
        if (origin) {
          try {
            const hostname = new URL(origin).hostname;
            if (["localhost", "127.0.0.1", "::1"].includes(hostname)) origins.push(origin);
          } catch {
            // 잘못된 origin 헤더는 무시
          }
        }
        return origins;
      }
    : undefined,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  account: {
    encryptOAuthTokens: true,
  },
  user: {
    additionalFields: {
      role: {
        type: [...USER_ROLES],
        required: true,
        defaultValue: "STUDENT",
        input: false,
      },
      accountStatus: {
        type: ["ACTIVE", "DISABLED", "WITHDRAWN"],
        required: true,
        defaultValue: "ACTIVE",
        input: false,
      },
      department: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      studentNumber: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      grade: {
        type: "number",
        required: false,
        input: false,
        returned: false,
      },
      phoneNumber: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      contactEmail: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      onboardingRequired: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
      },
      onboardingCompletedAt: {
        type: "date",
        required: false,
        input: false,
      },
      isTestAccount: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
      },
    },
  },
  // 목 인증 설정이 남은 운영 빌드는 Google 값 없이도 떠야 한다(환경 검사가 목 인증이면 Google을 요구하지 않는다).
  socialProviders: developmentMockAuthEnabled || !authEnvironment.GOOGLE_CLIENT_ID || !authEnvironment.GOOGLE_CLIENT_SECRET
    ? {}
    : {
        google: {
          clientId: authEnvironment.GOOGLE_CLIENT_ID!,
          clientSecret: authEnvironment.GOOGLE_CLIENT_SECRET!,
          hd: "pusan.ac.kr",
          prompt: "select_account",
        },
      },
  plugins: developmentMockAuthEnabled
    ? [testUtils(), advisorTokenAuth(), testAccountTokenAuth(), ...mcpPlugins]
    : [advisorTokenAuth(), testAccountTokenAuth(), ...mcpPlugins],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!canProvisionInstitutionUser(user.email, user.emailVerified)) {
            return false;
          }

          return {
            data: {
              ...user,
              email: normalizeEmail(user.email),
              role: "STUDENT",
              onboardingRequired: true,
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          await reconcileProfessorRole(session.userId);
          const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { accountStatus: true } });
          if (user?.accountStatus !== "ACTIVE") return false;
        },
      },
    },
  },
});
