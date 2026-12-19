import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { CategoryCard } from "@/app/programs/_components/category-card";
import { ProgramCard } from "@/app/programs/_components/program-card";
import styles from "@/app/programs/_components/programs.module.css";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { buildCategoryCards, groupByYear, pickMyPrograms } from "@/modules/project-program/domain/program-showcase";
import { loadProgramShowcase } from "@/modules/project-program/infrastructure/prisma-program-showcase-query";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";
import { EmptyState } from "@/shared/ui/page-primitives";
import { firstSearchParam, type SearchParamValue } from "@/shared/ui/search-param";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("프로그램");
}

export default async function ProgramsPage({ searchParams }: { searchParams: Promise<{ category?: SearchParamValue }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/");
  if (actor.role === "ADVISOR") redirect("/advisor");
  // Next 가 이미 풀어 준 값이다. 대분류 이름과 그대로 비교한다.
  const category = firstSearchParam((await searchParams).category);
  const { programs, myProgramIds, categoryOrder } = await loadProgramShowcase(prisma, actor);
  const now = new Date();

  let body;
  if (category !== undefined) {
    const inCategory = programs.filter((program) => program.category === category);
    if (inCategory.length === 0) notFound();
    body = (
      <section>
        <p className={`${styles.row} mb-3 justify-start text-[0.8125rem]`}>
          <Link href="/programs" className="text-[var(--primary)] hover:underline"><UiText>{"프로그램"}</UiText></Link>
          <span aria-hidden="true">{"/"}</span>
          <span><UiText>{category}</UiText></span>
        </p>
        <div className={styles.head}>
          <h1><UiText>{category}</UiText></h1>
          <span><UiText>{`프로그램 ${inCategory.length}개`}</UiText></span>
        </div>
        {groupByYear(inCategory, now).map((group) => (
          <div key={group.year} className={styles.year}>
            <h2>{group.year}</h2>
            <div className={styles.grid}>
              {group.programs.map((program) => <ProgramCard key={program.id} program={program} now={now} />)}
            </div>
          </div>
        ))}
      </section>
    );
  } else {
    const mine = pickMyPrograms(programs, myProgramIds, now);
    const cards = buildCategoryCards(programs, categoryOrder, now);
    body = (
      <>
        <h1 className="sr-only"><UiText>{"프로그램"}</UiText></h1>
        {mine.length > 0 ? (
          <section className={styles.section} aria-labelledby="my-programs">
            <div className={styles.head}><h2 id="my-programs"><UiText>{"내 프로그램"}</UiText></h2></div>
            <div className={styles.grid}>
              {mine.map((program, index) => (
                <ProgramCard key={program.id} program={program} now={now} className={index === 0 ? styles.lead : ""} />
              ))}
            </div>
          </section>
        ) : null}
        <section className={styles.section} aria-labelledby="browse-programs">
          <div className={styles.head}>
            <h2 id="browse-programs"><UiText>{"사업 둘러보기"}</UiText></h2>
            <span><UiText>{`대분류 ${cards.length}개`}</UiText></span>
          </div>
          {cards.length > 0
            ? <div className={styles.grid}>{cards.map((card) => <CategoryCard key={card.category} card={card} />)}</div>
            : <EmptyState title="프로그램이 없습니다" variant="section" />}
        </section>
      </>
    );
  }

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/programs">
      <ExplorerLayout>{body}</ExplorerLayout>
    </AppShell>
  );
}
