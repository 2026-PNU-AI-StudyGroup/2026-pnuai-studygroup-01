import Link from "next/link";

import { getProgramStartYear } from "@/modules/project-program/domain/project-program-policy";
import type { CategoryCard as CategoryCardData } from "@/modules/project-program/domain/program-showcase";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { Pill } from "@/modules/project-program/ui/work-screen";

import { ProgramCover } from "./program-cover";
import styles from "./programs.module.css";

export function CategoryCard({ card }: { card: CategoryCardData }) {
  return (
    <Link href={`/programs?category=${encodeURIComponent(card.category)}`} className={styles.card}>
      {card.coverBannerFileId
        ? <ProgramCover category={card.category} bannerFileId={card.coverBannerFileId} />
        : <CategoryPoster category={card.category} year={getProgramStartYear(card.latest.startsAt)} />}
      <span className={styles.caption}>
        <strong><UiText>{card.category}</UiText></strong>
        <span className={styles.latest}><UiText>{`최근 ${card.latest.name}`}</UiText></span>
        <span className={styles.row}>
          <span><UiText>{`프로그램 ${card.programCount}개`}</UiText></span>
          {card.activeCount > 0
            ? <Pill tone="accent">{`진행 ${card.activeCount}`}</Pill>
            : <Pill>{"모두 종료"}</Pill>}
        </span>
      </span>
    </Link>
  );
}

// 배너를 올린 대분류는 포스터가 썸네일이다. 없는 대분류도 옆 카드와 어울리게 포스터처럼 그린다.
function CategoryPoster({ category, year }: { category: string; year: number }) {
  return (
    <div className={`${styles.cover} ${styles.poster}`} aria-hidden="true">
      <span className={styles.posterMeta}><span>{"PNU AI"}</span><span>{year}</span></span>
      <b><UiText>{category}</UiText></b>
    </div>
  );
}
