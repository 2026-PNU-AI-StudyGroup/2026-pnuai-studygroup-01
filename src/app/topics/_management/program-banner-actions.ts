"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ProgramActionState } from "@/app/topics/_management/program-actions";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { setProgramBanner } from "@/modules/project-program/infrastructure/prisma-program-banner";
import { prisma } from "@/shared/infrastructure/database/prisma";

const bannerSchema = z.object({
  programId: z.string().uuid(),
  bannerUploadId: z.union([z.literal(""), z.string().uuid()]).optional(),
  remove: z.literal("true").optional(),
});

export async function saveProgramBannerAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const actor = await getCurrentOperationalActor();
  if (actor?.role !== "ADMIN") return { status: "error", message: "관리자만 바꿀 수 있습니다." };
  const input = bannerSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { status: "error", message: "배너 값을 확인해 주세요." };
  const { programId, bannerUploadId, remove } = input.data;
  if (!remove && !bannerUploadId) return { status: "error", message: "배너 이미지를 골라 주세요." };
  const saved = await setProgramBanner(prisma, programId, { fileId: remove ? null : bannerUploadId || null, ownerId: actor.id });
  if (!saved) return { status: "error", message: "저장하지 못했습니다. 이미지를 다시 올려 주세요." };
  revalidatePath("/programs");
  revalidatePath("/topics");
  return { status: "success", message: remove ? "배너를 삭제했습니다." : "배너를 저장했습니다." };
}
