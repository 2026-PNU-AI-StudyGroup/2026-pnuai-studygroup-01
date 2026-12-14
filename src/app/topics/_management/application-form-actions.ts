"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ProgramActionState } from "@/app/topics/_management/program-actions";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { updateApplicationFormSettings } from "@/modules/program-application/infrastructure/prisma-program-applications";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { koreanLocalDateTime } from "@/modules/topic/ui/create-topic-input";
import { prisma } from "@/shared/infrastructure/database/prisma";

const settingsSchema = z.object({
  programId: z.string().uuid(),
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  endsAt: z.union([z.literal(""), koreanLocalDateTime]).transform((value) => value === "" ? null : value),
  templateUploadId: z.union([z.literal(""), z.string().uuid()]).optional(),
});

export async function saveApplicationFormSettingsAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const actor = await getCurrentActor();
  if (actor?.role !== "ADMIN") return { status: "error", message: "관리자만 바꿀 수 있습니다." };
  const input = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  const saved = await updateApplicationFormSettings(prisma, input.data.programId, {
    enabled: input.data.enabled,
    endsAt: input.data.endsAt,
    templateFileId: input.data.templateUploadId || undefined,
    ownerId: actor.id,
  });
  if (!saved) return { status: "error", message: "저장하지 못했습니다. 양식 파일을 다시 올려 주세요." };
  revalidatePath("/topics");
  revalidatePath(programManagementHref(input.data.programId, "applications"));
  return { status: "success", message: "신청서 설정을 저장했습니다." };
}
