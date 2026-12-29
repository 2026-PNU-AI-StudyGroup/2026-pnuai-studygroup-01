"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ProgramActionState } from "@/app/topics/_management/program-actions";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { parseApplicationDefinition, validateDefinition, type ApplicationDefinition } from "@/modules/program-application/domain/application-definition";
import {
  APPLICATION_IMAGE_MAX_BYTES,
  loadApplicationSetup,
  saveApplicationImage,
  saveApplicationQuestions,
  saveApplicationSettings,
  setApplicationOpen,
} from "@/modules/program-application/infrastructure/prisma-application-admin";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { koreanLocalDateTime } from "@/modules/topic/ui/create-topic-input";
import { prisma } from "@/shared/infrastructure/database/prisma";

const ADMIN_ONLY = "관리자만 바꿀 수 있습니다.";
const programId = z.string().uuid();

function refresh(id: string) {
  revalidatePath("/topics");
  revalidatePath(programManagementHref(id, "applications"), "layout");
}

/** 질문 탭 저장: 제목·설명, 질문, 동의 항목. */
export async function saveApplicationQuestionsAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const actor = await getCurrentOperationalActor();
  if (actor?.role !== "ADMIN") return { status: "error", message: ADMIN_ONLY };
  const id = programId.safeParse(formData.get("programId"));
  const raw = z.string().max(400_000).safeParse(formData.get("definition"));
  if (!id.success || !raw.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.data);
  } catch {
    return { status: "error", message: "설정 값을 확인해 주세요." };
  }
  const definition = parseApplicationDefinition(parsed);
  const errors = validateDefinition(definition);
  if (errors.length) return { status: "error", message: errors[0] };
  if (!await saveApplicationQuestions(prisma, id.data, definition)) return { status: "error", message: "저장하지 못했습니다." };
  refresh(id.data);
  return { status: "success", message: "저장했습니다." };
}

const teamSize = z.union([z.literal(""), z.coerce.number().int().min(1).max(20)]).transform((value) => value === "" ? null : value);
const settingsSchema = z.object({
  programId,
  endsAt: z.union([z.literal(""), koreanLocalDateTime]).transform((value) => value === "" ? null : value),
  mode: z.enum(["INDIVIDUAL", "TEAM", "BOTH"]),
  teamMin: teamSize,
  teamMax: teamSize,
  confirmationMessage: z.string().trim().max(500).transform((value) => value || null),
  recipient: z.string().trim().max(100).transform((value) => value || null),
});

/** 설정 탭 저장. */
export async function saveApplicationSettingsAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const actor = await getCurrentOperationalActor();
  if (actor?.role !== "ADMIN") return { status: "error", message: ADMIN_ONLY };
  const input = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  const { teamMin, teamMax } = input.data;
  if (teamMin !== null && teamMax !== null && teamMin > teamMax) return { status: "error", message: "최소 인원이 최대 인원보다 많습니다." };
  if (!await saveApplicationSettings(prisma, input.data.programId, input.data)) return { status: "error", message: "저장하지 못했습니다." };
  refresh(input.data.programId);
  return { status: "success", message: "저장했습니다." };
}

/** 응답 받기 스위치. 구글 폼처럼 누르면 바로 바뀐다. */
export async function setApplicationOpenAction(id: string, enabled: boolean): Promise<{ ok: boolean; message: string }> {
  const actor = await getCurrentOperationalActor();
  if (actor?.role !== "ADMIN") return { ok: false, message: ADMIN_ONLY };
  if (!programId.safeParse(id).success) return { ok: false, message: "설정 값을 확인해 주세요." };
  const result = await setApplicationOpen(prisma, id, enabled);
  if (result === "no-questions") return { ok: false, message: "질문을 하나 이상 저장해야 응답을 받을 수 있습니다." };
  if (result === "not-found") return { ok: false, message: "저장하지 못했습니다." };
  refresh(id);
  return { ok: true, message: enabled ? "응답을 받습니다." : "응답을 받지 않습니다." };
}

/** 질문·이미지 블록에 넣을 이미지 올리기. PNG, JPEG, WEBP 2MB 까지. */
export async function uploadApplicationImageAction(formData: FormData): Promise<{ ok: true; imageId: string } | { ok: false; message: string }> {
  const actor = await getCurrentOperationalActor();
  if (actor?.role !== "ADMIN") return { ok: false, message: ADMIN_ONLY };
  const id = programId.safeParse(formData.get("programId"));
  const file = formData.get("file");
  if (!id.success || !(file instanceof File)) return { ok: false, message: "이미지를 골라 주세요." };
  if (file.size > APPLICATION_IMAGE_MAX_BYTES) return { ok: false, message: "이미지는 2MB 까지 올릴 수 있습니다." };
  const imageId = await saveApplicationImage(prisma, id.data, actor.id, new Uint8Array(await file.arrayBuffer()));
  return imageId ? { ok: true, imageId } : { ok: false, message: "PNG, JPEG, WEBP 이미지만 올릴 수 있습니다." };
}

/** 다른 프로그램의 질문을 가져온다. 저장은 관리자가 화면에서 한다. */
export async function loadProgramApplicationDefinitionAction(id: string): Promise<ApplicationDefinition | null> {
  const actor = await getCurrentActor();
  if (actor?.role !== "ADMIN" || !programId.safeParse(id).success) return null;
  return (await loadApplicationSetup(prisma, id))?.definition ?? null;
}
