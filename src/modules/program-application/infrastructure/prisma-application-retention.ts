import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { invalidateSignatures } from "@/modules/program-application/infrastructure/prisma-application-entries";

/** 처리방침: 참가 신청서는 사업(프로그램) 종료 후 1년 보관. */
export const APPLICATION_RETENTION_DAYS = 365;

/**
 * 탈퇴할 때 신청서를 정리한다. 낸 신청서는 서명까지 그대로 둔다(1년 보관).
 * 내지 않은 신청서 중 대표인 것은 지운다(연락처 같은 인적 사항이 남지 않게). 팀원으로 들어가 있던 것에서는 빠진다.
 * 명단이 바뀌었으니 남은 서명은 다시 받는다.
 */
export async function withdrawFromApplications(transaction: Prisma.TransactionClient, userId: string): Promise<void> {
  const unfinished = { status: { in: ["DRAFT", "AWAITING_SIGNATURES"] as Array<"DRAFT" | "AWAITING_SIGNATURES"> } };
  await transaction.programApplicationEntry.deleteMany({ where: { leaderId: userId, status: { not: "SUBMITTED" } } });
  const memberships = await transaction.programApplicationMember.findMany({
    where: { userId, role: "MEMBER", invite: "ACCEPTED", entry: unfinished },
    select: { id: true, entryId: true, entry: { select: { status: true } } },
  });
  for (const membership of memberships) {
    await transaction.programApplicationMember.delete({ where: { id: membership.id } });
    if (membership.entry.status !== "DRAFT") await invalidateSignatures(transaction, membership.entryId);
  }
  // 받기만 한 초대, 거절한 초대, 취소된 신청서에 남은 자리도 지운다.
  await transaction.programApplicationMember.deleteMany({ where: { userId, role: "MEMBER", entry: { status: { not: "SUBMITTED" } } } });
}

/** 프로그램이 끝나고 보관 기간이 지난 신청서를 서명 그림까지 지운다. 매일 도는 마감 작업이 부른다. */
export async function purgeExpiredApplications(client: PrismaClient, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - APPLICATION_RETENTION_DAYS * 86_400_000);
  const deleted = await client.programApplicationEntry.deleteMany({ where: { program: { endsAt: { lt: cutoff } } } });
  return deleted.count;
}
