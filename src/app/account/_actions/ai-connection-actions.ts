"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AiConnectionService } from "@/modules/ai-access/application/ai-connections";
import { PrismaAiConnectionStore } from "@/modules/ai-access/infrastructure/prisma-ai-connection-store";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";

export type AiConnectionActionState = { status: "idle" | "error" | "success"; message: string };

export async function disconnectAiAppAction(_state: AiConnectionActionState, formData: FormData): Promise<AiConnectionActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const clientId = z.string().min(1).max(500).safeParse(formData.get("clientId"));
  if (!clientId.success) return { status: "error", message: "끊을 앱을 확인해 주세요." };
  const removed = await new AiConnectionService(new PrismaAiConnectionStore()).disconnect(actor.id, clientId.data);
  revalidatePath("/account");
  return removed ? { status: "success", message: "연결을 끊었습니다." } : { status: "error", message: "이미 끊긴 연결입니다." };
}
