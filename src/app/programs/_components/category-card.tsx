import Link from "next/link";

import type { CategoryCard as CategoryCardData } from "@/modules/project-program/domain/program-showcase";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { Pill } from "@/modules/project-program/ui/work-screen";

import { ProgramCover } from "./program-cover";
import styles from "./programs.module.css";

export function CategoryCard({ card }: { card: CategoryCardData }) {
  return (
    <Link href={`/programs?category=${encodeURIComponent(card.category)}`} className={styles.card}>
      <ProgramCover category={card.category} bannerFileId={card.coverBannerFileId} />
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
