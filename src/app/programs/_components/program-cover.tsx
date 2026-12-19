import { programCoverTone } from "@/modules/project-program/domain/program-cover-tone";
import { UiText } from "@/modules/translation/ui/i18n-provider";

import styles from "./programs.module.css";

/** 배너가 있으면 배너, 없으면 대분류 색 글자 표지(대분류 작게, 이름 크게, 시작 연도 옅게). name 이 없으면 대분류 이름만 크게 쓴다. */
export function ProgramCover({ category, name, year, bannerFileId }: { category: string; name?: string; year?: number; bannerFileId: string | null }) {
  if (bannerFileId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={styles.cover} src={`/api/files/${bannerFileId}`} alt="" loading="lazy" />;
  }
  return (
    <div className={`${styles.cover} ${styles.textCover}`} data-tone={programCoverTone(category)} aria-hidden="true">
      {year ? <span className={styles.coverYear}>{year}</span> : null}
      {name ? <small><UiText>{category}</UiText></small> : null}
      <b><UiText>{name ?? category}</UiText></b>
    </div>
  );
}
