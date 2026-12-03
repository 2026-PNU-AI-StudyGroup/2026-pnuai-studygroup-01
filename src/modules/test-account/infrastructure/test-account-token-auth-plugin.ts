import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";

import { hashAdvisorToken } from "@/modules/advisor/domain/advisor-access-token";
import { canSignInWithTestToken } from "@/modules/test-account/application/manage-test-accounts";
import { prisma } from "@/shared/infrastructure/database/prisma";

// 관리자가 만든 임시 학생 계정에 링크로 세션을 여는 better-auth 플러그인. 자문위원 링크 로그인과 같은 꼴이다.
export function testAccountTokenAuth(): BetterAuthPlugin {
  return {
    id: "test-account-token-auth",
    endpoints: {
      testAccountSignIn: createAuthEndpoint(
        "/test-account-token/sign-in",
        { method: "POST", body: z.object({ token: z.string().min(20) }) },
        async (ctx) => {
          const record = await prisma.testAccountToken.findUnique({
            where: { tokenHash: hashAdvisorToken(ctx.body.token) },
            select: { expiresAt: true, revokedAt: true, user: { select: { id: true, role: true, accountStatus: true, isTestAccount: true } } },
          });
          if (!record || !canSignInWithTestToken(record)) throw new APIError("UNAUTHORIZED", { status: "invalid" });
          // createSession 은 databaseHooks.session.create.before(accountStatus 검사)를 그대로 탄다.
          const session = await ctx.context.internalAdapter.createSession(record.user.id);
          if (!session) throw new APIError("UNAUTHORIZED", { status: "invalid" });
          const user = await ctx.context.internalAdapter.findUserById(record.user.id);
          if (!user) throw new APIError("UNAUTHORIZED", { status: "invalid" });
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ status: "ok" });
        },
      ),
    },
  };
}
