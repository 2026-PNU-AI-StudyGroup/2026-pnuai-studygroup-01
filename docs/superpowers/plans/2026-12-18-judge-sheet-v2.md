# 채점 시트 2차 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 심사위원은 엑셀 같은 시트에 적고 저장 버튼 하나로 저장하며, 관리자는 "심사 취합" 화면에서 위원별 합계를 보고 회의 뒤 고친다.

**Architecture:** 기존 브랜치(feat/judge-scoring-sheet)의 시트 위에서 고친다. 칸별 자동 저장과 "마감 뒤 위원 수정" 장치를 걷어 내고, 바뀐 칸을 한 번에 받는 저장 액션, 위원 합계 조정 필드 `AdvisorEvaluation.adjustedTotal`, 관리자 전용 취합 화면을 더한다.

**Tech Stack:** Next.js 16 App Router(RSC + server actions), Prisma 7, PostgreSQL, zod, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-18-judge-sheet-v2-design.md` (고치는 대상: `docs/superpowers/specs/2026-12-17-judge-scoring-sheet-design.md`)

## Global Constraints

- 새 한국어 문구는 모두 `src/shared/i18n/ui-messages.en.json` 에 영어와 함께 넣는다. `tests/architecture` 가 검사한다.
- 화면 글은 칩과 짧은 줄. 설명 문장 없음. 가운뎃점(·)은 쓰고 긴 줄표(—)는 쓰지 않는다.
- 버튼 글: "저장", "결과 확정", "확정 취소".
- 커밋 메시지는 한국어, `Co-Authored-By` 와 `#숫자` 를 넣지 않는다.
- 절대 커밋하지 않는 것: `.env*`, `next-env.d.ts`, `.superpowers/`, `.claude/`, `scripts/rehearsal-seed.local.ts`.
- 기존 권한 검사(이 프로그램의 심사위원인지, 공개된 확정 팀인지, `project_program` 행 `FOR UPDATE` 잠금)는 그대로 둔다.
- 마감 비교는 지금 기준을 따른다: `now > gradingDueAt` 이면 마감 뒤(같은 순간은 마감 전).
- 확인 명령: `npx tsc --noEmit`, `npx vitest run <경로>`, 마지막에 `npx vitest run tests/architecture`.

## Review Focus

- 잘못된 칸(만점 초과, 소수, 음수)이 하나라도 있으면 저장 버튼이 꺼지고 아무 칸도 보내지 않는다. → Task 3 테스트
- 저장 안 한 칸이 있는 채로 마감이 지나 저장하면 "마감된 채점표입니다."가 뜨고, 적어 둔 값은 화면에 남는다. → Task 3 테스트
- 관리자가 점수가 하나도 없는 위원의 합계를 고치면 평가 행이 새로 생기고, 그 위원은 여전히 "저장 안 함"으로 센다. → Task 5 테스트
- 엑셀에서 붙여넣은 블록이 시트보다 크면 넘치는 부분은 버리고, 숫자가 아닌 값은 빨간 칸으로 남는다. → Task 3 테스트
- 심사위원이면서 관리자인 사람은 마감 전 취합 화면에서 다른 위원 점수를 보지 못한다. → Task 5 테스트

---

### Task 1: 저장 규칙과 데이터

마감 뒤 위원 수정 장치를 걷어 내고, 시트 저장을 "바뀐 칸 한 번에"로 바꾸고, 합계 조정 필드를 더한다.

**Files:**
- Create: `prisma/migrations/20261218000000_judge_sheet_v2/migration.sql`
- Modify: `prisma/schema.prisma`
- Modify: `src/modules/advisor/domain/scoring-phase.ts` (+ test)
- Modify: `src/modules/advisor/application/advisor-review.ts` (+ test)
- Modify: `src/modules/advisor/infrastructure/prisma-advisor-review-repository.ts`
- Modify: `src/app/advisor/_actions/scoring-sheet-actions.ts`

**Interfaces:**
- Produces:
  - 스키마: `AdvisorEvaluation.adjustedTotal Int?` (주석: 관리자가 회의 뒤 고친 위원 합계. 비면 항목 점수 합). `AdvisorScore.pointsAtDeadline`, `changedAfterDeadline` 삭제.
  - `AdvisorReviewService.saveSheet(actor: CurrentActor, input: { rubricId: string; cells: Array<{ topicId: string; criterionId: string; points: number | null }>; notes: Array<{ topicId: string; note: string }> }, now?: Date): Promise<void>`
  - `AdvisorReviewRepository.saveSheet(input: { advisorId: string; rubricId: string; cells: Array<{ teamId: string; criterionId: string; points: number | null }>; notes: Array<{ teamId: string; note: string | null }> }): Promise<void>` (한 트랜잭션, 프로그램 행 잠금, `points: null` 은 그 점수 행 삭제)
  - 서버 액션 `saveSheetAction(input: { rubricId: string; cells: ...; notes: ... }): Promise<{ ok: true } | { ok: false; message: string }>` in `scoring-sheet-actions.ts`. `saveSheetCellAction`, `saveSheetNoteAction` 은 삭제.
  - `AdvisorReviewService.saveCell`, `saveNote`, `nextScoreRecord`, `StoredScore`, `ScoreWrite` 삭제.

- [ ] **Step 1: 실패하는 테스트** (`advisor-review.test.ts`)
  - `saveSheet` 가 마감 전에는 칸 여러 개와 메모를 저장소 `saveSheet` 한 번으로 넘긴다(teamId 로 바꿔서).
  - `now > gradingDueAt` 이면 `"마감된 채점표입니다."` 로 거부하고 저장소를 부르지 않는다. `finalizedAt` 이 있거나 프로그램이 끝났으면 `"확정된 채점표입니다."`.
  - 칸 하나라도 배점 밖이면 `"점수는 0부터 항목 배점까지만 입력할 수 있습니다."` 로 전부 거부.
  - 메모 501자는 `"메모는 500자까지 쓸 수 있습니다."`.
  - 한 번의 저장에 이 위원이 맡지 않은 topicId 가 섞이면 `"심사하는 프로그램의 프로젝트가 아닙니다."` 로 전부 거부.
  - 기존 `saveScores`(팀 화면 폼)도 마감 뒤에는 `"마감된 채점표입니다."` 로 거부한다(지금은 MEETING 에 허용).
- [ ] **Step 2:** `npx vitest run src/modules/advisor/application/advisor-review.test.ts` → FAIL
- [ ] **Step 3:** 구현. 단계 판정은 `scoringPhase` 를 그대로 쓰고 `SCORING` 만 저장 허용. 저장소는 `saveScores` 와 같은 잠금 방식. 마이그레이션은 두 열 삭제와 `adjustedTotal` 추가. `scoring-phase.test.ts` 에서 `nextScoreRecord` 테스트 삭제.
- [ ] **Step 4:** `npx prisma migrate dev` 를 쓰지 말고 `npx prisma migrate deploy` 로 로컬 DB 에 적용, `npm run db:generate`, `npx tsc --noEmit`, 위 테스트와 `src/modules/advisor` 전체 PASS. 타입 오류가 시트 화면 쪽에서 나면 그 파일은 Task 3 에서 다시 쓰므로 컴파일만 되게 최소로 고친다.
- [ ] **Step 5: 커밋** `fix: 시트 저장을 한 번에, 마감 뒤 위원 수정 제거`

### Task 2: 위원 합계 한 곳에서

**Files:**
- Create: `src/modules/advisor/domain/judge-total.ts` (+ test)
- Modify: `src/modules/rubric/infrastructure/prisma-program-scoreboard-query.ts` (+ test)
- Modify: `src/app/projects/[projectId]/evaluations/page.tsx` (+ `tests/routes/pages/evaluations-page.test.tsx`)

**Interfaces:**
- Produces: `judgeTotal(points: number[], adjustedTotal: number | null): number` (조정값이 있으면 그것, 없으면 합)

- [ ] **Step 1: 실패하는 테스트**: `judgeTotal([3,4], null) === 7`, `judgeTotal([3,4], 10) === 10`, `judgeTotal([], 12) === 12`. 집계표 질의 테스트: `adjustedTotal` 이 있는 평가는 위원 합계와 평균에 조정값을 쓴다. 평가 화면 테스트: 외부 심사위원 점수 칸에 조정값이 보인다.
- [ ] **Step 2:** 해당 테스트 FAIL 확인
- [ ] **Step 3:** 두 곳의 `scores` select 에 `adjustedTotal` 을 더하고 합계 계산을 `judgeTotal` 로 바꾼다. 집계표의 "완료" 기준(모든 항목 채움)은 조정값이 있으면 완료로 본다.
- [ ] **Step 4:** 테스트 PASS, `npx tsc --noEmit`
- [ ] **Step 5: 커밋** `feat: 위원 합계에 관리자 조정값 반영`

### Task 3: 심사위원 시트 화면

목업: `.superpowers/mockup/sheet-v2.html` ①. 스펙 "1. 심사위원 시트" 그대로.

**Files:**
- Rewrite: `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx` (+ test)
- Rewrite: `src/app/advisor/sheet/[rubricId]/page.tsx`
- Modify: `src/modules/advisor/infrastructure/prisma-scoring-sheet-query.ts` (+ test), `src/modules/advisor/domain/sheet-summary.ts`
- Delete: `src/app/advisor/sheet/[rubricId]/_components/sheet-summary-table.tsx` (+ test), `summarizeSheet`
- Modify: `src/shared/i18n/ui-messages.en.json`

**Interfaces:**
- Consumes: `saveSheetAction` (Task 1), `listJudgeRubrics` (기존, 시트 탭용), `setSheetDirty`/`UnsavedGuardLink` (기존)
- Produces: `loadScoringSheet` 는 위원 본인 칸과 메모만 돌려준다. 보는 사람이 그 프로그램 심사위원이 아니면 `null`(관리자도). `ScoringSheet.cells` 의 `SheetCell` 은 `{ judgeId, teamId, criterionId, points }`. `viewer` 에서 `canSeeOthers`, `canFinalize` 삭제.

- [ ] **Step 1: 실패하는 테스트** (`scoring-sheet-table.test.tsx`)
  - 칸에 값을 넣으면 노란 표시와 "저장 안 한 칸 1", 합계 열과 오른쪽 순위가 바로 바뀐다.
  - 만점 초과 값이 있으면 칸이 `aria-invalid="true"` 이고 저장 버튼이 `disabled`.
  - 저장을 누르면 `saveSheetAction` 이 바뀐 칸만 받는다(안 바꾼 칸은 없음, 지운 칸은 `points: null`).
  - 저장 성공, 모두 채움: "저장했습니다 · 다 채웠습니다" 줄. 일부 빔: "저장했습니다 · 3칸 비었음 · 비운 칸은 0점".
  - 저장 실패(`{ ok: false, message: "마감된 채점표입니다." }`): 메시지를 보이고 입력값과 노란 표시를 유지한다.
  - 방향키 오른쪽, 아래, Enter(아래), Tab(오른쪽)이 다음 점수 칸으로 초점을 옮긴다.
  - 붙여넣기 "8\t9\n7\t6" 을 첫 칸에 하면 2×2 가 채워진다. 마지막 열에서 붙이면 넘치는 열은 버린다. "abc" 는 그 칸에 들어가 빨갛게 된다.
  - `editable={false}`(마감 뒤)면 입력 칸이 없고 저장 버튼도 없다.
  - 바뀐 칸이 생기면 `setSheetDirty(true)`, 저장 성공 뒤 `setSheetDirty(false)` 가 불린다(떠나기 경고).
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현.
  - 표: 행 번호, 팀(누르면 `/advisor/[topicId]` 새 탭, 지금 동작), 프로젝트, 항목 열(머리에 만점), 합계, 메모. 칸은 `<input inputMode="numeric">`.
  - 오른쪽 정리 칸: "N / M칸" 진행 막대와 합계 순위. 좁은 화면(`@container` 기준 900px 미만)에서는 시트 아래로.
  - 위쪽 줄: 제목, 프로그램 이름, 마감 칩(마감 전: "마감 {날짜시각}", 마감 뒤: "마감됨 · 결과는 관리자가 정리합니다", 확정: "확정됨"), "저장 안 한 칸 N" 칩, 저장 버튼.
  - 시트 아래 탭: `listJudgeRubrics` 로 이 위원의 채점표를 마감 순으로, 탭마다 마감 날짜. 지금 탭 강조. 이동은 `UnsavedGuardLink`.
  - 저장 안 한 칸이 있으면 `setSheetDirty(true)`.
  - 다른 위원 탭, 종합 탭, "심사 목록" 버튼, 확정 버튼은 이 화면에서 뺀다.
  - 관리자이지만 심사위원이 아니면 `/admin/judging/[rubricId]` 로 `redirect`.
- [ ] **Step 4:** 테스트 PASS, `npx tsc --noEmit`, `npx vitest run tests/architecture`
- [ ] **Step 5: 커밋** `feat: 엑셀 같은 채점 시트와 저장 버튼`

### Task 4: 들어오면 바로 시트, 메뉴

**Files:**
- Modify: `src/modules/advisor/infrastructure/prisma-advisor-landing-query.ts` (+ test)
- Create: `src/app/advisor/sheet/page.tsx`
- Modify: `src/app/page.tsx`, `src/app/_components/app-shell.tsx`
- Modify: `src/app/advisor/page.tsx`, `src/app/dashboard/page.tsx`, `src/app/dashboard/_lib/supervisor-work.ts` (+ 관련 테스트)
- Delete: `src/app/_components/judge-task-card.tsx`, `src/app/advisor/_components/judge-timeline.tsx`, `src/modules/advisor/domain/judge-task.ts` (+ test). `JudgeRubricStatus` 타입은 `prisma-scoring-sheet-query.ts` 로 옮긴다.

**Interfaces:**
- Produces:
  - `findTodaySheetPath(client, userId: string, now: Date): Promise<string | null>`: 이 사람이 심사하는 진행 중 프로그램(`judgedProgramWhere` 와 `endsAt >= now`)의 채점표 중 `finalizedAt` 없고, `now <= gradingDueAt` 이고, `gradingDueAt` 의 한국 시간 날짜가 `now` 의 한국 시간 날짜와 같은 것 가운데 마감이 가장 이른 것의 `/advisor/sheet/{id}`. 없으면 null.
  - `findJudgeSheetPath(client, userId, now): Promise<string | null>`: 위 조건에서 "오늘" 조건만 뺀 것(마감 전 중 가장 이른 것), 없으면 마감이 가장 최근인 채점표, 그것도 없으면 null.

- [ ] **Step 1: 실패하는 테스트**
  - `findTodaySheetPath`: 오늘 15:00 마감(지금 10:00 KST) → 그 경로. 오늘 마감이 이미 지남 → null. 내일 마감 → null. 확정됨 → null. 한국 시간 자정 경계: 지금 UTC 15:30(KST 00:30 다음날)과 KST 다음날 13:00 마감 → 경로.
  - `/` 페이지: 교수, 외부 심사위원, 관리자 모두 오늘 시트가 있으면 그리로 `redirect`. `next` 파라미터가 있으면 그게 먼저. 없으면 기존 경로(`tests/routes/pages` 의 해당 테스트).
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현.
  - `src/app/page.tsx`: `next` 처리 바로 뒤, 역할 분기 앞에서 학생이 아니면 `findTodaySheetPath` 를 보고 있으면 redirect.
  - `src/app/advisor/sheet/page.tsx`: `findJudgeSheetPath` 결과로 redirect, null 이면 `/advisor`.
  - 메뉴 "심사" 링크를 `/advisor/sheet` 로. 활성 판정은 `/advisor` 로 시작하는 경로 전체.
  - `/advisor` 의 할 일 카드와 타임라인 제거(팀 목록은 남김). 대시보드의 심사 카드 제거. `supervisor-work.ts` 의 심사 할 일은 `nextJudgeTask` 에 기대면 제거, 아니면 두되 링크를 `/advisor/sheet` 로.
- [ ] **Step 4:** 테스트 PASS, `npx tsc --noEmit`
- [ ] **Step 5: 커밋** `feat: 심사날엔 들어오면 바로 채점 시트`

### Task 5: 관리자 심사 취합

목업: `.superpowers/mockup/sheet-v2.html` ②. 스펙 "3. 관리자 심사 취합"과 "점검 뒤 정한 것" 그대로.

**Files:**
- Create: `src/modules/advisor/domain/judging-board.ts` (+ test)
- Create: `src/modules/advisor/infrastructure/prisma-judging-board-query.ts` (+ test)
- Create: `src/app/admin/judging/page.tsx`, `src/app/admin/judging/[rubricId]/page.tsx`
- Create: `src/app/admin/judging/[rubricId]/_components/judging-board-table.tsx` (+ test)
- Create: `src/app/admin/judging/_actions/judging-actions.ts` (+ test)
- Move: `src/app/advisor/sheet/[rubricId]/_components/finalize-controls.tsx` → `src/app/admin/judging/[rubricId]/_components/finalize-controls.tsx`; `rubric-finalize-actions.ts` 의 `revalidatePath` 를 새 경로로
- Modify: `src/app/_components/app-shell.tsx` (ADMIN 메뉴 "심사 취합", 영어 "Judging results"), `src/app/topics/_management/rubric-manager.tsx` (+ test, 링크를 `/admin/judging/{id}` 로)
- Modify: `src/shared/i18n/ui-messages.en.json`

**Interfaces:**
- Consumes: `judgeTotal` (Task 2), `scoringPhase` (기존), `finalizeRubricAction`/`reopenRubricAction` (기존)
- Produces:
  - `summarizeJudging(input: { criteria: Array<{ id: string; maxPoints: number }>; teams: Array<{ teamId: string }>; judges: Array<{ id: string }>; evaluations: Array<{ judgeId: string; teamId: string; adjustedTotal: number | null; scores: Array<{ criterionId: string; points: number; updatedAt: Date }> }> }): { rows: Array<{ teamId: string; cells: Array<{ judgeId: string; total: number; original: number; adjusted: boolean }>; average: number; rank: number }>; judges: Array<{ judgeId: string; savedAt: Date | null; filled: number; totalCells: number }> }`
    - `original` = 그 팀 채운 항목 합(없으면 0), `total = judgeTotal(points, adjustedTotal)`, `adjusted = adjustedTotal !== null`
    - `average` = 위원 전원의 `total` 합 / 위원 수(위원 0명이면 0)
    - `rank` = 평균 높은 순, 같으면 같은 순위(1, 2, 2, 4)
    - `savedAt` = 그 위원의 이 채점표 점수 `updatedAt` 최댓값, 점수가 없으면 null(조정값만 있는 행은 세지 않음)
  - `loadJudgingBoard(client, input: { rubricId: string; viewerId: string; viewerRole: UserRole }, now: Date)`: 관리자 아니면 null. 팀과 위원 기준은 `loadScoringSheet` 와 같다. 보는 관리자가 그 프로그램 심사위원이고 `phase === "SCORING"` 이면 점수 없이 `locked: true`.
  - `saveAdjustedTotalsAction(input: { rubricId: string; entries: Array<{ teamId: string; judgeId: string; total: number | null }> }): Promise<{ ok: true } | { ok: false; message: string }>`: 관리자만, 프로그램 행 잠금, `phase === "MEETING"` 일 때만, `total` 은 0..항목 배점 합 정수. `null` 이거나 원래 합과 같으면 `adjustedTotal = null`. 평가 행이 없으면 만든다. 감사 기록은 `PROGRAM_RUBRIC_UPDATED` 에 `{ rubricId, adjustedTotals: entries.length }`.

- [ ] **Step 1: 실패하는 테스트**
  - `summarizeJudging`: 위원 3명 중 1명 점수 없음 → 그 칸 0, 평균은 3으로 나눔, 그 위원 `savedAt` null. 조정값 27, 원래 24 → `total 27, original 24, adjusted true`. 동점 순위 1, 2, 2, 4. 조정값만 있는 위원은 `savedAt` null.
  - 질의: 관리자 아니면 null. 심사위원 겸 관리자는 마감 전 `locked`. 심사위원 아닌 관리자는 마감 전에도 점수를 본다.
  - 액션: 관리자 아님 거부 `"관리자만 고칠 수 있습니다."`. 마감 전 `"마감 뒤에 고칠 수 있습니다."`. 확정 뒤 `"확정된 채점표입니다."`. 범위 밖 `"합계는 0부터 만점까지입니다."`. 원래 합과 같은 값 → `adjustedTotal` null. 평가 행 없는 위원 → 행 생성.
  - 표: 칸을 고치면 노란 표시, "원래 24" 표시, 저장 버튼으로 바뀐 칸만 보냄. 마감 전이면 입력 칸 없음. 확정 확인 창 문구에 "저장 안 한 위원 1명" 포함.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현.
  - `/admin/judging`: 관리자 아니면 `/topics`. 진행 중 프로그램의 채점표 중 확정 전이고 마감이 가장 가까운 것으로 redirect, 없으면 가장 최근 채점표, 없으면 "진행 중인 심사가 없습니다." 빈 상태.
  - `/admin/judging/[rubricId]`: 위쪽(제목, 상태 칩 "마감 {시각}" / "마감 지남 · 회의 중" / "확정됨", 저장, 결과 확정·확정 취소), 위원 상태 줄("저장함 · {시각} · 12/20칸" / "저장 안 함 · 0점"), 총합표(팀, 프로젝트, 위원별 합계, 평균 소수 첫째 자리, 순위), 아래 탭(그 프로그램 채점표들). 마감 전에는 `AutoRefresh` 15초. `locked` 면 "마감 뒤에 열립니다."만.
  - 고친 칸은 노란 바탕과 "원래 {n}", 키보드 이동은 Task 3 과 같은 방향키·Enter·Tab.
- [ ] **Step 4:** 테스트 PASS, `npx tsc --noEmit`, `npx vitest run tests/architecture`
- [ ] **Step 5: 커밋** `feat: 관리자 심사 취합 화면`

### Task 6: 최종 제출

스펙 "6. 최종 제출" 그대로. Task 3, 4, 5 위에 얹는다.

**Files:**
- Create: `prisma/migrations/20261218000100_judge_rubric_submission/migration.sql`, Modify: `prisma/schema.prisma`
- Modify: `src/modules/advisor/application/advisor-review.ts` (+ test), `src/modules/advisor/infrastructure/prisma-advisor-review-repository.ts`
- Modify: `src/app/advisor/_actions/scoring-sheet-actions.ts`, `src/app/advisor/sheet/[rubricId]/page.tsx`, `_components/scoring-sheet-table.tsx` (+ test)
- Modify: `src/modules/advisor/infrastructure/prisma-scoring-sheet-query.ts`, `prisma-advisor-landing-query.ts` (+ tests)
- Modify: `src/modules/advisor/domain/judging-board.ts`, `prisma-judging-board-query.ts`, `src/app/admin/judging/**` (+ tests)
- Modify: `src/shared/i18n/ui-messages.en.json`

**Interfaces:**
- Produces:
  - 모델 `JudgeRubricSubmission { id String @id @default(uuid()); rubricId String; judgeId String; submittedAt DateTime @default(now()); @@unique([rubricId, judgeId]) }` (채점표, 사용자 삭제 시 Cascade)
  - `AdvisorReviewService.submitSheet(actor, input: { rubricId: string }, now?): Promise<void>`: SCORING 단계, 이 위원이 맡은 모든 팀의 모든 항목이 저장돼 있어야 함. 아니면 `"모든 칸을 채우고 저장한 뒤 제출할 수 있습니다."`. 이미 제출했으면 그대로 성공.
  - `saveSheet`, `saveScores` 는 제출한 위원이면 `"제출한 채점표입니다."` 로 거부(잠금 뒤 다시 확인).
  - 액션 `submitSheetAction(rubricId: string)`, `reopenSubmissionAction(input: { rubricId: string; judgeId: string })`(관리자만, 마감 전만, 아니면 `"마감 전에만 제출을 취소할 수 있습니다."`)
  - `ScoringSheet.submittedAt: Date | null`, `summarizeJudging` 의 judges 항목에 `submittedAt: Date | null`

- [ ] **Step 1: 실패하는 테스트**
  - 서비스: 빈 칸이 있으면 제출 거부, 다 채우면 제출, 제출 뒤 `saveSheet` 거부 "제출한 채점표입니다.", 마감 뒤 제출 거부 "마감된 채점표입니다.".
  - 시트: 단계 표시가 빈 칸 있음 → ①, 다 채움+저장 안 함 → ②, 다 저장 → ③ 강조. 최종 제출 버튼은 ③ 일 때만 켜짐. 확인 후 `submitSheetAction` 호출. `submittedAt` 이 있으면 "심사가 완료되었습니다"와 "고생 많으셨습니다"가 보이고 입력 칸이 없다.
  - 취합: 제출한 위원 상태 "제출함", 관리자 "제출 취소"는 마감 전에만 보인다. 확정 확인 창은 "제출 안 한 위원 N명".
  - `findTodaySheetPath`: 제출한 채점표는 null.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. 제출과 제출 취소는 저장과 같은 프로그램 행 잠금을 잡는다. 감사 기록은 남기지 않는다.
- [ ] **Step 4:** `npx prisma migrate deploy`(로컬), `npm run db:generate`, `npx tsc --noEmit`, 관련 테스트와 `tests/architecture` PASS
- [ ] **Step 5: 커밋** `feat: 심사 최종 제출과 완료 화면`
