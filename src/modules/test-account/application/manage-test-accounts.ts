import type { CurrentActor } from "@/modules/identity/domain/current-actor";
// 토큰 생성, 해시, 유효 판정은 자문위원 링크와 같은 방식이다.
import { generateAdvisorToken, isTokenUsable } from "@/modules/advisor/domain/advisor-access-token";

export const TEST_ACCOUNT_LINK_TTL_DAYS = 7;
export const TEST_ACCOUNT_NAME_MAX = 40;

export class TestAccountError extends Error {}

export type TestAccountSummary = {
  id: string;
  name: string;
  accountStatus: string;
  createdAt: Date;
  /** 가장 최근 링크. 없으면 아직 발급 전. */
  latestLink: { expiresAt: Date; revokedAt: Date | null } | null;
};

export interface TestAccountRepository {
  list(): Promise<TestAccountSummary[]>;
  create(input: { name: string; actorId: string; now: Date }): Promise<string>;
  /** 살아 있는 이전 링크를 회수하고 새 링크를 남긴다. 임시 학생 계정이 아니면 NOT_FOUND. */
  issueLink(input: { userId: string; tokenHash: string; expiresAt: Date; actorId: string; now: Date }): Promise<"ISSUED" | "NOT_FOUND">;
  revokeLinks(input: { userId: string; actorId: string; now: Date }): Promise<"REVOKED" | "NOT_FOUND">;
}

/** 링크 로그인을 허용할지. 토큰과 계정 둘 다 본다. */
export function canSignInWithTestToken(
  record: { expiresAt: Date; revokedAt: Date | null; user: { role: string; accountStatus: string; isTestAccount: boolean } } | null,
  now = new Date(),
): boolean {
  return record !== null
    && isTokenUsable(record, now)
    && record.user.isTestAccount
    && record.user.role === "STUDENT"
    && record.user.accountStatus === "ACTIVE";
}

export class TestAccountService {
  constructor(
    private readonly repository: TestAccountRepository,
    private readonly generateToken: () => { token: string; tokenHash: string } = generateAdvisorToken,
  ) {}

  private assertAdmin(actor: CurrentActor) {
    if (actor.role !== "ADMIN") throw new TestAccountError("관리자만 임시 학생 계정을 관리할 수 있습니다.");
  }

  async list(actor: CurrentActor) {
    this.assertAdmin(actor);
    return this.repository.list();
  }

  async create(actor: CurrentActor, rawName: string, now = new Date()) {
    this.assertAdmin(actor);
    const name = rawName.trim();
    if (!name || name.length > TEST_ACCOUNT_NAME_MAX) throw new TestAccountError(`이름은 1자 이상 ${TEST_ACCOUNT_NAME_MAX}자 이하로 적어 주세요.`);
    return this.repository.create({ name, actorId: actor.id, now });
  }

  /** 새 로그인 링크의 토큰 원문. 화면에 한 번만 보이고 저장하지 않는다. */
  async issueLink(actor: CurrentActor, userId: string, now = new Date()) {
    this.assertAdmin(actor);
    const { token, tokenHash } = this.generateToken();
    const expiresAt = new Date(now.getTime() + TEST_ACCOUNT_LINK_TTL_DAYS * 24 * 60 * 60 * 1000);
    const result = await this.repository.issueLink({ userId, tokenHash, expiresAt, actorId: actor.id, now });
    if (result === "NOT_FOUND") throw new TestAccountError("임시 학생 계정을 찾지 못했습니다.");
    return { token, expiresAt };
  }

  async revokeLinks(actor: CurrentActor, userId: string, now = new Date()) {
    this.assertAdmin(actor);
    if (await this.repository.revokeLinks({ userId, actorId: actor.id, now }) === "NOT_FOUND") throw new TestAccountError("임시 학생 계정을 찾지 못했습니다.");
  }
}
