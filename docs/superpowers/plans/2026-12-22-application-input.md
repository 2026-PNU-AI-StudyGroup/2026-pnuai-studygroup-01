# 참가 신청서 화면 입력 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로그램 참가 신청을 한글 파일 대신 화면 입력으로 받는다. 관리자가 항목·동의 문구를 만들고, 학생은 개인/팀으로 입력하고, 팀원 각자 동의·서명하며, 제출된 신청서는 서명 당시 항목·문구 사본으로 남는다.

**Architecture:** 신청 항목과 동의 문구는 프로그램에 JSON 으로 둔다(`applicationFields`, `applicationConsents`). 신청서는 `program_application_entry`(팀 공통 답, 상태, 사본) + `program_application_member`(사람마다 답, 동의, 서명) 두 표. 규칙(검증, 상태, 무효화, 보이는 범위)은 `src/modules/program-application/domain` 순수 함수로 두고 시험한다. DB 쓰기는 기존 모듈처럼 `infrastructure` 의 plain function 이 프로그램 행을 잠그고(`SELECT … FOR UPDATE`) 처리한다.

**Tech Stack:** Next.js 16 App Router(RSC, server actions), React 19, Prisma 7 + PostgreSQL, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-application-input-design.md`

## Global Constraints

- 한글 파일 양식·파일 업로드 신청은 새로 받지 않는다. 기존 `ProgramApplication`(파일) 행과 관리자 목록·zip 내려받기는 지우지 않고 "예전 파일 신청서"로 남긴다.
- 팀 신청은 팀원 각자 내용 확인 + 동의 + 서명. 모두 서명해야 `SUBMITTED`.
- 대표 서명 순간 항목·동의 문구·프로그램명 사본을 entry 에 저장. 이후 화면·CSV 는 사본 기준. 사본 전(`DRAFT`)은 원본을 따른다.
- 서명 뒤 대표가 팀 공통 답이나 팀원 명단을 바꾸면(초대 거절 포함) 모든 서명과 사본을 지우고 `DRAFT` 로 돌린다.
- `SUBMITTED` 뒤 수정 불가. 마감 전이면 대표(개인은 본인)가 취소 가능(`CANCELED`), 새로 낼 수 있다.
- 마감(`applicationFormEndsAt`) 뒤 서명·제출·초대·저장 불가(서버에서 막음). 덜 끝난 것은 관리자 목록에 '미완료'.
- 팀 최소 인원을 채워야 대표 서명 가능. 최대 인원 초과 초대 불가.
- 한 프로그램에서 한 사용자는 취소되지 않은 신청서에 한 번만 들어갈 수 있다(대표든 팀원이든).
- 보이는 범위: 팀원·대표는 팀 공통 답, 팀원 이름과 서명 여부, 자기 인적 사항·자기 답·자기 서명만. 관리자는 전부. 그 밖의 사람은 404.
- 서명: 그린 그림 PNG, 200KB 이하, PNG 첫 바이트 검사. **Ruling: MinIO 대신 `program_application_member.signaturePng`(bytea) 에 저장** — 파일 목적 enum·CHECK 제약·정리 작업·다운로드 권한 경로를 새로 만들지 않기 위해. 크기 상한이 있어 DB 부담이 작다. 열람은 전용 라우트에서 관리자·본인만.
- 초대는 학교 메일로, PMS 가입자만. 알림은 `notification.upsert`(dedupeKey) + 메일은 `enqueueEmailEvents` 에 `kind: "TEAM_INVITATION"`, `recipientId` 로(새 메일 종류 enum 을 만들지 않음).
- 화면 글: 짧게, 가운뎃점(·), 긴 줄표 금지. 새 한글 문구(서버 오류 문구 포함)는 `src/shared/i18n/ui-messages.en.json` 끝에 덧붙임(템플릿은 `{0}`).
- 폼 입력은 `@/shared/ui/form-system` 부품만(`form-control-system` 시험). `"use server"` 파일은 async 함수만 export. 모듈 경계(`module-boundaries`): domain 은 app·infrastructure·shared/infrastructure import 금지.
- 서명 그리기는 새 의존성 없이 `<canvas>` + pointer events.
- 커밋 메시지 한글, Co-Authored-By 와 `#번호` 없이. 전체 시험 `node --env-file=.env node_modules/vitest/vitest.mjs run`(기준선 실패: `server-action-exports` 시간 초과, 단독 통과). 통합 시험 플래그 `PROGRAM_APPLICATION_INTEGRATION_TEST=true`.

## Review Focus

1. 두 팀 대표가 같은 학생을 동시에 초대·수락시키거나, 학생이 팀에 들어간 채 개인 신청을 새로 만드는 경우 → 한 사람 한 신청서. 프로그램 행 잠금 안에서 검사(Task 4 통합 시험).
2. 팀원 둘이 서명한 뒤 대표가 아이디어 요약을 고침 → 서명 모두 지워지고 `DRAFT`, 사본 없음(Task 2 순수 시험 + Task 4 통합 시험).
3. 마감 1분 전에 대표가 서명, 팀원은 마감 뒤 서명 시도 → 거절, 목록 '미완료'(Task 4).
4. 다른 팀 학생이 `/applications/entries/<id>` 나 서명 그림 주소를 직접 엶 → 404(Task 7 시험).
5. 관리자가 대표 서명 뒤 항목을 지우고 새 필수 항목을 더함 → 그 신청서 한 장 화면·CSV 는 사본 그대로, `DRAFT` 신청서는 새 필수 항목 때문에 서명 전 막힘(Task 1 + Task 6 시험).

---

### Task 1: 신청 양식 정의와 검증 (순수)

**Files:**
- Create: `src/modules/program-application/domain/application-definition.ts`
- Create: `src/modules/program-application/domain/application-presets.ts`
- Test: `src/modules/program-application/domain/application-definition.test.ts`

**Interfaces:**
- Produces:
  - `type ApplicationFieldType = "SHORT_TEXT" | "LONG_TEXT" | "SINGLE_CHOICE" | "MULTI_CHOICE" | "DATE"`
  - `type ApplicationFieldScope = "TEAM" | "PERSON"`
  - `type ApplicationField = { id: string; label: string; type: ApplicationFieldType; scope: ApplicationFieldScope; required: boolean; help?: string; maxLength?: number; options?: string[]; allowOther?: boolean }`
  - `type ApplicationConsent = { id: string; title: string; body: string; required: boolean }`
  - `type ApplicationDefinition = { fields: ApplicationField[]; consents: ApplicationConsent[] }`
  - `type AnswerValue = string | string[]` ; `type Answers = Record<string, AnswerValue>`
  - `parseApplicationDefinition(input: unknown): ApplicationDefinition` (DB JSON → 안전한 값, 잘못된 것은 버림)
  - `validateDefinition(def: ApplicationDefinition): string[]` (오류 문구 목록: 빈 label, 선택형인데 보기 없음, id 중복, 긴 글 maxLength 1~20000)
  - `validateAnswers(fields: ApplicationField[], scope: ApplicationFieldScope, answers: Answers, { final }: { final: boolean }): string[]` — final=false(중간 저장)는 형식만, final=true 는 필수까지
  - `pruneAnswers(fields: ApplicationField[], answers: Answers): Answers` (없는 항목 답 제거)
  - `renderProgramName(text: string, programName: string): string` (`{프로그램명}` 치환)
  - `APPLICATION_PRESETS: { key: "startup" | "hackathon"; label: string; definition: ApplicationDefinition }[]`
- 인적 사항(이름, 학과, 학번, 학년, 연락처, 메일)은 항목이 아니라 고정 칸(Task 2 `PersonalInfo`).

- [ ] **Step 1: 실패하는 시험**
  - `validateAnswers` final: 필수 SHORT_TEXT 빈 값 → `"{label} 을(를) 입력해 주세요."` 형태 오류 1개(문구는 `"필수 항목을 입력해 주세요: {0}"` 로 고정). final=false 면 오류 없음.
  - LONG_TEXT maxLength 1000 에 1001자 → 오류. SINGLE_CHOICE 에 보기에 없는 값 → 오류, allowOther 면 `"기타:..."` 허용. MULTI_CHOICE 필수 빈 배열 → 오류. DATE `"2026-13-01"` → 오류.
  - scope 필터: TEAM 항목만 검사할 때 PERSON 필수 항목 빈 값은 무시.
  - `pruneAnswers` 가 지운 항목 답을 버림.
  - `validateDefinition`: id 중복·보기 없는 선택형 → 오류.
  - `renderProgramName("「{프로그램명}」에 신청", "AI 창업캠프")` → `"「AI 창업캠프」에 신청"`.
  - 창업캠프 preset: 항목 8개(생년월일 포함) 이름·scope 가 스펙 부록 표와 같고, 동의 3개 모두 required.
- [ ] **Step 2:** 실행해 실패 확인. **Step 3:** 구현. preset 동의 본문은 스펙 부록과 첨부 양식(`C:\Users\owner\Downloads\서식1 AI Start Sprint Camp 참가 신청서_문진혁.hwpx` 를 풀어 둔 본문: 스크래치패드 hwpx-form) 원문 그대로 옮기고 프로그램명 자리는 `{프로그램명}`. 해커톤 preset: 팀명(TEAM, 짧은 글), 아이디어 요약(TEAM, 긴 글 1000), 사용 기술(TEAM, 짧은 글), 맡을 역할(PERSON, 짧은 글), 동의는 창업캠프의 수집·이용 + 제3자 제공 두 개.
- [ ] **Step 4:** 통과 확인. **Step 5: 커밋** `feat: 신청 양식 정의와 답 검증`

### Task 2: 신청서 상태와 보이는 범위 (순수)

**Files:**
- Create: `src/modules/program-application/domain/application-entry.ts`
- Test: `src/modules/program-application/domain/application-entry.test.ts`

**Interfaces:**
- Consumes: Task 1 타입.
- Produces:
  - `type EntryStatus = "DRAFT" | "AWAITING_SIGNATURES" | "SUBMITTED" | "CANCELED"`
  - `type PersonalInfo = { name: string; department: string; studentNumber: string; grade: string; phone: string; email: string }`
  - `type EntrySnapshot = { programName: string; definition: ApplicationDefinition; memberNames: string[]; signedAt: string }`
  - `type MemberState = { userId: string; role: "LEADER" | "MEMBER"; invite: "PENDING" | "ACCEPTED" | "DECLINED"; signedAt: Date | null }`
  - `nextStatus(kind: "INDIVIDUAL" | "TEAM", members: MemberState[]): EntryStatus` — 대표 미서명 DRAFT, 대표 서명 + 수락한 팀원 중 미서명 있거나 PENDING 있음 → AWAITING_SIGNATURES, 모두 서명 → SUBMITTED. DECLINED 는 계산에서 빠짐.
  - `canLeaderSign(input: { kind; memberCount: number; pendingInvites: number; min: number | null; max: number | null }): string | null` — 오류 문구 또는 null. 팀은 `min <= 수락+대표` 이고 PENDING 0 이어야.
  - `isOpenForChanges(program: { applicationFormEnabled: boolean; applicationFormEndsAt: Date | null }, now: Date): boolean` — 기존 `isApplicationFormOpen` 재사용.
  - `visibleEntryFor(viewer: { userId: string; isAdmin: boolean }, entry: { teamAnswers: Answers; members: Array<MemberState & { name: string; personal: PersonalInfo; answers: Answers; consents: Record<string, boolean>; hasSignature: boolean }> }): ViewerEntry | null` — 관리자 전부, 팀원은 다른 팀원의 `personal`(이름 빼고)·`answers`·`consents`·`hasSignature` 를 지운 값, 남은 null.
  - `validateConsents(consents: ApplicationConsent[], given: Record<string, boolean>): string | null` — 필수 동의를 false/없음 → `"필수 동의 항목에 동의해야 제출할 수 있습니다."`

- [ ] **Step 1: 실패하는 시험** — 위 함수마다 경계:
  - 개인: 본인 서명 → SUBMITTED.
  - 팀: 대표 서명, 팀원 1 서명·1 미서명 → AWAITING_SIGNATURES; DECLINED 하나 빼고 다 서명 → SUBMITTED.
  - `canLeaderSign` 최소 3명에 2명 → 오류, PENDING 1 → 오류.
  - `visibleEntryFor` 팀원 A 가 보면 B 의 phone 이 `""`, B 의 `hasSignature` 는 false 가 아니라 `signedAt` 여부로 보임, A 자신 값은 그대로; 무관한 사람 → null.
  - 필수 동의 false → 오류.
- [ ] **Step 2~4:** 실패 확인, 구현, 통과. **Step 5: 커밋** `feat: 신청서 상태와 보이는 범위 규칙`

### Task 3: DB 스키마와 마이그레이션

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261222000000_program_application_input/migration.sql`

**Interfaces:**
- Produces (Prisma):
  - `enum ApplicationMode { INDIVIDUAL TEAM BOTH }`, `enum ApplicationEntryStatus { DRAFT AWAITING_SIGNATURES SUBMITTED CANCELED }`, `enum ApplicationMemberInvite { PENDING ACCEPTED DECLINED }`, `enum ApplicationKind { INDIVIDUAL TEAM }`
  - `ProjectProgram` 에 `applicationMode ApplicationMode @default(INDIVIDUAL)`, `applicationTeamMin Int?`, `applicationTeamMax Int?`, `applicationFields Json @default("[]")`, `applicationConsents Json @default("[]")`
  - `ProgramApplicationEntry` (`program_application_entry`): `id, programId, kind ApplicationKind, leaderId, status ApplicationEntryStatus @default(DRAFT), teamAnswers Json @default("{}"), snapshot Json?, submittedAt DateTime?, createdAt, updatedAt`; 관계 program(Cascade), leader(User); `@@index([programId, status])`
  - `ProgramApplicationMember` (`program_application_member`): `id, entryId, userId, role ("LEADER"|"MEMBER" 문자열 enum 으로: ApplicationMemberRole { LEADER MEMBER }), invite ApplicationMemberInvite @default(PENDING), personal Json @default("{}"), answers Json @default("{}"), consents Json @default("{}"), signaturePng Bytes?, signedAt DateTime?, createdAt`; `@@unique([entryId, userId])`, `@@index([userId])`; entry Cascade.
  - DB CHECK: `octet_length("signaturePng") <= 204800`, `("signaturePng" IS NULL) = ("signedAt" IS NULL)`.
- `User` 와 `ProjectProgram` 에 역관계 필드.

- [ ] **Step 1:** 스키마 고치고 `npx prisma migrate diff` 로 SQL 만들어 마이그레이션 폴더에 넣고 CHECK 두 개를 손으로 덧붙임. enum 은 새로 만드는 것이라 같은 마이그레이션에 둬도 된다(ADD VALUE 아님).
- [ ] **Step 2:** 로컬 DB 에 `npx prisma migrate deploy`, `npm run db:generate`, `npx tsc --noEmit -p .` 통과.
- [ ] **Step 3: 커밋** `feat: 화면 입력 신청서 표`

### Task 4: 신청서 쓰기 (DB)

**Files:**
- Create: `src/modules/program-application/infrastructure/prisma-application-entries.ts`
- Test: `src/modules/program-application/infrastructure/prisma-application-entries.integration.test.ts` (플래그 `PROGRAM_APPLICATION_INTEGRATION_TEST`, 형식은 `src/app/api/files/_lib/serve-stored-file.integration.test.ts`)

**Interfaces:**
- Consumes: Task 1·2 함수, Task 3 모델.
- Produces (모두 `(client: PrismaClient, actor: CurrentActor, …)`, 결과 `{ ok: true; entryId?: string } | { ok: false; message: string }`; 매 함수 트랜잭션 + 프로그램 행 `FOR UPDATE` + `isOpenForChanges` 검사, 학생만):
  - `startApplication(client, actor, programId, kind: "INDIVIDUAL" | "TEAM")` — 모드 허용 검사, 이미 취소 안 된 신청서에 있으면 그 id 반환. 대표 멤버 행(ACCEPTED, personal 은 계정 정보로 채움).
  - `saveTeamAnswers(client, actor, entryId, answers: Answers)` — 대표만, TEAM scope 형식 검사(`final:false`), `pruneAnswers`. 상태가 DRAFT 아니면 **모든 멤버 서명·동의·signedAt 지움, snapshot null, status DRAFT**.
  - `saveMyPart(client, actor, entryId, { personal: PersonalInfo; answers: Answers })` — 멤버 본인, PERSON scope. 본인이 서명했으면 본인 서명만 지우고 `nextStatus` 재계산(대표면 위 전체 무효화).
  - `inviteMember(client, actor, entryId, email: string)` — 대표만, 학교 메일(`isInstitutionEmail`), 가입자만(`"PMS 에 가입한 학교 메일만 초대할 수 있습니다."`), 최대 인원, 그 사람이 다른 취소 안 된 신청서에 없을 것. 멤버 PENDING + 알림 upsert(dedupeKey `program-application-invite:{entryId}:{userId}`, href `/applications/{programId}`) + `enqueueEmailEvents`(kind `TEAM_INVITATION`, recipientId, 제목 `"{0} 참가 신청 팀원 초대"`). 명단 변경 → 전체 무효화.
  - `removeMember(client, actor, entryId, memberUserId)` — 대표만. 전체 무효화.
  - `respondInvite(client, actor, entryId, accept: boolean)` — 수락 시 다른 신청서 중복 재검사, 거절 시 DECLINED + 전체 무효화.
  - `signApplication(client, actor, entryId, { consents: Record<string, boolean>; signaturePng: Uint8Array })` — `validateConsents`, `validateAnswers(final)`(대표는 TEAM+PERSON, 팀원은 PERSON), PNG 검사(`detectRasterImageType === "png"`, ≤ 204800). 대표: `canLeaderSign`, 사본 저장(`{programName, definition: 원본, memberNames, signedAt}`). 팀원: 사본이 있어야(대표 서명 뒤) 서명 가능, 사본 정의로 검증. `nextStatus` → SUBMITTED 면 `submittedAt`.
  - `cancelApplication(client, actor, entryId)` — 대표(개인은 본인), SUBMITTED 포함 마감 전, CANCELED.
  - `loadMyApplication(client, actor, programId)` → 내 신청서(취소 제외) + 받은 초대 목록, `visibleEntryFor` 적용.
- [ ] **Step 1: 실패하는 통합 시험** (Review Focus 1·2·3): 같은 학생을 두 팀이 초대 → 두 번째 수락 실패; 팀 신청 중인 학생이 개인 신청 시작 → 기존 id 반환; 팀원 2 서명 뒤 대표 `saveTeamAnswers` → 서명 0, DRAFT, snapshot null; 마감 지난 프로그램에서 `signApplication` → 실패; 필수 동의 false → 실패; 개인 신청 서명 → SUBMITTED + submittedAt.
- [ ] **Step 2:** `PROGRAM_APPLICATION_INTEGRATION_TEST=true` 로 실패 확인. **Step 3:** 구현. **Step 4:** 통과. **Step 5: 커밋** `feat: 화면 입력 신청서 저장, 초대, 서명`

### Task 5: 서명 그리기 부품

**Files:**
- Create: `src/shared/ui/signature-pad.tsx` (client)
- Test: `src/shared/ui/signature-pad.test.tsx`

**Interfaces:**
- Produces: `SignaturePad({ name, label, onChange? }: { name: string; label: string; onChange?: (hasInk: boolean) => void })` — 캔버스(가로 320~ 반응형, 높이 140), pointer 로 그림, "다시 그리기" 단추, 그린 내용을 `<input type="hidden" name={name}>` 에 PNG data URL 로 넣음(빈 캔버스면 빈 값). 키보드 사용자를 위해 캔버스 `role="img"` + `aria-label={label}`, 안내 문구 "손가락이나 마우스로 서명해 주세요".
- [ ] **Step 1: 실패하는 시험** — jsdom 에서 `HTMLCanvasElement.prototype.getContext` 와 `toDataURL` 흉내; pointerdown→move→up 후 hidden input 값이 `data:image/png;base64,` 로 시작, "다시 그리기" 후 빈 값.
- [ ] **Step 2~4:** 실패, 구현, 통과. **Step 5: 커밋** `feat: 서명 그리기 칸`

### Task 6: 관리자 신청서 탭

**Files:**
- Create: `src/modules/program-application/infrastructure/prisma-application-admin.ts` (`saveApplicationSetup(client, programId, { mode, teamMin, teamMax, definition })`, `listApplicationEntries(client, programId)`, `buildApplicationCsv(rows, definition): string`)
- Create: `src/shared/ui/csv.ts` — `csvCell` 을 `program-scoreboard-panel.tsx` 에서 옮겨 export, 점수판은 import 로 바꿈.
- Create: `src/app/topics/_management/application-setup-panel.tsx` (client: 방식·인원, 항목 목록과 동의 목록 — 줄마다 연필로 제자리 편집, 추가, 위아래, 삭제, "불러오기"(preset 두 개 + 다른 프로그램))
- Create: `src/app/topics/_management/application-entries-table.tsx` (표 + CSV 단추)
- Modify: `src/app/topics/_management/application-form-actions.ts` (`saveApplicationSetupAction`, `copyApplicationSetupAction(programId, fromProgramId)`)
- Modify: `src/app/topics/_management/program-management-workspace.tsx` (applications 탭: 기존 파일 설정 폼 대신 위 두 부품, 기존 파일 신청서 표는 아래 "예전 파일 신청서" 로 접어 둠, 있을 때만)
- Test: `src/modules/program-application/infrastructure/prisma-application-admin.test.ts` (CSV 순수 부분), `src/app/topics/_management/application-setup-panel.test.tsx`

**Interfaces:**
- `listApplicationEntries` 행: `{ id, kind, status, leaderName, memberCount, signedCount, submittedAt, closedIncomplete: boolean }` (`closedIncomplete` = 마감 지났고 SUBMITTED·CANCELED 아님 → 화면에 '미완료').
- `buildApplicationCsv`: 한 줄 = 한 사람. 열 = 신청서 id, 방식, 상태, 역할, 인적 사항 6칸, 그 신청서 **사본 정의** 기준 항목 label 들(같은 label 은 같은 열로 모음), 동의 여부, 서명 시각. 사본 없는 DRAFT 는 원본 정의. BOM + `\r\n`, 셀마다 `csvCell`.
- [ ] **Step 1: 실패하는 시험** — CSV: 사본의 항목 label 이 원본에서 지워져도 열로 나옴(Review Focus 5); `=1+1` 답은 `'=1+1`; 팀 2명 → 2줄. 패널: 항목 줄 연필 → 입력칸, 저장 시 hidden `definition` JSON 갱신; "창업캠프 기본 불러오기" → 항목 8개.
- [ ] **Step 2~4.** **Step 5:** 브라우저: 관리자 목 로그인, 로컬 창업캠프 프로그램(없으면 PROG `9e000000-0000-4000-8000-000000000001`) 신청서 탭에서 창업캠프 불러오기 → 저장 → 새로고침 후 유지. **Step 6: 커밋** `feat: 관리자 신청서 항목과 받은 신청서`

### Task 7: 학생 신청 화면, 신청서 한 장, 서명 그림

**Files:**
- Create: `src/app/applications/[programId]/page.tsx` — 학생: 신청 전(개인/팀 고르기) → 작성(인적 사항 미리 채움, 팀 공통 항목은 대표만 편집·팀원은 읽기, 사람마다 항목, 팀원 초대 칸) → 확인과 서명(전체 읽기 전용 + 동의 문구마다 동의함/동의하지 않음 + `SignaturePad`) → 상태(서명 대기 n명, 제출 완료, 취소). 받은 초대가 있으면 맨 위에 수락/거절.
- Create: `src/app/applications/_components/*` (폼 부품들), `src/app/applications/_actions/application-entry-actions.ts` (Task 4 함수 감싸기, data URL → bytes 변환은 액션에서)
- Create: `src/app/applications/entries/[entryId]/page.tsx` — 신청서 한 장(인쇄용, 사본 기준, `visibleEntryFor`), 아래 "부산대학교 AI융합교육원장 귀중", 인쇄 단추(`window.print`)
- Create: `src/app/api/program-applications/signatures/[memberId]/route.ts` — GET, 관리자 또는 본인만 PNG(`inline`, `nosniff`), 그 외 404
- Test: `tests/routes/api/program-application-signature-route.test.ts`(본인 200, 관리자 200, 다른 학생 404, 비로그인 401), `src/app/applications/_components/*.test.tsx`(확인 단계: 필수 동의 미체크면 제출 단추 비활성, 팀원은 팀 공통 항목 입력칸 없음)

- [ ] **Step 1: 실패하는 시험** (Review Focus 4 포함).
- [ ] **Step 2~4.**
- [ ] **Step 5:** 브라우저: 학생 정하늘로 개인 신청 끝까지(서명 포함) → 관리자 목록에 제출 완료, 한 장 화면에 서명 그림. 팀: 정하늘 대표 + 시험 학생 계정 초대 → 그 계정으로 수락·서명 → 제출 완료. 대표가 서명 뒤 아이디어 고치면 팀원 서명 사라짐 확인. 다른 학생으로 한 장 주소 → 404.
- [ ] **Step 6: 커밋** `feat: 학생 참가 신청 화면과 서명`

### Task 8: 연결과 마무리

**Files:**
- Modify: `src/app/topics/_components/program-application-card.tsx` — 파일 올리기 대신 "신청하기"(또는 "작성 중 · 서명 대기 n명 · 제출 완료") + `/applications/{programId}` 링크. 받은 초대 있으면 "팀 신청 초대 확인".
- Modify: `src/app/topics/page.tsx` `applicationBanner` — 새 신청서 상태를 읽어 카드에 넘김.
- Modify: `src/modules/project-program/infrastructure/prisma-program-showcase-query.ts` — "내 프로그램" 에 새 신청서 멤버(취소·거절 제외)도 포함.
- Modify: 개인정보 처리방침 화면(`grep -rln "개인정보 처리방침" src/app` 로 찾음) 수집 항목에 "참가 신청서: 생년월일, 연락처, 학과, 학년, 신청 내용, 서명 그림 · 보관: 사업 종료 후 1년" 한 줄. **사용자 확인 필요로 커밋 메시지에 적고 최종 보고에 알림.**
- Modify: `docs/quick-reference.md` — 학생 "참가 신청하기", 관리자 "신청 항목 만들기", "받은 신청서 내려받기" 줄.
- Modify: `src/shared/i18n/ui-messages.en.json` — 남은 문구 전부.
- Test: 기존 `tests/routes/pages/topics-page.test.tsx` 목 갱신, `prisma-program-showcase-query.integration.test.ts` 에 새 신청서 멤버 경우 추가.
- [ ] **Step 1:** 바꾸고 `tests/architecture` 전체 통과.
- [ ] **Step 2:** 전체 시험(기준선 외 실패 0).
- [ ] **Step 3: 커밋** `feat: 프로그램 화면에서 화면 입력 신청으로`
