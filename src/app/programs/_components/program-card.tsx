import Link from "next/link";

import { programHref, programPhase, type ProgramPhase, type ShowcaseProgram } from "@/modules/project-program/domain/program-showcase";
import { getProgramStartYear } from "@/modules/project-program/domain/project-program-policy";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { Pill, type PillTone } from "@/modules/project-program/ui/work-screen";

import { ProgramCover } from "./program-cover";
import styles from "./programs.module.css";

const phaseChip: Record<ProgramPhase, { label: string; tone: PillTone }> = {
  upcoming: { label: "곧 시작", tone: "warning" },
  live: { label: "진행 중", tone: "accent" },
  ended: { label: "종료", tone: "plain" },
};

const fullDate = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric" });
const shortDate = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" });
const seoulYear = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", year: "numeric" });

/** 2027. 1. 21. ~ 1. 22. 같은 해면 끝 날의 연도를 뺀다. */
export function programPeriod(startsAt: Date, endsAt: Date): string {
  const sameYear = seoulYear.format(startsAt) === seoulYear.format(endsAt);
  return `${fullDate.format(startsAt)} ~ ${(sameYear ? shortDate : fullDate).format(endsAt)}`;
}

export function ProgramCard({ program, now, className = "" }: { program: ShowcaseProgram; now: Date; className?: string }) {
  const chip = phaseChip[programPhase(program, now)];
  return (
    <Link href={programHref(program, now)} className={`${styles.card} ${className}`}>
      <ProgramCover category={program.category} name={program.name} year={getProgramStartYear(program.startsAt)} bannerFileId={program.bannerFileId} />
      <span className={styles.caption}>
        <strong><UiText>{program.name}</UiText></strong>
        <span className={styles.row}>
          <span>{programPeriod(program.startsAt, program.endsAt)}</span>
          <Pill tone={chip.tone}>{chip.label}</Pill>
        </span>
      </span>
    </Link>
  );
}
