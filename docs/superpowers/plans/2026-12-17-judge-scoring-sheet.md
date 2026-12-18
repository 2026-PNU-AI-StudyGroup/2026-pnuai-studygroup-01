# 심사위원 채점 시트 1단계 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 심사위원이 위원별 채점 시트에서 칸마다 자동 저장으로 채점하고, 마감 뒤 정리 회의에서 서로 시트와 종합을 보며 자기 점수를 고치고, 관리자가 확정하는 흐름을 만든다. 심사위원 첫 화면에는 "지금 할 일" 카드를 둔다.

**Architecture:** 저장 구조는 기존 `AdvisorEvaluation`/`AdvisorScore`(위원 × 팀 × 채점표)를 그대로 쓰고 필드 네 개만 더한다. 단계 판정, 점수 기록 규칙, 종합 계산, 할 일 카드 규칙은 `src/modules/advisor/domain` 의 순수 함수로 두고 테스트한다. 화면은 `/advisor/sheet/[rubricId]` 한 경로에서 탭(쿼리스트링)으로 나눈다.

**Tech Stack:** Next.js 16 App Router(서버 컴포넌트, 서버 액션), Prisma 7, PostgreSQL, zod, vitest, @testing-library/react

**Spec:** `docs/superpowers/specs/2026-12-17-judge-scoring-sheet-design.md`

## Global Constraints

- 화면 글은 한국어다. 칩과 짧은 줄로 쓰고 설명 문장은 쓰지 않는다. 가운뎃점(·)은 쓰고, 긴 줄표(—)는 쓰지 않는다. 다만 "— → 6"의 빈 값 표시는 스펙에 정해진 문구라 예외다.
- 버튼 문구는 정해져 있다: "채점 시트 열기", "시트 보기", "종합 보기", "점수 확정", "확정 취소".
- `"use server"` 파일은 비동기 함수만 export 한다. 상태 객체나 타입이 아닌 값을 export 하면 화면이 500 이 난다(`tests/architecture/server-action-exports.test.ts`).
- 지도교수 채점(`ProjectTeamRubricEvaluation`, `RubricScore`)의 저장 규칙은 바꾸지 않는다.
- "차이 큼"은 그 채점표 만점의 20% 이상 차이가 날 때다.
- 관리자 실시간 종합은 15초마다 새로 고친다(`AutoRefresh intervalMs={15_000}`).
- 메모는 500자까지다.
- 테스트는 `.env` 를 읽지 않는다. 다음처럼 env 를 직접 붙여 실행한다: `DATABASE_URL=postgresql://x:x@localhost:5432/x BETTER_AUTH_URL=http://localhost:3000 BETTER_AUTH_SECRET=test-secret-at-least-32-characters-long npx vitest run <경로>`. 아래 명령의 `npx vitest run` 앞에는 이 env 를 붙인다.
- `.env*`, `next-env.d.ts` 는 커밋하지 않는다. 커밋 메시지는 한국어로 쓰고 Co-Authored-By 와 `#번호` 는 넣지 않는다.
- 개발 서버에 3001 포트를 쓰지 않는다.

## Review Focus

1. **칸 하나만 적은 팀이 "완료"로 세이는 문제.** 지금 `reviewProgress` 는 평가 행이 있으면 채점한 것으로 센다. 칸마다 저장하면 첫 칸에서 바로 완료가 된다. 모든 항목을 채운 평가만 세야 한다(Task 4).
2. **마감 직전과 직후의 경계.** 마감 시각과 같은 순간은 아직 채점 중이다. 지금 코드의 `now > gradingDueAt` 와 같은 기준이다(Task 1).
3. **마감 전 다른 위원 점수 노출.** 관리자이면서 심사위원인 사람, 지도교수이면서 심사위원인 사람이 다른 위원 점수를 보면 안 된다. 시트 쿼리와 지도교수 평가 화면 둘 다 확인한다(Task 1, 4, 6).
4. **확정 뒤 기존 팀 화면에서 들어오는 저장.** `/advisor/[topicId]` 폼도 같은 단계 판정을 거쳐 막혀야 한다(Task 3).
5. **회의 중 원래 값으로 되돌린 칸.** "4 → 6 → 4"면 표시가 사라져야 한다(Task 1).

---

### Task 1: 단계 판정과 점수 기록 규칙 (순수 함수)

**Files:**
- Create: `src/modules/advisor/domain/scoring-phase.ts`
- Test: `src/modules/advisor/domain/scoring-phase.test.ts`

**Interfaces:**
- Produces:
  - `type ScoringPhase = "SCORING" | "MEETING" | "FINAL"`
  - `scoringPhase(rubric: { gradingDueAt: Date; finalizedAt: Date | null }, programEndsAt: Date, now: Date): ScoringPhase`
    - `finalizedAt` 이 있거나 `now > programEndsAt` 이면 FINAL 이다.
    - 아니고 `now > gradingDueAt` 이면 MEETING 이다.
    - 나머지는 SCORING 이다.
  - `canSeeOtherJudges(phase: ScoringPhase, viewer: { isJudge: boolean; isAdmin: boolean }): boolean`
    - `phase !== "SCORING" || (viewer.isAdmin && !viewer.isJudge)`
  - `type StoredScore = { points: number; pointsAtDeadline: number | null; changedAfterDeadline: boolean }`
  - `type ScoreWrite = { action: "upsert"; data: StoredScore } | { action: "delete" } | { action: "noop" } | { action: "reject"; message: string }`
  - `nextScoreRecord(existing: StoredScore | null, points: number | null, phase: ScoringPhase): ScoreWrite`

**규칙 (`nextScoreRecord`)**
- **FINAL:** reject. 문구는 "확정된 채점표입니다."
- **SCORING:**
  - `points` 가 null 이고 기존 값이 있으면 delete, 기존 값이 없으면 noop.
  - 숫자면 upsert 한다. `pointsAtDeadline` 은 null, `changedAfterDeadline` 은 false.
- **MEETING:**
  - `points` 가 null 이면 reject. 문구는 "마감 뒤에는 칸을 비울 수 없습니다."
  - 기존 값이 없으면 `{ points, pointsAtDeadline: null, changedAfterDeadline: true }`.
  - 기존 값이 있고 아직 바꾼 적이 없으면 `pointsAtDeadline` 에 기존 값을 넣고 바꾼 것으로 표시한다.
  - 이미 바꾼 적이 있으면 `pointsAtDeadline` 을 그대로 둔다.
  - 결과 값이 `pointsAtDeadline` 과 같아지면 `changedAfterDeadline: false`, `pointsAtDeadline: null` 로 되돌린다.

- [ ] **Step 1: 실패하는 테스트 작성** (`describe("scoringPhase")`, `describe("canSeeOtherJudges")`, `describe("nextScoreRecord")`)

```ts
const due = new Date("2027-01-22T04:00:00Z"); const ends = new Date("2027-01-31T00:00:00Z");
it("마감 시각과 같은 순간은 채점 중이다", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: null }, ends, due)).toBe("SCORING"));
it("마감 뒤 확정 전은 정리 회의다", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: null }, ends, new Date(due.getTime() + 1))).toBe("MEETING"));
it("확정되면 마감 전이어도 FINAL", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: new Date("2027-01-21T00:00:00Z") }, ends, new Date("2027-01-21T01:00:00Z"))).toBe("FINAL"));
it("프로그램이 끝나면 확정하지 않아도 FINAL", () => expect(scoringPhase({ gradingDueAt: due, finalizedAt: null }, ends, new Date("2027-02-01T00:00:00Z"))).toBe("FINAL"));
it("채점 중에는 심사위원인 관리자도 다른 위원을 못 본다", () => expect(canSeeOtherJudges("SCORING", { isJudge: true, isAdmin: true })).toBe(false));
it("채점 중에도 심사위원이 아닌 관리자는 본다", () => expect(canSeeOtherJudges("SCORING", { isJudge: false, isAdmin: true })).toBe(true));
it("정리 회의에서는 위원도 본다", () => expect(canSeeOtherJudges("MEETING", { isJudge: true, isAdmin: false })).toBe(true));
it("채점 중 비우기는 기존 칸을 지운다", () => expect(nextScoreRecord({ points: 4, pointsAtDeadline: null, changedAfterDeadline: false }, null, "SCORING")).toEqual({ action: "delete" }));
it("회의 중 첫 수정은 원래 값을 남긴다", () => expect(nextScoreRecord({ points: 4, pointsAtDeadline: null, changedAfterDeadline: false }, 6, "MEETING")).toEqual({ action: "upsert", data: { points: 6, pointsAtDeadline: 4, changedAfterDeadline: true } }));
it("두 번째 수정도 처음 원래 값을 유지한다", () => expect(nextScoreRecord({ points: 6, pointsAtDeadline: 4, changedAfterDeadline: true }, 7, "MEETING")).toEqual({ action: "upsert", data: { points: 7, pointsAtDeadline: 4, changedAfterDeadline: true } }));
it("원래 값으로 돌리면 표시가 사라진다", () => expect(nextScoreRecord({ points: 6, pointsAtDeadline: 4, changedAfterDeadline: true }, 4, "MEETING")).toEqual({ action: "upsert", data: { points: 4, pointsAtDeadline: null, changedAfterDeadline: false } }));
it("마감 때 빈 칸을 회의 중 채우면 빈 값에서 바뀐 것으로 남긴다", () => expect(nextScoreRecord(null, 6, "MEETING")).toEqual({ action: "upsert", data: { points: 6, pointsAtDeadline: null, changedAfterDeadline: true } }));
it("회의 중 비우기는 거부한다", () => expect(nextScoreRecord({ points: 4, pointsAtDeadline: null, changedAfterDeadline: false }, null, "MEETING")).toMatchObject({ action: "reject" }));
it("확정 뒤에는 거부한다", () => expect(nextScoreRecord(null, 3, "FINAL")).toMatchObject({ action: "reject" }));
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run src/modules/advisor/domain/scoring-phase.test.ts` → 모듈이 없다는 오류로 FAIL
- [ ] **Step 3: 위 Interfaces 의 세 함수 구현**
- [ ] **Step 4: 다시 실행** → PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 심사 단계 판정과 마감 뒤 점수 기록 규칙"`

---

### Task 2: 스키마와 마이그레이션

**Files:**
- Modify: `prisma/schema.prisma`
  - `RubricDefinition` 에 `finalizedAt DateTime?` 를 더한다.
  - `AdvisorEvaluation` 에 `note String?` 를 더한다.
  - `AdvisorScore` 에 `pointsAtDeadline Int?` 와 `changedAfterDeadline Boolean @default(false)` 를 더한다.
  - 각 필드 위에 한 줄 한국어 주석을 단다.
- Create: `prisma/migrations/20261217000000_judge_scoring_sheet/migration.sql`

**Interfaces:**
- Produces: 위 필드. 생성된 Prisma 타입은 `npm run db:generate` 로 만든다.

- [ ] **Step 1:** 스키마를 고친다. 마이그레이션 SQL 은 컬럼 추가 세 줄에 아래 채움 문장을 더해 직접 쓴다(기존 폴더 형식을 따른다).

```sql
-- 이미 마감이 지난 채점표는 확정한 것으로 둔다. 예전 프로그램 점수가 다시 열리지 않게 한다.
UPDATE "rubric_definition" SET "finalizedAt" = "gradingDueAt" WHERE "gradingDueAt" < CURRENT_TIMESTAMP AND "finalizedAt" IS NULL;
```

- [ ] **Step 2:** `npx prisma validate && npm run db:generate && npm run typecheck` → 오류 없음
- [ ] **Step 3:** 로컬 DB 가 있으면 `npx prisma migrate deploy` 를 실행한다. `SELECT count(*) FROM rubric_definition WHERE "gradingDueAt" < now() AND "finalizedAt" IS NULL` 결과가 0 이어야 한다. DB 가 없으면 이 단계를 건너뛰었다고 보고한다.
- [ ] **Step 4: 커밋** — `git commit -m "feat: 채점표 확정과 마감 뒤 원래 값 필드"`

---

### Task 3: 저장 서비스: 칸 저장, 메모, 단계 판정

**Files:**
- Modify: `src/modules/advisor/application/advisor-review.ts`
- Modify: `src/modules/advisor/infrastructure/prisma-advisor-review-repository.ts`
- Modify: `src/app/advisor/[topicId]/page.tsx` (`readOnly` 를 `scoringPhase(...) === "FINAL"` 로 바꾼다)
- Test: `src/modules/advisor/application/advisor-review.test.ts`

**Interfaces:**
- Consumes: Task 1 의 `scoringPhase`, `nextScoreRecord`, `ScoringPhase`. Task 2 의 필드.
- Produces:
  - `AdvisorAssignmentContext.rubrics[i]` 에 `finalizedAt: Date | null` 을 더한다(`findTeamRubrics` select 에도 추가).
  - `AdvisorReviewRepository.saveScores(input: {...; phase: ScoringPhase }): Promise<boolean>`. 칸마다 `nextScoreRecord` 를 적용하고, reject 가 하나라도 있으면 그 message 로 `AdvisorOperationError` 를 던진다.
  - `AdvisorReviewRepository.saveCell(input: { teamId: string; advisorId: string; rubricId: string; criterionId: string; points: number | null; phase: ScoringPhase }): Promise<void>`. 같은 트랜잭션 안에서 프로그램 행 잠금, 기존 점수 읽기, `nextScoreRecord`, upsert/delete 순서로 처리한다. reject 면 `AdvisorOperationError` 를 던진다.
  - `AdvisorReviewRepository.saveNote(input: { teamId: string; advisorId: string; rubricId: string; note: string | null }): Promise<void>`. 평가 행을 upsert 한다.
  - `AdvisorReviewService.saveCell(actor, input: { topicId: string; rubricId: string; criterionId: string; points: number | null }, now?: Date): Promise<void>`
  - `AdvisorReviewService.saveNote(actor, input: { topicId: string; rubricId: string; note: string }, now?: Date): Promise<void>`. 앞뒤 공백을 자르고, 빈 문자열은 null 로 저장한다. 500자를 넘으면 거부하고, FINAL 이면 거부한다.
  - `saveScores` 의 마감 검사 `now > rubric.gradingDueAt` 를 단계 판정으로 바꾼다. FINAL 일 때만 "확정된 채점표입니다." 로 막는다. 전체 항목 필수 규칙은 이 폼 경로에 그대로 둔다.

- [ ] **Step 1: 테스트 추가/수정** (기존 mock 저장소에 `saveCell`, `saveNote` 를 더하고, rubric 에 `finalizedAt: null` 을 넣는다)

```ts
it("마감이 지나도 확정 전이면 폼 저장을 받는다", async () => { /* now = gradingDueAt + 1일 → resolves, repo.saveScores 가 phase "MEETING" 으로 호출 */ });
it("확정된 채점표는 폼 저장을 거부한다", async () => { /* finalizedAt 설정 → rejects AdvisorOperationError "확정된 채점표입니다." */ });
it("칸 하나만 저장할 수 있다", async () => { /* saveCell c1=7 → repo.saveCell({ criterionId: "c1", points: 7, phase: "SCORING", ... }) */ });
it("칸 저장도 배점을 넘으면 거부한다", async () => { /* c1 max 30, points 31 → rejects */ });
it("없는 항목 칸은 거부한다", async () => { /* criterionId "zz" → rejects "채점 항목을 확인해 주세요." */ });
it("프로그램이 끝나면 칸 저장을 거부한다", async () => { /* now > programEndsAt → rejects */ });
it("메모는 500자를 넘으면 거부한다", async () => { /* "가".repeat(501) → rejects */ });
it("빈 메모는 null 로 저장한다", async () => { /* "  " → repo.saveNote({ note: null }) */ });
```

기존 테스트 "채점표 마감 후 채점은 거부한다"는 규칙이 바뀌었다. 테스트를 지우지 말고 "확정 후 채점은 거부한다"로 고친다.

- [ ] **Step 2:** `npx vitest run src/modules/advisor/application/advisor-review.test.ts` → 새 테스트 FAIL
- [ ] **Step 3:** 서비스와 저장소를 구현한다. 칸 검증(정수, 0 이상, 배점 이하, 항목 존재)은 `saveScores` 와 같은 문구를 쓰고, 검증 부분은 작은 내부 함수로 나눠 함께 쓴다.
- [ ] **Step 4:** 같은 테스트와 `npx vitest run src/app/advisor tests/routes/pages/advisor-pages.test.tsx` → PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 채점 칸 단위 저장과 확정 전까지 수정"`

---

### Task 4: 진행 계산과 마감 전 점수 노출 막기

**Files:**
- Modify: `src/modules/advisor/infrastructure/prisma-advisor-workspace-query.ts` (`reviewProgress`)
- Modify: `src/app/projects/[projectId]/evaluations/page.tsx`
- Modify: `src/modules/rubric/infrastructure/prisma-program-scoreboard-query.ts` (확인만 한다. 이미 `isComplete` 로 항목 수를 세는지 보고, 그렇다면 고치지 않는다)
- Test: `src/modules/advisor/infrastructure/prisma-advisor-workspace-query.test.ts` (없으면 만든다. client 는 `groupBy`/`findMany` mock 으로 둔다)
- Test: `tests/routes/pages/` 아래 평가 화면 테스트(기존 파일이 있으면 거기에 넣고, 없으면 `evaluations-page.test.tsx` 를 만든다)

**Interfaces:**
- Consumes: Task 1 `scoringPhase`, `canSeeOtherJudges`
- Produces: `reviewProgress` 의 반환 형태는 같다. `scored` 는 **모든 항목을 채운** 위원 평가 수다. 평가별로 점수 개수와 항목 개수를 비교해서 센다.

- [ ] **Step 1: 테스트**
  - `it("칸 하나만 적은 평가는 채점한 것으로 세지 않는다")`: 항목 4개짜리 채점표에 점수 1개 → `scored: 0`
  - `it("모든 칸을 채우면 센다")`: 점수 4개 → `scored: 1`
  - 평가 화면 `it("채점 중에는 심사위원을 겸한 지도교수에게 다른 위원 점수를 숨긴다")`: 보는 사람이 그 프로그램 심사위원(ProgramJudge)이고 단계가 SCORING 이면 "외부 심사위원 점수" 카드가 보이지 않는다.
  - 평가 화면 `it("마감이 지나면 지도교수에게 심사위원 점수를 보여 준다")`
- [ ] **Step 2:** 실행 → FAIL
- [ ] **Step 3:** 구현한다. 평가 화면에서 채점표별 단계와 보는 사람의 `isJudge`(`judgedProgramWhere` 로 판정)를 구하고, `canSeeOtherJudges` 가 false 인 채점표의 심사위원 점수는 select 하지 않는다. 화면에서만 숨기지 말고 조회 단계에서 뺀다.
- [ ] **Step 4:** 실행 → PASS
- [ ] **Step 5: 커밋** — `git commit -m "fix: 칸 단위 저장에 맞춘 채점 진행 계산과 마감 전 점수 숨김"`

---

### Task 5: 채점표 확정, 확정 취소, 마감 뒤 수정 잠금

**Files:**
- Create: `src/app/advisor/_actions/rubric-finalize-actions.ts` (`"use server"`)
- Modify: `src/app/topics/_management/rubric-actions.ts`
- Test: `src/app/advisor/_actions/rubric-finalize-actions.test.ts`, `src/app/topics/_management/rubric-actions.test.ts` (없으면 만든다. prisma 와 `getCurrentActor` 는 mock 한다)

**Interfaces:**
- Produces:
  - `finalizeRubricAction(rubricId: string): Promise<{ ok: true } | { ok: false; message: string }>`
    - 관리자만 쓸 수 있다. 아니면 "관리자만 확정할 수 있습니다."
    - 마감 전이면 "마감 뒤에 확정할 수 있습니다."
    - 이미 확정됐으면 `ok: true` 로 바꾸지 않고 둔다.
    - 감사 기록 `PROGRAM_RUBRIC_FINALIZED` 를 남기고 `revalidatePath("/advisor/sheet/" + rubricId)` 를 부른다.
  - `reopenRubricAction(rubricId: string): Promise<{ ok: true } | { ok: false; message: string }>`
    - 관리자만 쓸 수 있다.
    - 프로그램 종료일이 지났으면 "끝난 프로그램은 다시 열 수 없습니다."
    - `finalizedAt` 을 null 로 하고 감사 기록 `PROGRAM_RUBRIC_REOPENED` 를 남긴다.
  - `rubric-actions.ts` 에서 `gradingDueAt` 이 이미 지난 채점표에 대해 막을 동작:
    - `updateRubricAction` 의 마감 시각 변경. 제목과 공개 대상 변경은 허용한다.
    - `createCriterionAction`, `deleteCriterionAction`, `moveCriterionAction`, `updateCriterionAction`
    - 막을 때 문구는 "마감이 지난 채점표는 고칠 수 없습니다."

- [ ] **Step 1: 테스트**
  - `it("관리자가 아니면 확정할 수 없다")`
  - `it("마감 전에는 확정할 수 없다")`
  - `it("확정하면 finalizedAt 과 감사 기록을 남긴다")`
  - `it("끝난 프로그램은 확정 취소할 수 없다")`
  - `it("마감이 지난 채점표의 마감 시각은 바꿀 수 없다")`
  - `it("마감이 지난 채점표의 제목은 바꿀 수 있다")`
  - `it("마감이 지난 채점표에 항목을 더할 수 없다")`
- [ ] **Step 2:** 실행 → FAIL
- [ ] **Step 3:** 구현한다. 잠금 검사는 `rubric-actions.ts` 안에서 쓰는 작은 함수 `assertRubricEditable(rubric: { gradingDueAt: Date }, now: Date)` 하나로 한다.
- [ ] **Step 4:** 위 테스트와 `npx vitest run tests/architecture` → PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 채점표 점수 확정과 마감 뒤 수정 잠금"`

---

### Task 6: 시트 조회와 종합 계산

**Files:**
- Create: `src/modules/advisor/domain/sheet-summary.ts` + `sheet-summary.test.ts`
- Create: `src/modules/advisor/infrastructure/prisma-scoring-sheet-query.ts` + `prisma-scoring-sheet-query.test.ts`

**Interfaces:**
- Consumes: Task 1, Task 2
- Produces:

```ts
export type SheetCell = { judgeId: string; teamId: string; criterionId: string; points: number; pointsAtDeadline: number | null; changedAfterDeadline: boolean };
export type ScoringSheet = {
  rubric: { id: string; title: string; gradingDueAt: Date; finalizedAt: Date | null; programId: string; programName: string; programEndsAt: Date; criteria: Array<{ id: string; label: string; maxPoints: number }> };
  phase: ScoringPhase;
  viewer: { id: string; isJudge: boolean; isAdmin: boolean; canSeeOthers: boolean; canFinalize: boolean };
  teams: Array<{ teamId: string; topicId: string; number: number | null; name: string; projectTitle: string }>; // 번호 순, 번호 없으면 이름 순
  judges: Array<{ id: string; name: string }>; // 보는 사람이 심사위원이면 맨 앞
  cells: SheetCell[];   // canSeeOthers 가 false 면 보는 사람 것만
  notes: Array<{ judgeId: string; teamId: string; note: string }>; // 같은 규칙
};
export async function loadScoringSheet(client: PrismaClient, input: { rubricId: string; viewerId: string; viewerRole: UserRole }, now: Date): Promise<ScoringSheet | null>;
// 보는 사람이 이 프로그램 심사위원(judgedProgramWhere)도 아니고 ADMIN 도 아니면 null. 보관·legacy 채점표도 null.
// teams 는 이 채점표가 걸린(projectTeamRubricEvaluation) 팀 중 judgedTopicWhere 조건을 만족하고 팀이 확정된 것.
// judges 는 집계표 쿼리(prisma-program-scoreboard-query.ts)가 심사위원을 고르는 기준과 같게 한다.
// canFinalize = viewerRole === "ADMIN".

export type SummaryRow = { teamId: string; totals: Array<{ judgeId: string; total: number | null; filled: number; originalTotal: number | null }>; average: number | null; gap: number | null; gapLarge: boolean };
export function summarizeSheet(sheet: Pick<ScoringSheet, "rubric" | "teams" | "judges" | "cells">): SummaryRow[];
// total: 모든 항목을 채웠을 때만 합계, 아니면 null(filled 에 채운 칸 수)
// originalTotal: 바뀐 칸이 있을 때 (바뀐 칸은 pointsAtDeadline ?? 0, 나머지는 points)의 합. 바뀐 칸이 없으면 null
// average: total 이 있는 위원만의 평균, 없으면 null
// gap: total 있는 위원이 둘 이상일 때 최대 - 최소, 아니면 null
// gapLarge: gap !== null && gap >= 만점합 * 0.2
// 결과는 teams 순서를 유지한다. 평균 정렬은 화면에서 한다.
```

- [ ] **Step 1: `summarizeSheet` 테스트**
  - `it("모든 칸을 채운 위원만 평균에 넣는다")`
  - `it("만점 100 에서 차이 20 이면 차이 큼이다")`
  - `it("차이 19 는 차이 큼이 아니다")`
  - `it("회의 중 바뀐 칸이 있으면 원래 합계를 낸다")`
  - `it("빈 칸을 회의 중 채우면 원래 합계에서 0 으로 센다")`
- [ ] **Step 2: `loadScoringSheet` 테스트** (prisma mock)
  - `it("심사위원도 관리자도 아니면 null")`
  - `it("채점 중에는 위원에게 자기 칸과 메모만 준다")`
  - `it("채점 중에도 심사위원이 아닌 관리자에게는 모두 준다")`
  - `it("정리 회의에서는 위원에게 모두 준다")`
  - `it("팀은 번호 순, 번호 없는 팀은 뒤에 이름 순")`
- [ ] **Step 3:** 실행 → FAIL
- [ ] **Step 4:** 구현한다. 비공개 필터는 조회 결과를 돌려주기 직전 한 곳에서 건다.
- [ ] **Step 5:** 실행 → PASS
- [ ] **Step 6: 커밋** — `git commit -m "feat: 채점 시트 조회와 종합 계산"`

---

### Task 7: 채점 시트 화면 (내 시트, 다른 위원 시트)

**Files:**
- Create: `src/app/advisor/sheet/[rubricId]/page.tsx`
- Create: `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx` (`"use client"`)
- Create: `src/app/advisor/_actions/scoring-sheet-actions.ts` (`"use server"`)
- Test: `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.test.tsx`

**Interfaces:**
- Consumes: Task 3 서비스, Task 6 `loadScoringSheet`, `ScoringSheet`
- Produces:
  - `saveSheetCellAction(input: { topicId: string; rubricId: string; criterionId: string; points: number | null }): Promise<{ ok: true } | { ok: false; message: string }>`. zod 로 uuid 와, 정수 또는 null 만 받는다.
  - `saveSheetNoteAction(input: { topicId: string; rubricId: string; note: string }): Promise<{ ok: true } | { ok: false; message: string }>`
  - `ScoringSheetTable` props: `{ rubricId: string; criteria: ScoringSheet["rubric"]["criteria"]; teams: ScoringSheet["teams"]; cells: SheetCell[]; notes: ...; judgeId: string; editable: boolean; phase: ScoringPhase }`

**페이지 동작**
- `?tab=` 값은 `mine`(기본), 위원 id, `summary` 다.
- `loadScoringSheet` 가 null 이면 `notFound()`.
- 위원이 아닌 관리자는 기본 탭이 `summary` 다.
- `canSeeOthers` 가 false 일 때:
  - 다른 위원 탭과 종합 탭은 이름만 보이는 비활성 탭이다.
  - 주소로 직접 들어와도 내 시트를 보여 준다.
- 화면 위 칩:
  - SCORING: 마감 시각과 "N팀 남음"
  - MEETING: "정리 회의 중"
  - FINAL: "확정됨"과 확정 시각
- 기존 `work-screen`/`page-primitives` 구성 요소를 쓴다.

**표 동작**
- 팀 칸은 고정 열이다. 팀명 링크는 `/advisor/[topicId]` 를 새 탭으로 연다.
- 점수 칸은 `inputMode="numeric"` 이다.
- blur 하거나 Enter 를 누르면, 값이 바뀌었을 때만 저장한다.
- 범위 밖이거나 숫자가 아니면 `aria-invalid` 를 켜고 빨간 칸으로 두며 저장하지 않는다.
- Enter 를 누르면 다음 팀의 같은 항목 칸으로 간다. Tab 은 브라우저 기본 동작을 쓴다.
- 줄 끝 상태: "저장 중", "저장됨", "저장 실패 · 다시 시도"(버튼).
  - 실패한 칸은 값을 유지한다.
  - `online` 이벤트가 오면 실패한 칸을 모두 다시 보낸다.
- 저장 안 된 칸이 있으면 `beforeunload` 로 경고한다.
- MEETING 에서 바뀐 칸 아래에 "원래 → 지금"을 작게 표시한다. 원래 값이 null 이면 "—" 로 쓴다.
- 합계는 입력한 칸만 더한다.
- 메모 칸은 blur 할 때 저장한다.
- `editable` 이 false 면 모두 읽기 전용이다.

- [ ] **Step 1: 테스트** (액션은 vi.mock)
  - `it("칸에서 나가면 그 칸만 저장한다")`
  - `it("배점을 넘으면 저장하지 않고 칸을 잘못된 값으로 표시한다")`
  - `it("Enter 는 다음 팀의 같은 항목으로 옮긴다")`
  - `it("저장이 실패하면 다시 시도 버튼을 보이고 누르면 다시 보낸다")`
  - `it("회의 중 바뀐 칸에 원래 값을 보인다")`: `pointsAtDeadline: 4, points: 6` → "4 → 6"
  - `it("읽기 전용이면 입력할 수 없다")`
- [ ] **Step 2:** 실행 → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** 테스트, `npm run typecheck`, `npx vitest run tests/architecture` → PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 심사위원 채점 시트 화면"`

---

### Task 8: 종합 탭과 관리자 실시간 보기

**Files:**
- Create: `src/app/advisor/sheet/[rubricId]/_components/sheet-summary-table.tsx`
- Create: `src/app/advisor/sheet/[rubricId]/_components/finalize-controls.tsx` (`"use client"`)
- Modify: `src/app/advisor/sheet/[rubricId]/page.tsx`
- Test: `src/app/advisor/sheet/[rubricId]/_components/sheet-summary-table.test.tsx`

**Interfaces:**
- Consumes: Task 5 `finalizeRubricAction`, `reopenRubricAction`; Task 6 `summarizeSheet`, `SummaryRow`

**동작**
- 열 구성: 팀/주제, 위원별 합계, 평균, 차이.
  - 위원 합계가 null 이면 흐리게 "채운칸/항목수"로 보인다.
  - `originalTotal` 이 있으면 합계 아래 "원래 N" 으로 보인다.
  - `gapLarge` 이면 "차이 큼 N" 칩을 단다.
- 기본 정렬은 평균 내림차순이고, 평균이 없는 팀은 맨 뒤에 둔다.
- 관리자에게만 위원별 진행 칩 "이름 N/M팀"을 보인다.
- 위원이 아닌 관리자이고 단계가 SCORING 이면 `<AutoRefresh intervalMs={15_000} />`.
- 확정 버튼:
  - `canFinalize` 이고 MEETING 이면 "점수 확정" 버튼. 누르면 확인 창(`confirm` 또는 기존 확인 대화상자 컴포넌트)을 띄운다.
  - `canFinalize` 이고 `finalizedAt` 이 있으며 프로그램이 끝나지 않았으면 "확정 취소" 버튼.
- 아래에 "시상은 집계표에서 적습니다"와 집계표 링크를 둔다. 집계표 경로는 `program-scoreboard-panel.tsx` 를 쓰는 화면 경로를 찾아서 쓴다.

- [ ] **Step 1: 테스트**
  - `it("평균 높은 팀부터 보인다")`
  - `it("다 채우지 않은 위원은 진행 칸 수로 보인다")`
  - `it("차이가 크면 표시한다")`
  - `it("위원에게는 확정 버튼이 없다")`
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5: 커밋** — `git commit -m "feat: 채점 종합과 점수 확정 화면"`

---

### Task 9: 심사위원 첫 화면 "지금 할 일"과 흐름

**Files:**
- Create: `src/modules/advisor/domain/judge-task.ts` + `judge-task.test.ts`
- Modify: `src/modules/advisor/infrastructure/prisma-scoring-sheet-query.ts` (`listJudgeRubrics` 추가)
- Create: `src/app/advisor/_components/judge-task-card.tsx`, `src/app/advisor/_components/judge-timeline.tsx`
- Modify: `src/app/advisor/page.tsx` (맨 위에 프로그램마다 카드 + 흐름, 기존 목록은 아래 유지)
- Modify: `src/app/dashboard/page.tsx`, `src/app/dashboard/_lib/supervisor-work.ts` (`kind` 에 `"JUDGING"` 추가, href 는 시트)
- Test: `tests/routes/pages/advisor-pages.test.tsx`, `tests/routes/pages/dashboard-page.test.tsx` 에 항목 추가

**Interfaces:**

```ts
export type JudgeRubricStatus = { rubricId: string; title: string; gradingDueAt: Date; phase: ScoringPhase; totalTeams: number; completeTeams: number; filledCells: number };
export type JudgeTask =
  | { kind: "UPCOMING"; rubricId: string; title: string; dueAt: Date }
  | { kind: "SCORE"; rubricId: string; title: string; dueAt: Date; remaining: number; total: number }
  | { kind: "DONE_EARLY"; rubricId: string; title: string; dueAt: Date }
  | { kind: "MEETING"; rubricId: string; title: string }
  | { kind: "FINISHED" };
export function nextJudgeTask(rubrics: JudgeRubricStatus[], now: Date): JudgeTask;
export async function listJudgeRubrics(client: PrismaClient, viewerId: string, now: Date): Promise<Array<{ programId: string; programName: string; programEndsAt: Date; rubrics: JudgeRubricStatus[] }>>;
```

**`nextJudgeTask` 규칙.** FINAL 이 아닌 채점표 중에서 MEETING 을 먼저 보고, 그다음 마감이 가장 가까운 SCORING 을 본다.
1. MEETING 이 있으면 MEETING.
2. SCORING 이고 `filledCells === 0` 이며 마감 날짜(Asia/Seoul)가 오늘이 아니면 UPCOMING. 스펙의 4번 규칙을 1번보다 먼저 본다. 그래야 내일 심사가 "N팀 남음"으로 보이지 않는다.
3. SCORING 이고 `completeTeams < totalTeams` 이면 SCORE.
4. SCORING 이고 다 채웠으면 DONE_EARLY.
5. 남은 게 없으면 FINISHED.

**카드 문구**
- SCORE: "{title} · {total}팀 중 {remaining}팀 남음 · {마감}" + [채점 시트 열기]
- DONE_EARLY: "다 채웠습니다. 마감 전까지 고칠 수 있어요" + [시트 보기]
- MEETING: "정리 회의 중" + [종합 보기]
- UPCOMING: "다음 심사 · {날짜}" + [채점 시트 열기]
- FINISHED: "심사가 끝났습니다"

**흐름**: 채점표마다 "마감"과 "확정" 두 점을 시간순으로 놓고, 프로그램 종료를 마지막에 둔다. 지난 점, 현재 점, 다음 점은 모양으로 구분한다.

**대시보드**: 교수가 그 프로그램 심사위원이고, `nextJudgeTask` 가 FINISHED 도 UPCOMING 도 아니면 맨 위에 같은 카드를 보인다. `supervisor-work` 에는 SCORE 인 것만 `JUDGING` 항목으로 넣는다.

- [ ] **Step 1: `nextJudgeTask` 테스트** (각 규칙 하나씩, 그리고 "내일 마감, 한 칸도 안 채움 → UPCOMING", "오늘 마감, 한 칸도 안 채움 → SCORE")
- [ ] **Step 2: 화면 테스트**
  - `it("심사 중인 위원에게 지금 할 일 카드를 보인다")`: "채점 시트 열기" 링크의 href 가 `/advisor/sheet/<id>`
  - `it("심사위원인 교수의 대시보드 맨 위에 카드를 보인다")`
- [ ] **Step 3:** FAIL 확인 → 구현 → PASS 확인
- [ ] **Step 4: 커밋** — `git commit -m "feat: 심사위원 첫 화면 지금 할 일과 흐름"`

---

### Task 10: 전체 확인과 로컬 화면 확인

- [ ] **Step 1:** `npm run typecheck && npm run lint && npx vitest run` → 모두 통과. 실패하면 이번 변경과 무관한 실패인지 원래 상태에서 다시 확인하고 보고한다.
- [ ] **Step 2:** `git status` 로 빠진 파일이 없는지 확인한다.
- [ ] **Step 3:** 로컬 개발 서버(목 로그인)를 띄운다. 심사위원 둘과 관리자로 다음 흐름을 직접 확인하고 스크린샷을 남긴다.
  - 첫 화면 카드 → 시트에서 입력(Tab, Enter, 잘못된 값)
  - 다른 위원 탭이 잠겨 있는지
  - DB 에서 `gradingDueAt` 을 과거로 바꾼 뒤 정리 회의 단계에서 수정 → "4 → 6" 표시
  - 종합 → 점수 확정 → 읽기 전용
- [ ] **Step 4:** 사용자가 로컬에서 확인한 뒤에만 PR 을 만든다. PR 제목과 본문은 짧고 명사 위주로 쓴다.
