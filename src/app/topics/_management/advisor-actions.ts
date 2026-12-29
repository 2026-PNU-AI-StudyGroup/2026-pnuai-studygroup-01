"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { AdvisorAdminService, AdvisorOperationError } from "@/modules/advisor/application/manage-advisors";
import { PrismaAdvisorAdminRepository } from "@/modules/advisor/infrastructure/prisma-advisor-admin-repository";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { userIdSchema } from "@/modules/identity/domain/user-id";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type AdvisorActionState = { status: "idle" | "error" | "success"; message: string; inviteLink?: string };

function service() {
  return new AdvisorAdminService(new PrismaAdvisorAdminRepository(prisma));
}

function inviteLink(token: string) {
  return `/advisor-access/${token}`;
}

const registerSchema = z.object({ programId: z.string().uuid(), name: z.string().trim().min(1).max(100), email: z.string().email() });

export async function registerAdvisorAction(_state: AdvisorActionState, formData: FormData): Promise<AdvisorActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "외부 심사위원 이름과 이메일을 확인해 주세요." };
  try {
    const result = await service().invite(actor, {
      programId: parsed.data.programId,
      name: parsed.data.name,
      email: parsed.data.email,
    });
    revalidatePath(programManagementHref(parsed.data.programId, "advisors"));
    return {
      status: "success",
      // 다른 프로그램에서 쓰던 계정이면 폼에 적은 이름 대신 그 계정 이름이 그대로 쓰인다.
      // 말없이 넘어가면 운영자는 이름이 잘못 들어간 줄 안다.
      message: result.reusedAccount
        ? "기존 계정 이름으로 초대했습니다. 링크를 복사해 전달하세요."
        : "초대했습니다. 링크를 복사해 전달하세요.",
      inviteLink: inviteLink(result.inviteToken),
    };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { status: "error", message: error.message };
    throw error;
  }
}

const targetSchema = z.object({ programId: z.string().uuid(), userId: userIdSchema });

export async function reissueAdvisorTokenAction(_state: AdvisorActionState, formData: FormData): Promise<AdvisorActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = targetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "재발급할 외부 심사위원을 확인해 주세요." };
  try {
    const token = await service().reissueToken(actor, parsed.data);
    revalidatePath(programManagementHref(parsed.data.programId, "advisors"));
    return { status: "success", message: "초대 링크를 재발급했습니다.", inviteLink: inviteLink(token) };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { status: "error", message: error.message };
    throw error;
  }
}

export async function reinviteAdvisorAction(_state: AdvisorActionState, formData: FormData): Promise<AdvisorActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = targetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "다시 초대할 외부 심사위원을 확인해 주세요." };
  try {
    const token = await service().reinvite(actor, parsed.data);
    revalidatePath(programManagementHref(parsed.data.programId, "advisors"));
    return {
      status: "success",
      // 회수가 팀 배정을 지웠고 초대만으로는 돌아오지 않는다. 말없이 넘어가면 운영자는
      // 예전 담당 팀이 그대로 붙어 있는 줄 안다.
      message: "다시 초대했습니다. 담당 팀을 다시 저장해 주세요.",
      inviteLink: inviteLink(token),
    };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { status: "error", message: error.message };
    throw error;
  }
}

export async function suspendAdvisorAction(_state: AdvisorActionState, formData: FormData): Promise<AdvisorActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = targetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "심사를 멈출 외부 심사위원을 확인해 주세요." };
  try {
    await service().suspend(actor, parsed.data);
    revalidatePath(programManagementHref(parsed.data.programId, "advisors"));
    return {
      status: "success",
      message: "심사를 일시 중지했습니다.",
    };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { status: "error", message: error.message };
    throw error;
  }
}

export async function resumeAdvisorAction(_state: AdvisorActionState, formData: FormData): Promise<AdvisorActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = targetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "다시 열 외부 심사위원을 확인해 주세요." };
  try {
    await service().resume(actor, parsed.data);
    revalidatePath(programManagementHref(parsed.data.programId, "advisors"));
    return { status: "success", message: "심사를 다시 열었습니다." };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { status: "error", message: error.message };
    throw error;
  }
}

export async function revokeAdvisorTokenAction(_state: AdvisorActionState, formData: FormData): Promise<AdvisorActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = targetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "회수할 외부 심사위원을 확인해 주세요." };
  try {
    await service().revoke(actor, parsed.data);
    revalidatePath(programManagementHref(parsed.data.programId, "advisors"));
    return { status: "success", message: "초대를 회수하고 담당 팀을 해제했습니다." };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { status: "error", message: error.message };
    throw error;
  }
}
