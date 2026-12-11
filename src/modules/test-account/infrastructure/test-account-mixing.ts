import type { Prisma } from "@/generated/prisma/client";

type UserClient = Pick<Prisma.TransactionClient, "user">;

/**
 * 임시 학생 계정과 실제 계정이 한 팀에 섞이지 않게 한다. 들어가는 사람들과 팀 주인(프로젝트 등록자,
 * 학생팀 팀장)이 모두 임시 계정이거나 모두 실제 계정이어야 한다.
 */
export async function mixesTestAndRealAccounts(client: UserClient, ownerId: string, joinerIds: readonly string[]): Promise<boolean> {
  const rows = await client.user.findMany({ where: { id: { in: [ownerId, ...joinerIds] } }, select: { isTestAccount: true } });
  return new Set(rows.map(({ isTestAccount }) => isTestAccount)).size > 1;
}
