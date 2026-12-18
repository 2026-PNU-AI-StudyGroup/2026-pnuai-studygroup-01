import { redirect } from "next/navigation";

import { findJudgeSheetPath } from "@/modules/advisor/infrastructure/prisma-advisor-landing-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

/** 메뉴 "심사"의 도착점. 가장 가까운 채점 시트로 보내고, 채점표가 없으면 팀 목록으로 보낸다. */
export default async function JudgeSheetEntryPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  redirect(await findJudgeSheetPath(prisma, actor.id, new Date()) ?? "/advisor");
}
