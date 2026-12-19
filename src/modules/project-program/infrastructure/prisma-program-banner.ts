import { Prisma, type PrismaClient } from "@/generated/prisma/client";

/**
 * 프로그램 배너를 붙이거나 바꾸거나(fileId) 지운다(null). 예전 파일은 DB 방아쇠가 지운다.
 * 붙일 파일은 올린 관리자 것이고 이 프로그램 배너 경로 아래여야 한다. 다른 프로그램 파일을 옮겨 붙이지 못하게 한다.
 */
export function setProgramBanner(client: PrismaClient, programId: string, input: { fileId: string | null; ownerId: string }): Promise<boolean> {
  return client.$transaction(async (transaction) => {
    if (input.fileId) {
      const attached = await transaction.$executeRaw(Prisma.sql`
        UPDATE "stored_file"
        SET "status" = 'ATTACHED'
        WHERE "id" = ${input.fileId}
          AND "ownerId" = ${input.ownerId}
          AND "purpose" = 'PROGRAM_BANNER'
          AND "consumer" = 'PROGRAM_BANNER'
          AND "status" = 'READY'
          AND "objectKey" LIKE ${`programs/${programId}/banners/${input.ownerId}/files/%`}
      `);
      if (attached !== 1) return false;
    }
    const updated = await transaction.projectProgram.updateMany({
      where: { id: programId },
      data: { bannerFileId: input.fileId },
    });
    // 파일만 붙고 프로그램이 없으면 던져서 ATTACHED 를 되돌린다.
    if (updated.count !== 1) throw new BannerNotAppliedError();
    return true;
  }).catch((error: unknown) => {
    if (error instanceof BannerNotAppliedError) return false;
    throw error;
  });
}

class BannerNotAppliedError extends Error {}
