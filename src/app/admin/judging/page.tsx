import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { findJudgingRubricId } from "@/modules/advisor/infrastructure/prisma-judging-board-query";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("심사 취합");
}

export default async function JudgingIndexPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") redirect("/topics");
  const rubricId = await findJudgingRubricId(prisma, new Date());
  if (rubricId) redirect(`/admin/judging/${rubricId}`);
  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/admin/judging">
      <ExplorerLayout>
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"진행 중인 심사가 없습니다."}</UiText></p>
      </ExplorerLayout>
    </AppShell>
  );
}
