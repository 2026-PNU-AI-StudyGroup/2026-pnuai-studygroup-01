import Link from "next/link";

import type { EntryStatus } from "@/modules/program-application/domain/application-entry";
import { ENTRY_STATUS_LABEL } from "@/modules/program-application/domain/application-export";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";

/**
 * 프로그램 화면의 참가 신청 카드. 화면에서 쓰고 서명하는 신청서로 보낸다.
 * 아직 안 낸 학생에게는 파란 판으로 두어 프로젝트 목록 사이에 묻히지 않게 한다. 낸 뒤에는 흰 판으로 가라앉힌다.
 */
export function ProgramApplicationCard({ programId, open, endsAt, status, waiting, invited, oldFile }: {
  programId: string;
  open: boolean;
  endsAt: Date | null;
  status: EntryStatus | null;
  waiting: number;
  invited: boolean;
  /** 화면 입력 전에 파일로 낸 신청서. 있으면 보여 준다. */
  oldFile: { submittedAt: Date; fileId: string; originalName: string } | null;
}) {
  const done = status === "SUBMITTED";
  const label = invited && !status ? "초대 확인" : status ? (done ? "신청서 보기" : "이어서 쓰기") : "신청하기";
  return (
    <section aria-labelledby="program-application-title" className={`grid gap-3 rounded-[var(--radius-panel)] border p-4 ${open && !done ? "border-[var(--accent)] bg-[var(--accent-subtle)]" : "border-[var(--line)] bg-[var(--surface)]"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="program-application-title" className="text-base font-semibold text-[var(--ink)]"><UiText>{"참가 신청서"}</UiText></h2>
        {status
          ? <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${done ? "bg-[var(--success-subtle)] text-[var(--success)]" : "bg-[var(--warning-subtle)] text-[var(--warning-ink)]"}`}><UiText>{status === "AWAITING_SIGNATURES" ? `서명 대기 ${waiting}명` : ENTRY_STATUS_LABEL[status]}</UiText></span>
          : invited ? <span className="rounded-full bg-[var(--warning-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--warning-ink)]"><UiText>{"팀 초대 받음"}</UiText></span>
          : open && !oldFile ? <span className="rounded-full bg-[var(--warning-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--warning-ink)]"><UiText>{"미제출"}</UiText></span> : null}
        <span className="text-xs text-[var(--muted)] tabular-nums">
          {open ? (endsAt ? <><UiDate value={endsAt} mode="dateTime" />{" "}<UiText>{"마감"}</UiText></> : <UiText>{"받는 중"}</UiText>) : <UiText>{"마감됨"}</UiText>}
        </span>
        {open || status ? <Link href={`/applications/${programId}`} className={`${done ? "button-secondary" : "button-primary"} button-compact ml-auto min-h-9 px-4 font-medium`}><UiText>{label}</UiText></Link> : null}
      </div>
      {oldFile ? (
        <p className="text-sm text-[var(--ink)]">
          <UiText>{"예전에 낸 파일"}</UiText>{": "}
          <a href={`/api/files/${oldFile.fileId}`} className="text-[var(--primary)] hover:underline">{oldFile.originalName}</a>
          {", "}<span className="tabular-nums text-[var(--muted)]"><UiDate value={oldFile.submittedAt} mode="dateTime" /></span>
        </p>
      ) : null}
    </section>
  );
}
