import { randomUUID } from "node:crypto";

import type { PrismaClient } from "@/generated/prisma/client";
import type { TestAccountRepository, TestAccountSummary } from "@/modules/test-account/application/manage-test-accounts";

/** 실제 메일이 가지 않는 주소. .invalid 는 어디로도 배달되지 않는 예약 도메인이다. */
export function testAccountEmail(id: string) {
  return `test-${id}@test.invalid`;
}

export class PrismaTestAccountRepository implements TestAccountRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<TestAccountSummary[]> {
    const users = await this.prisma.user.findMany({
      where: { isTestAccount: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        accountStatus: true,
        createdAt: true,
        testAccountTokens: { orderBy: { createdAt: "desc" }, take: 1, select: { expiresAt: true, revokedAt: true } },
      },
    });
    return users.map(({ testAccountTokens, ...user }) => ({ ...user, latestLink: testAccountTokens[0] ?? null }));
  }

  async create(input: { name: string; actorId: string; now: Date }) {
    const id = randomUUID();
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.create({
        data: {
          id,
          name: input.name,
          email: testAccountEmail(id),
          emailVerified: false,
          role: "STUDENT",
          isTestAccount: true,
          // 개인정보가 없는 임시 학생 계정이라 첫 로그인 동의와 학번 입력을 건너뛴다.
          privacyConsentAt: input.now,
          onboardingRequired: false,
        },
      });
      await transaction.auditLog.create({ data: { actorId: input.actorId, action: "TEST_ACCOUNT_CREATED", targetType: "USER", targetId: id, metadata: { name: input.name } } });
    });
    return id;
  }

  async issueLink(input: { userId: string; tokenHash: string; expiresAt: Date; actorId: string; now: Date }) {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findFirst({ where: { id: input.userId, isTestAccount: true }, select: { id: true } });
      if (!user) return "NOT_FOUND" as const;
      await transaction.testAccountToken.updateMany({ where: { userId: input.userId, revokedAt: null }, data: { revokedAt: input.now } });
      await transaction.testAccountToken.create({ data: { userId: input.userId, tokenHash: input.tokenHash, expiresAt: input.expiresAt, createdById: input.actorId } });
      await transaction.auditLog.create({ data: { actorId: input.actorId, action: "TEST_ACCOUNT_LINK_ISSUED", targetType: "USER", targetId: input.userId, metadata: { expiresAt: input.expiresAt.toISOString() } } });
      return "ISSUED" as const;
    });
  }

  async revokeLinks(input: { userId: string; actorId: string; now: Date }) {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findFirst({ where: { id: input.userId, isTestAccount: true }, select: { id: true } });
      if (!user) return "NOT_FOUND" as const;
      await transaction.testAccountToken.updateMany({ where: { userId: input.userId, revokedAt: null }, data: { revokedAt: input.now } });
      // 링크로 이미 들어와 있는 세션도 끊는다. 회수했는데 열린 화면이 계속 쓰이면 회수가 아니다.
      await transaction.session.deleteMany({ where: { userId: input.userId } });
      await transaction.auditLog.create({ data: { actorId: input.actorId, action: "TEST_ACCOUNT_LINK_REVOKED", targetType: "USER", targetId: input.userId, metadata: {} } });
      return "REVOKED" as const;
    });
  }
}
