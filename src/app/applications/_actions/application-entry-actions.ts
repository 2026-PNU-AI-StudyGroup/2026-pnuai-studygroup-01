"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { readAnswers, readPersonal } from "@/app/applications/_lib/answer-form-data";
import type { EntryActionState } from "@/app/applications/_lib/entry-action-state";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import {
  cancelApplication,
  inviteMember,
  loadEntryView,
  removeMember,
  respondInvite,
  saveMyPart,
  saveTeamAnswers,
  signApplication,
  startApplication,
  type EntryResult,
} from "@/modules/program-application/infrastructure/prisma-application-entries";
import { prisma } from "@/shared/infrastructure/database/prisma";

const id = z.string().uuid();

/** 그린 서명(data URL)을 바이트로. PNG 가 아니면 빈 값(서버가 다시 거른다). */
function signatureBytes(dataUrl: string): Uint8Array {
  const prefix = "data:image/png;base64,";
  if (!dataUrl.startsWith(prefix)) return new Uint8Array();
  return Uint8Array.from(Buffer.from(dataUrl.slice(prefix.length), "base64"));
}
const STUDENT_ONLY = "학생 계정으로 신청할 수 있습니다.";
const INVALID = "입력 값을 확인해 주세요.";

function done(result: EntryResult, programId: string, success: string): EntryActionState {
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(`/applications/${programId}`);
  revalidatePath("/topics");
  return { status: "success", message: success };
}

async function student() {
  const actor = await getCurrentActor();
  return actor?.role === "STUDENT" ? actor : null;
}

async function entryDefinition(actorId: string, entryId: string) {
  const view = await loadEntryView(prisma, { userId: actorId, isAdmin: false }, entryId);
  return view;
}

export async function startApplicationAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const programId = id.safeParse(formData.get("programId"));
  const kind = z.enum(["INDIVIDUAL", "TEAM"]).safeParse(formData.get("kind"));
  if (!programId.success || !kind.success) return { status: "error", message: INVALID };
  return done(await startApplication(prisma, actor, programId.data, kind.data), programId.data, "신청서를 만들었습니다.");
}

export async function saveTeamAnswersAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  if (!entryId.success) return { status: "error", message: INVALID };
  const view = await entryDefinition(actor.id, entryId.data);
  if (!view) return { status: "error", message: INVALID };
  const answers = readAnswers(formData, view.definition.fields.filter(({ scope }) => scope === "TEAM"));
  return done(await saveTeamAnswers(prisma, actor, entryId.data, answers), view.programId, "저장했습니다.");
}

export async function saveMyPartAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  if (!entryId.success) return { status: "error", message: INVALID };
  const view = await entryDefinition(actor.id, entryId.data);
  if (!view) return { status: "error", message: INVALID };
  const answers = readAnswers(formData, view.definition.fields.filter(({ scope }) => scope === "PERSON"));
  return done(await saveMyPart(prisma, actor, entryId.data, { personal: readPersonal(formData), answers }), view.programId, "저장했습니다.");
}

export async function inviteMemberAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  const programId = id.safeParse(formData.get("programId"));
  const email = z.string().trim().min(3).max(200).safeParse(formData.get("email"));
  if (!entryId.success || !programId.success || !email.success) return { status: "error", message: INVALID };
  return done(await inviteMember(prisma, actor, entryId.data, email.data), programId.data, "초대했습니다.");
}

export async function removeMemberAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  const programId = id.safeParse(formData.get("programId"));
  const userId = z.string().min(1).max(100).safeParse(formData.get("userId"));
  if (!entryId.success || !programId.success || !userId.success) return { status: "error", message: INVALID };
  return done(await removeMember(prisma, actor, entryId.data, userId.data), programId.data, "명단에서 뺐습니다.");
}

export async function respondInviteAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  const programId = id.safeParse(formData.get("programId"));
  const intent = z.enum(["ACCEPT", "DECLINE"]).safeParse(formData.get("intent"));
  if (!entryId.success || !programId.success || !intent.success) return { status: "error", message: INVALID };
  const accept = intent.data === "ACCEPT";
  return done(await respondInvite(prisma, actor, entryId.data, accept), programId.data, accept ? "수락했습니다." : "거절했습니다.");
}

export async function signApplicationAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  const signature = z.string().max(400_000).safeParse(formData.get("signature"));
  const fingerprint = z.string().length(64).safeParse(formData.get("fingerprint"));
  if (!entryId.success || !signature.success || !fingerprint.success) return { status: "error", message: INVALID };
  const view = await entryDefinition(actor.id, entryId.data);
  if (!view) return { status: "error", message: INVALID };
  const consents = Object.fromEntries(view.definition.consents.map(({ id: consentId }) => [consentId, formData.get(`c:${consentId}`) === "AGREE"]));
  return done(
    await signApplication(prisma, actor, entryId.data, { consents, signaturePng: signatureBytes(signature.data), fingerprint: fingerprint.data }),
    view.programId,
    "서명했습니다.",
  );
}

export async function cancelApplicationAction(_state: EntryActionState, formData: FormData): Promise<EntryActionState> {
  const actor = await student();
  if (!actor) return { status: "error", message: STUDENT_ONLY };
  const entryId = id.safeParse(formData.get("entryId"));
  const programId = id.safeParse(formData.get("programId"));
  if (!entryId.success || !programId.success) return { status: "error", message: INVALID };
  return done(await cancelApplication(prisma, actor, entryId.data), programId.data, "신청을 취소했습니다.");
}
