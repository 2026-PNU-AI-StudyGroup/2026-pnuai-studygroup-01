import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AppShell } from "@/app/_components/app-shell";
import { hasJudgingProjects } from "@/modules/advisor/infrastructure/prisma-advisor-landing-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

export default async function AdvisorLayout({ children }: { children: ReactNode }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  // 외부 심사위원과 심사위원으로 지정된 교수, 관리자가 쓴다.
  if (actor.role !== "ADVISOR" && actor.role !== "ADMIN" && !(await hasJudgingProjects(prisma, actor.id))) redirect("/topics");
  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/advisor">
      {children}
    </AppShell>
  );
}
