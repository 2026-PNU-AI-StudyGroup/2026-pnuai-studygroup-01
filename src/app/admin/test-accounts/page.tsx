import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminSidebar } from "@/app/_components/admin-sidebar";
import { AdminWorkspace, adminHeadRow, adminRow } from "@/app/_components/admin-workspace";
import { AppShell } from "@/app/_components/app-shell";
import { CreateTestAccountForm, TestAccountLinkControls } from "@/app/admin/test-accounts/_components/test-account-forms";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { cardClass, CardHead, Pill } from "@/modules/project-program/ui/work-screen";
import { TestAccountService } from "@/modules/test-account/application/manage-test-accounts";
import { PrismaTestAccountRepository } from "@/modules/test-account/infrastructure/prisma-test-account-repository";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("임시 학생 계정");
}

// 이름, 링크 상태, 만든 날, 링크 단추. 좁으면 앞 칸 아래로 흐른다.
const listColumns = "@min-[48rem]:grid-cols-[minmax(0,1fr)_9rem_7rem_minmax(0,18rem)]";

export default async function TestAccountsPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") redirect("/topics");
  const accounts = await new TestAccountService(new PrismaTestAccountRepository(prisma)).list(actor);
  const now = new Date();

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/admin/test-accounts" crumbs={[{ label: "임시 학생 계정" }]} panel={<AdminSidebar currentPath="/admin/test-accounts" />}>
      <AdminWorkspace
        title="임시 학생 계정"
        description={(
          <span className="inline-flex flex-wrap items-center gap-2">
            <b className="font-semibold"><UiText>{"학교 메일 없는 학생 계정"}</UiText></b>
            <Pill tone="plain">{"링크 7일"}</Pill>
            <Pill tone="plain">{"공개 목록, 집계 제외"}</Pill>
          </span>
        )}
      >
        <section aria-labelledby="test-account-list-title" className={`${cardClass} @container`}>
          <CardHead id="test-account-list-title" title={<UiText>{"임시 학생 계정"}</UiText>} count={<>{accounts.length}<UiText>{"개"}</UiText></>} />
          <CreateTestAccountForm />
          {accounts.length === 0 ? (
            <p className="border-t border-[var(--line)] px-5 py-4 text-[0.8125rem] text-[var(--muted)]"><UiText>{"아직 임시 학생 계정이 없습니다."}</UiText></p>
          ) : (
            <>
              <div aria-hidden="true" className={`${adminHeadRow} ${listColumns}`}>
                <span><UiText>{"이름"}</UiText></span>
                <span><UiText>{"로그인 링크"}</UiText></span>
                <span className="text-right"><UiText>{"만든 날"}</UiText></span>
                <span className="text-right"><UiText>{"링크"}</UiText></span>
              </div>
              <ol>
                {accounts.map((account) => {
                  const link = account.latestLink;
                  const active = link !== null && link.revokedAt === null && link.expiresAt > now;
                  return (
                    <li key={account.id} className={`${adminRow} grid-cols-1 gap-y-2 ${listColumns}`}>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--ink)]">{account.name}</p>
                        {account.accountStatus !== "ACTIVE" ? <p className="mt-0.5 text-xs text-[var(--danger)]"><UiText>{"정지된 계정"}</UiText></p> : null}
                      </div>
                      <span className="text-[0.8125rem]">
                        {active
                          ? <Pill tone="plain">{<><UiDate value={link.expiresAt} mode="date" />{" "}<UiText>{"까지"}</UiText></>}</Pill>
                          : <Pill tone="warning">{link ? "만료 또는 회수" : "발급 전"}</Pill>}
                      </span>
                      <span className="text-[0.8125rem] tabular-nums text-[var(--muted)] @min-[48rem]:text-right"><UiDate value={account.createdAt} mode="date" /></span>
                      <TestAccountLinkControls userId={account.id} hasActiveLink={active} />
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      </AdminWorkspace>
    </AppShell>
  );
}
