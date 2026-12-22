"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ProgramActionState } from "@/app/topics/_management/program-actions";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { parseApplicationDefinition, validateDefinition, type ApplicationDefinition } from "@/modules/program-application/domain/application-definition";
import { loadApplicationSetup, saveApplicationSetup } from "@/modules/program-application/infrastructure/prisma-application-admin";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { koreanLocalDateTime } from "@/modules/topic/ui/create-topic-input";
import { prisma } from "@/shared/infrastructure/database/prisma";

const teamSize = z.union([z.literal(""), z.coerce.number().int().min(1).max(20)]).transform((value) => value === "" ? null : value);

const setupSchema = z.object({
  programId: z.string().uuid(),
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  endsAt: z.union([z.literal(""), koreanLocalDateTime]).transform((value) => value === "" ? null : value),
  mode: z.enum(["INDIVIDUAL", "TEAM", "BOTH"]),
  teamMin: teamSize,
  teamMax: teamSize,
  definition: z.string().max(200_000),
});

export async function saveApplicationSetupAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const actor = await getCurrentActor();
  if (actor?.role !== "ADMIN") return { status: "error", message: "관리자만 바꿀 수 있습니다." };
  const input = setupSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  const { teamMin, teamMax } = input.data;
  if (teamMin !== null && teamMax !== null && teamMin > teamMax) return { status: "error", message: "최소 인원이 최대 인원보다 많습니다." };
  let raw: unknown;
  try {
    raw = JSON.parse(input.data.definition);
  } catch {
    return { status: "error", message: "설정 값을 확인해 주세요." };
  }
  const definition = parseApplicationDefinition(raw);
  const errors = validateDefinition(definition);
  if (errors.length) return { status: "error", message: errors[0] };
  if (input.data.enabled && definition.fields.length === 0) return { status: "error", message: "신청 항목을 하나 이상 넣어야 켤 수 있습니다." };
  const saved = await saveApplicationSetup(prisma, input.data.programId, {
    enabled: input.data.enabled,
    endsAt: input.data.endsAt,
    mode: input.data.mode,
    teamMin,
    teamMax,
    definition,
  });
  if (!saved) return { status: "error", message: "저장하지 못했습니다." };
  revalidatePath("/topics");
  revalidatePath(programManagementHref(input.data.programId, "applications"));
  return { status: "success", message: "신청서 설정을 저장했습니다." };
}

/** 다른 프로그램의 신청 항목을 가져온다. 저장은 관리자가 화면에서 한다. */
export async function loadProgramApplicationDefinitionAction(programId: string): Promise<ApplicationDefinition | null> {
  const actor = await getCurrentActor();
  if (actor?.role !== "ADMIN" || !z.string().uuid().safeParse(programId).success) return null;
  return (await loadApplicationSetup(prisma, programId))?.definition ?? null;
}
