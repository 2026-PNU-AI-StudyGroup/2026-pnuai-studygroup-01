"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  updateProgramBasicInfoAction,
  updateProgramInstantPublishAction,
  updateProgramRequireGithubAction, updateProgramAiAccessAction,
  updateProgramOperationAction,
  updateProgramScheduleAction,
  updateProgramVotingPolicyAction,
} from "@/app/topics/_management/program-actions";
import { CategorySelect } from "@/app/topics/_management/category-select";
import { ProgramIconSelect } from "@/app/topics/_management/program-icon-select";
import type { ProgramIconKey } from "@/modules/project-program/domain/program-icon";
import { ProgramPeriodRow, ProgramTeamSizeRange, ProgramVisibilitySettings, type ProgramVisibility } from "@/app/topics/_management/program-form-fields";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import formStyles from "@/app/topics/_management/program-form.module.css";
import styles from "@/app/topics/_management/program-management.module.css";
import { ProgramVotingResultVisibilityFields } from "@/app/topics/_management/program-voting-result-visibility";
import type { ProgramVotingPolicyDetails } from "@/modules/project-program/domain/project-program-policy";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { UiDiv } from "@/modules/translation/ui/localized-elements";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { ChoiceCard, FormField, NumberField, TextInput, Toggle } from "@/shared/ui/form-system";
import { TagInput } from "@/shared/ui/tag-input";

type ProgramDates = {
  startsAt: Date; endsAt: Date;
  registrationStartsAt: Date; registrationEndsAt: Date;
  recruitmentStartsAt: Date | null; recruitmentEndsAt: Date | null;
  executionStartsAt: Date; executionEndsAt: Date;
};

// 칸마다 저장 단추 하나를 칸 오른쪽 아래에 둔다. 채운 단추는 화면에 하나만 두므로 테두리 단추로 쓴다.
export function ActionBar({ state, pending, label }: { state: typeof initialProgramActionState; pending: boolean; label: string }) {
  return <div className={styles.actionBar}>
    <div className={styles.actionMessage}>{state.message ? <p role={state.status === "error" ? "alert" : "status"} aria-live="polite" className={state.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}>{state.message}</p> : null}</div>
    <button type="submit" className="button-secondary button-compact min-h-8 px-3 font-medium" disabled={pending}>{pending ? "저장 중" : label}</button>
  </div>;
}

export function ProgramBasicInfoPanel({ program, categoryOptions, tracks }: {
  program: { id: string; name: string; category: string; icon: ProgramIconKey; isPublic: boolean; endsAt: Date };
  categoryOptions: string[];
  tracks: Array<{ name: string }>;
}) {
  const [visibility, setVisibility] = useState<ProgramVisibility>(program.isPublic ? "PUBLIC" : "PRIVATE");
  const [divisionNames, setDivisionNames] = useState(() => tracks.map((track) => track.name));
  const [state, action, pending] = useActionState(updateProgramBasicInfoAction, initialProgramActionState);
  const router = useRouter();
  useEffect(() => {
    if (state.status !== "success" || !state.savedVisibility) return;
    router.refresh();
  }, [router, state.savedVisibility, state.status]);
  return <div className={styles.panel}>
    <form action={action} aria-busy={pending} className={styles.form}>
      <input type="hidden" name="programId" value={program.id} />
      <div className={`${styles.fields} ${formStyles.basicGrid}`}>
          <FormField id="management-program-category" label="프로그램 분류">
            <CategorySelect options={categoryOptions} defaultValue={program.category} canRename />
          </FormField>
          <FormField id="management-program-name" label="프로그램명">
            <TextInput id="management-program-name" name="name" defaultValue={program.name} maxLength={200} required placeholder="예: 창의융합 해커톤" />
          </FormField>
          <ProgramVisibilitySettings value={visibility} onValueChange={setVisibility} />
          <FormField label="아이콘" description="사이드바와 대표 이미지가 없는 프로젝트 표지에 쓰입니다." className={formStyles.fullRow}>
            <ProgramIconSelect defaultValue={program.icon} />
          </FormField>
          <FormField id="management-program-division-names" label="분과 설정" description="이름을 입력하고 Enter를 누르면 여러 분과를 추가할 수 있습니다." className={formStyles.fullRow}>
            <TagInput id="management-program-division-names" name="divisionNames" ariaLabel="분과 이름" value={divisionNames} onValuesChange={setDivisionNames} maxLength={40} placeholder="예: 창업 트랙, 융합 트랙" />
          </FormField>
      </div>
      {state.status === "confirm" && state.divisionSyncImpact ? <div className={styles.confirm} role="alert">
        <input type="hidden" name="confirmedDivisionIds" value={state.divisionSyncImpact.divisionIds.join(",")} />
        <input type="hidden" name="confirmedDivisionProjectCount" value={state.divisionSyncImpact.projectCount} />
        <input type="hidden" name="confirmedDivisionVoteCount" value={state.divisionSyncImpact.voteCount} />
        <input type="hidden" name="confirmedDivisionRubricCount" value={state.divisionSyncImpact.rubricCount} />
        <input type="hidden" name="confirmedDivisionSwitchesVotingScope" value={String(state.divisionSyncImpact.switchesVotingScope)} />
        <UiText>{`분과 ${state.divisionSyncImpact.divisionNames.join(", ")}을 삭제하면 프로젝트 ${state.divisionSyncImpact.projectCount}개가 미분과로 이동하고 투표 ${state.divisionSyncImpact.voteCount}표와 분과 전용 채점표 ${state.divisionSyncImpact.rubricCount}개가 사라집니다. 분과 이름만 고치려던 것이면 취소하고 이름을 다시 확인해 주세요.`}</UiText>
      </div> : null}
      <ActionBar state={state} pending={pending} label={state.status === "confirm" ? "분과 삭제 확인 후 저장" : "기본 정보 저장"} />
    </form>
  </div>;
}

export function ProgramOperationPanel({ program }: { program: { id: string; advisorEnabled: boolean; studentProjectCreationEnabled: boolean; studentProjectInstantPublish?: boolean; requireGithubRepo?: boolean; aiAccessEnabled?: boolean; projectTeamMinSize: number; projectTeamMaxSize: number } }) {
  const [registrationMode, setRegistrationMode] = useState(program.studentProjectCreationEnabled);
  const [advisorEnabled, setAdvisorEnabled] = useState(program.advisorEnabled);
  const [teamMinSize, setTeamMinSize] = useState(program.projectTeamMinSize);
  const [teamMaxSize, setTeamMaxSize] = useState(program.projectTeamMaxSize);
  const [state, action, pending] = useActionState(updateProgramOperationAction, initialProgramActionState);
  const requiresSchedule = program.studentProjectCreationEnabled && !registrationMode;
  const savedAdvisorEnabled = state.status === "success" && state.savedAdvisorEnabled !== undefined ? state.savedAdvisorEnabled : program.advisorEnabled;
  const hasUnsavedAdvisorChange = advisorEnabled !== savedAdvisorEnabled;
  return <div className={styles.panel}>
    <form action={action} aria-busy={pending} className={styles.form}>
      <input type="hidden" name="programId" value={program.id} />
      <div className={`${styles.fields} ${formStyles.operationGrid}`}>
          <fieldset className={formStyles.radioGroup}>
            <legend><UiText>{"지도교수 유무"}</UiText></legend>
            <ChoiceCard variant="inline" name="advisorEnabled" value="true" checked={advisorEnabled} onChange={() => setAdvisorEnabled(true)} required label="지도교수 있음" />
            <ChoiceCard variant="inline" name="advisorEnabled" value="false" checked={!advisorEnabled} onChange={() => setAdvisorEnabled(false)} required label="지도교수 없음" />
          </fieldset>
          <fieldset className={formStyles.radioGroup}>
            <legend><UiText>{"프로젝트 참여 방식"}</UiText></legend>
            <ChoiceCard variant="inline" name="enabled" value="false" checked={!registrationMode} onChange={() => setRegistrationMode(false)} required label="관계자가 등록, 학생이 지원 (졸업과제 등)" />
            <ChoiceCard variant="inline" name="enabled" value="true" checked={registrationMode} onChange={() => setRegistrationMode(true)} required label="학생이 등록, 관계자가 승인 (해커톤 등)" />
          </fieldset>
          <div className={formStyles.teamPolicy}>
            <strong><UiText>{"팀 인원"}</UiText></strong>
            <p><UiText>{registrationMode ? "프로젝트를 등록할 수 있는 팀의 인원 범위" : "한 팀이 구성할 수 있는 최대 인원"}</UiText></p>
            <ProgramTeamSizeRange studentProjectCreationEnabled={registrationMode} teamMinSize={teamMinSize} teamMaxSize={teamMaxSize} onTeamMinSizeChange={setTeamMinSize} onTeamMaxSizeChange={(value) => { setTeamMaxSize(value); if (teamMinSize > value) setTeamMinSize(value); }} />
          </div>
      </div>
      {requiresSchedule ? <div className={styles.transitionNotice}>
        <p><UiText>{"직접 지원 방식으로 바꾸려면 모집 기간을 함께 설정해야 합니다."}</UiText></p>
        {hasUnsavedAdvisorChange ? <><input type="hidden" name="operationIntent" value="ADVISOR_ONLY" /><ActionBar state={state} pending={pending} label="지도교수 설정 저장" /></> : <Link className="button-secondary button-compact min-h-8 px-3 font-medium" href={`${programManagementHref(program.id)}?targetMode=DIRECT#schedule`}><UiText>{"모집 기간 설정으로 이동"}</UiText></Link>}
      </div> : <ActionBar state={state} pending={pending} label="운영 설정 저장" />}
    </form>
    {program.studentProjectCreationEnabled ? <InstantPublishForm programId={program.id} enabled={program.studentProjectInstantPublish ?? false} /> : null}
    <RequireGithubForm programId={program.id} enabled={program.requireGithubRepo ?? false} />
    <AiAccessForm programId={program.id} enabled={program.aiAccessEnabled ?? false} />
  </div>;
}

function InstantPublishForm({ programId, enabled }: { programId: string; enabled: boolean }) {
  const [value, setValue] = useState(enabled);
  const [state, action, pending] = useActionState(updateProgramInstantPublishAction, initialProgramActionState);
  const [, startSubmit] = useTransition();
  // form action 으로 보내면 React 가 끝난 뒤 폼을 처음 렌더 상태로 되돌려, 저장한 선택이 화면에서
  // 예전 값으로 돌아간다. onSubmit 으로 보내 되돌림을 피한다.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startSubmit(() => action(formData));
  }
  return <form onSubmit={submit} aria-busy={pending} className={styles.form}>
    <input type="hidden" name="programId" value={programId} />
    <div className={styles.fields}>
      <fieldset className={formStyles.radioGroup}>
        <legend><UiText>{"개인 프로젝트 바로 올리기"}</UiText></legend>
        <ChoiceCard variant="inline" name="instantPublish" value="false" checked={!value} onChange={() => setValue(false)} required label="승인 후 공개 (팀 프로젝트)" />
        <ChoiceCard variant="inline" name="instantPublish" value="true" checked={value} onChange={() => setValue(true)} required label="바로 공개 (1인 개인 프로젝트, 수업용)" />
      </fieldset>
      <p className="text-sm text-[var(--muted)]"><UiText>{"바로 공개를 고르면 학생이 저장하는 즉시 프로젝트가 공개되고 학생 혼자인 팀이 확정됩니다. 학생 1명당 프로젝트 1개입니다."}</UiText></p>
    </div>
    <ActionBar state={state} pending={pending} label="바로 올리기 설정 저장" />
  </form>;
}

function RequireGithubForm({ programId, enabled }: { programId: string; enabled: boolean }) {
  const [value, setValue] = useState(enabled);
  const [state, action, pending] = useActionState(updateProgramRequireGithubAction, initialProgramActionState);
  const [, startSubmit] = useTransition();
  // InstantPublishForm 과 같은 까닭으로 onSubmit 으로 보낸다(저장한 선택이 되돌아가지 않게).
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startSubmit(() => action(formData));
  }
  return <form onSubmit={submit} aria-busy={pending} className={styles.form}>
    <input type="hidden" name="programId" value={programId} />
    <div className={styles.fields}>
      <fieldset className={formStyles.radioGroup}>
        <legend><UiText>{"결과물 GitHub repository"}</UiText></legend>
        <ChoiceCard variant="inline" name="requireGithub" value="false" checked={!value} onChange={() => setValue(false)} required label="repository 없이도 올리기 허용 (기본)" />
        <ChoiceCard variant="inline" name="requireGithub" value="true" checked={value} onChange={() => setValue(true)} required label="GitHub repository 필수 (수업용)" />
      </fieldset>
      <p className="text-sm text-[var(--muted)]"><UiText>{"필수로 하면 결과물을 처음 올릴 때 'repository가 없어요' 를 숨깁니다."}</UiText></p>
    </div>
    <ActionBar state={state} pending={pending} label="repository 설정 저장" />
  </form>;
}

function AiAccessForm({ programId, enabled }: { programId: string; enabled: boolean }) {
  const [value, setValue] = useState(enabled);
  const [state, action, pending] = useActionState(updateProgramAiAccessAction, initialProgramActionState);
  const [, startSubmit] = useTransition();
  // InstantPublishForm 과 같은 까닭으로 onSubmit 으로 보낸다(저장한 선택이 되돌아가지 않게).
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startSubmit(() => action(formData));
  }
  return <form onSubmit={submit} aria-busy={pending} className={styles.form}>
    <input type="hidden" name="programId" value={programId} />
    <div className={styles.fields}>
      <fieldset className={formStyles.radioGroup}>
        <legend><UiText>{"AI 연결(MCP)"}</UiText></legend>
        <ChoiceCard variant="inline" name="aiAccess" value="false" checked={!value} onChange={() => setValue(false)} required label="끄기 (기본)" />
        <ChoiceCard variant="inline" name="aiAccess" value="true" checked={value} onChange={() => setValue(true)} required label="켜기 (학생 AI 도구가 프로젝트를 읽고 올림)" />
      </fieldset>
      <p className="text-sm text-[var(--muted)]"><UiText>{"켜면 이 프로그램 학생이 Codex, Claude 같은 AI 도구를 부산대 로그인으로 연결해 자기 프로젝트를 다룰 수 있습니다. 끄면 그 자리에서 막힙니다."}</UiText></p>
    </div>
    <ActionBar state={state} pending={pending} label="AI 연결 설정 저장" />
  </form>;
}

export function ProgramSchedulePanel({ program, targetMode }: { program: ProgramDates & { id: string; studentProjectCreationEnabled: boolean }; targetMode: "CURRENT" | "DIRECT" }) {
  const [state, action, pending] = useActionState(updateProgramScheduleAction, initialProgramActionState);
  const directMode = targetMode === "DIRECT" || !program.studentProjectCreationEnabled;
  return <div className={styles.panel}>
    <form action={action} aria-busy={pending} className={styles.form}>
      <input type="hidden" name="programId" value={program.id} />
      <input type="hidden" name="targetMode" value={targetMode} />
      <div className={`${styles.fields} ${formStyles.periodList}`}>
          <ProgramPeriodRow label="전체 운영 기간" fieldLabel="운영" emphasis startId="management-starts-at" startName="startsAt" endId="management-ends-at" endName="endsAt" startValue={program.startsAt} endValue={program.endsAt} />
          <div className={formStyles.detailPeriods}>
            <strong className={formStyles.detailPeriodsTitle}><UiText>{"세부 일정"}</UiText></strong>
            <ProgramPeriodRow label="프로젝트 등록 기간" startId="management-registration-starts-at" startName="projectRegistrationStartsAt" endId="management-registration-ends-at" endName="projectRegistrationEndsAt" startValue={program.registrationStartsAt} endValue={program.registrationEndsAt} />
            {directMode ? <ProgramPeriodRow label="모집 기간" startId="management-recruitment-starts-at" startName="recruitmentStartsAt" endId="management-recruitment-ends-at" endName="recruitmentEndsAt" startValue={program.recruitmentStartsAt ?? undefined} endValue={program.recruitmentEndsAt ?? undefined} /> : null}
            <ProgramPeriodRow label="수행 기간" startId="management-execution-starts-at" startName="executionStartsAt" endId="management-execution-ends-at" endName="executionEndsAt" startValue={program.executionStartsAt} endValue={program.executionEndsAt} />
          </div>
      </div>
      <ActionBar state={state} pending={pending} label={targetMode === "DIRECT" ? "직접 지원 방식으로 전환" : "일정 저장"} />
    </form>
  </div>;
}

export function ProgramVotingPanel({ programId, votingPolicy, divisionCount }: { programId: string; votingPolicy: ProgramVotingPolicyDetails | null; divisionCount: number }) {
  const [enabled, setEnabled] = useState(votingPolicy !== null);
  const [prevVotingPolicy, setPrevVotingPolicy] = useState(votingPolicy);
  const [voteLimit, setVoteLimit] = useState(String(votingPolicy?.voteLimit ?? 3));
  const [voteLimitScope, setVoteLimitScope] = useState<"PROGRAM" | "DIVISION">(votingPolicy?.voteLimitScope ?? "PROGRAM");
  const [staffVoteLimit, setStaffVoteLimit] = useState(String(votingPolicy?.staffVoteLimit ?? 5));
  const [state, action, pending] = useActionState(updateProgramVotingPolicyAction, initialProgramActionState);
  const router = useRouter();

  if (prevVotingPolicy !== votingPolicy) {
    setPrevVotingPolicy(votingPolicy);
    setEnabled(votingPolicy !== null);
  }

  useEffect(() => {
    if (state.status !== "success") return;
    router.refresh();
  }, [router, state.status]);

  return <div className={styles.panel}>
    <form action={action} aria-busy={pending} className={styles.form}>
      <input type="hidden" name="programId" value={programId} />
      <div id="voting-policy" className={styles.fields}>
        <Toggle name="votingEnabled" value="true" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} label="프로젝트 투표 사용" />
        {enabled ? <div className={formStyles.votingOptions}>
          <ProgramPeriodRow label="투표 기간" startId="management-voting-starts-at" startName="votingStartsAt" endId="management-voting-ends-at" endName="votingEndsAt" startValue={votingPolicy?.startsAt} endValue={votingPolicy?.endsAt} />
          <div className={formStyles.votePolicy}>
            <div className={formStyles.voteLimit}>
              <strong><UiText>{"학생·교수 1인당 최대 투표 수"}</UiText></strong>
              <div className={formStyles.voteLimitControl}>
                <NumberField id="management-vote-limit" name="voteLimit" min={1} max={100} value={voteLimit} onValueChange={(next) => setVoteLimit(String(next))} aria-label="학생·교수 1인당 최대 투표 수" required />
                <span aria-hidden="true"><UiText>{"표"}</UiText></span>
              </div>
            </div>
            <div className={formStyles.voteLimit}>
              <strong><UiText>{"외부 심사위원·관리자 1인당 최대 투표 수"}</UiText></strong>
              <div className={formStyles.voteLimitControl}>
                <NumberField id="management-staff-vote-limit" name="staffVoteLimit" min={1} max={100} value={staffVoteLimit} onValueChange={(next) => setStaffVoteLimit(String(next))} aria-label="외부 심사위원·관리자 1인당 최대 투표 수" required />
                <span aria-hidden="true"><UiText>{"표"}</UiText></span>
              </div>
            </div>
            <div className={formStyles.voteScopeGroup}>
              <UiDiv role="radiogroup" aria-label="투표 한도 적용 기준" className={formStyles.voteScope}>
                <strong><UiText>{"투표 한도 적용 기준"}</UiText></strong>
                <ChoiceCard className={formStyles.voteScopeOption} variant="inline" name="voteLimitScope" value="PROGRAM" checked={voteLimitScope === "PROGRAM"} onChange={() => setVoteLimitScope("PROGRAM")} required label="프로그램 전체에서 합산" description="사용자 유형별 최대 투표 수를 프로그램 전체에서 한 번 적용" />
                <ChoiceCard className={formStyles.voteScopeOption} variant="inline" name="voteLimitScope" value="DIVISION" checked={voteLimitScope === "DIVISION"} onChange={() => setVoteLimitScope("DIVISION")} required disabled={divisionCount === 0} label="분과마다 별도 적용" description="사용자 유형별 최대 투표 수를 각 분과마다 따로 적용" />
              </UiDiv>
              {divisionCount === 0 ? <p className={formStyles.voteScopeHint}><UiText>{"분과를 추가하면 분과별 투표를 선택할 수 있습니다."}</UiText></p> : null}
            </div>
            <div className={formStyles.selfVoteOption}>
              <ChoiceCard variant="inline" name="selfVotingAllowed" type="checkbox" value="true" defaultChecked={votingPolicy?.selfVotingAllowed} label="본인 프로젝트 투표 허용" />
            </div>
          </div>
          <ProgramVotingResultVisibilityFields defaultDuringVoting={votingPolicy?.resultsVisibleDuringVoting ?? false} defaultAfterVoting={votingPolicy?.resultsVisibleAfterVoting ?? true} />
        </div> : null}
        {state.status === "confirm" && state.voteResetImpact ? <div role="alert" className={styles.confirm}><input type="hidden" name="confirmedVoteCount" value={state.voteResetImpact.voteCount} /><input type="hidden" name="confirmedVoteFromLimit" value={state.voteResetImpact.from.voteLimit} /><input type="hidden" name="confirmedVoteFromScope" value={state.voteResetImpact.from.voteLimitScope} /><input type="hidden" name="confirmedVoteLimit" value={state.voteResetImpact.to.voteLimit} /><input type="hidden" name="confirmedVoteLimitScope" value={state.voteResetImpact.to.voteLimitScope} /><UiText>{`기존 표 ${state.voteResetImpact.voteCount}개를 초기화한 뒤 저장합니다.`}</UiText></div> : null}
      </div>
      <ActionBar state={state} pending={pending} label={state.status === "confirm" ? "기존 표 초기화 후 저장" : "투표 정책 저장"} />
    </form>
  </div>;
}
