"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { submitProgramApplication } from "@/modules/program-application/infrastructure/prisma-program-applications";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function submitProgramApplicationAction(programId: string, uploadId: string): Promise<{ ok: boolean; message: string }> {
  const actor = await getCurrentActor();
  const ids = z.tuple([z.string().uuid(), z.string().uuid()]).safeParse([programId, uploadId]);
  if (!actor || !ids.success) return { ok: false, message: "신청서를 제출하지 못했습니다." };
  const submitted = await submitProgramApplication(prisma, actor, programId, uploadId, new Date());
  if (!submitted) return { ok: false, message: "신청서를 제출하지 못했습니다. 마감되었거나 받지 않는 프로그램입니다." };
  revalidatePath("/topics");
  return { ok: true, message: "신청서를 제출했습니다." };
}
