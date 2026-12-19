# 프로그램 첫 화면(대분류 카드) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그인 뒤 첫 화면을 "내 프로그램 + 대분류 카드" 화면(`/programs`)으로 바꾸고, 대분류를 누르면 그 안 프로그램을 연도별로 보여 주며, 프로그램마다 가로 배너를 올릴 수 있게 한다.

**Architecture:** 순수 함수(`program-showcase.ts`)가 상태·정렬·묶음을 정하고, Prisma 조회 한 곳(`prisma-program-showcase-query.ts`)이 고정 개수 쿼리로 재료를 모은다. 배너는 신청서 양식(`APPLICATION_FORM`)과 같은 프로그램 범위 업로드 흐름에 `PROGRAM_BANNER` 목적을 더해 저장하고 기존 `/api/files/[fileId]` 로 내려준다.

**Tech Stack:** Next.js 16 App Router(RSC), Prisma 7 + PostgreSQL, MinIO(S3), vitest + Testing Library, zod.

**Spec:** `docs/superpowers/specs/2026-12-18-program-showcase-design.md`

## Global Constraints

- 모든 한글 화면 문구는 `src/shared/i18n/ui-messages.en.json` 에 영어 짝을 둔다(`npm run test:architecture` 의 ui-localization 이 잡는다).
- 문구에 긴 줄표(—) 금지, 가운뎃점(·) 사용. 설명 문장 대신 칩과 짧은 줄.
- `"use server"` 파일은 async 함수만 export 한다(초기 상태 객체 export 금지, server-action-exports 테스트).
- 상태: `now < startsAt` → `"upcoming"`(곧 시작), `startsAt ≤ now < endsAt` → `"live"`(진행 중), 그 밖 → `"ended"`(종료).
- 보이는 범위: 관리자는 모든 프로그램, 그 밖은 `isPublic = true` 만.
- 배너: PNG·JPEG·WebP, 5MB(5 * 1024 * 1024) 이하, 관리자만 올림. 카드 비율 2:1, `object-fit: cover`.
- 내 프로그램 최대 4장. 종료된 것은 맨 뒤.
- 커밋 메시지는 한국어, `Co-Authored-By` 와 `#숫자` 를 넣지 않는다. `git stash` 금지. `next-env.d.ts`, `scripts/rehearsal-seed.local.ts`, `.superpowers/`, `.claude/` 는 커밋하지 않는다.
- 단위 테스트: `npx vitest run <path>`. 전체 확인: `npm run typecheck && npm test`.

## Review Focus

1. 이름에 공백·괄호·슬래시가 든 대분류("인공지능(AI)분야 첨단산업 인재양성 부트캠프") 로 들어가고 나와도 같은 대분류가 열린다. → Task 5 페이지 테스트.
2. 학생이 비공개 프로그램 배너 파일 id 를 직접 열면 404. → Task 1 serve 테스트.
3. 배너를 바꾸거나 프로그램을 지우면 이전 `stored_file` 행이 지워진다(트리거). → Task 1 통합 테스트.
4. 대분류에 보이는 프로그램이 하나도 없으면 첫 화면에서 빠지고, 그 대분류 주소는 404. → Task 3 단위 테스트, Task 5 페이지 테스트.
5. 진행 중인 팀이 있는 학생과 교수는 여전히 `/dashboard` 로 가고, 심사날 시트·자문위원·`next` 복귀가 먼저다. → Task 6 테스트.

---

### Task 1: 배너 저장 칸과 업로드·내려받기

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261219000000_program_banner/migration.sql`
- Modify: `src/modules/file/domain/upload-policy.ts`
- Modify: `src/app/api/uploads/presign/route.ts`
- Modify: `src/modules/file/application/manage-upload.ts`
- Modify: `src/modules/file/ui/upload-file.ts`(목적별 크기·문구 분기에 `PROGRAM_BANNER` 추가)
- Modify: `src/app/api/files/_lib/serve-stored-file.ts`
- Create: `src/modules/project-program/infrastructure/prisma-program-banner.ts`
- Test: `src/modules/file/domain/upload-policy.test.ts`(있으면 추가), `src/modules/file/application/manage-upload.test.ts`(있으면 추가), `src/modules/project-program/infrastructure/prisma-program-banner.integration.test.ts`

**Interfaces:**
- Produces: `ProjectProgram.bannerFileId: string | null`, 관계 `banner StoredFile? @relation("ProgramBanner", …, onDelete: SetNull)`, StoredFile 쪽 `bannerFor ProjectProgram? @relation("ProgramBanner")`.
- Produces: `PROGRAM_BANNER_MAX_BYTES = 5 * 1024 * 1024` (upload-policy).
- Produces: `setProgramBanner(client: PrismaClient, programId: string, input: { fileId: string | null; ownerId: string }): Promise<boolean>` — `fileId` 가 있으면 붙이고 바꾸며, `null` 이면 지운다.
- Produces: 클라이언트는 `uploadStoredFile({ programId, purpose: "PROGRAM_BANNER" }, file)` 로 올린다.

- [ ] **Step 1: 스키마**
  - `enum FilePurpose`, `enum UploadConsumer` 에 `PROGRAM_BANNER`.
  - `ProjectProgram` 에 `bannerFileId String? @unique` 와 위 관계.
  - `npm run db:generate`.
- [ ] **Step 2: 마이그레이션 SQL** (`20261214000100_program_application_form/migration.sql` 을 본뜬다)
  - 두 enum 에 값 추가.
  - 칸, 유일 색인, FK(`ON DELETE SET NULL`).
  - `stored_file_scope_consistent`, `stored_file_purpose_consumer_consistent` 를 지우고 `PROGRAM_BANNER` 를 넣어 다시 만든다. 팀 없는 목적은 `('ANNOUNCEMENT','APPLICATION_FORM','PROGRAM_BANNER')`.
  - 트리거 함수 `delete_replaced_program_banner()`: `OLD."bannerFileId"` 가 있고 지움이거나 값이 바뀌면 `stored_file` 행을 지운다. 트리거 이름은 `project_program_banner_cleanup` 이고 `AFTER UPDATE OF "bannerFileId" OR DELETE ON "project_program"`.
  - 로컬 DB 에 `npx prisma migrate deploy` 로 적용되는지 본다.
- [ ] **Step 3: 실패하는 테스트**
  - upload-policy: `PROGRAM_BANNER` 로 `image/png` 1MB 는 통과한다. `image/png` 6MB 는 `InvalidUploadError`. `application/pdf` 는 `InvalidUploadError`.
  - manage-upload: 학생 actor 가 `{ programId, purpose: "PROGRAM_BANNER" }` 로 만들면 `UploadNotFoundError`. 관리자는 objectKey 가 `programs/<programId>/banners/<actorId>/files/<id>` 로 시작한다.
  - complete 단계는 `matchesDeclaredImageType` 로 첫 바이트를 본다. PNG 로 속인 텍스트는 거절한다.
- [ ] **Step 4: 구현**
  - upload-policy: 형식 집합 `RASTER_IMAGE_TYPES` 와 크기 한도.
  - presign zod: 두 enum 에 `PROGRAM_BANNER` 를 더하고, 범위 규칙은 APPLICATION_FORM 과 같다(`programId` 있음, `teamId` 없음).
  - manage-upload: `actor.role !== "ADMIN"` 이면 `UploadNotFoundError`. objectKey 와 staging 경로는 `programs/${programId}/banners/${actor.id}` 이다.
- [ ] **Step 5: `setProgramBanner`** (`prisma-program-applications.ts` 의 `attachFormFile` 와 `updateApplicationFormSettings` 를 본뜬다)
  - 붙이는 조건: `ownerId`, `purpose='PROGRAM_BANNER'`, `consumer='PROGRAM_BANNER'`, `status='READY'`, objectKey 가 `programs/${programId}/banners/${ownerId}/files/%` 이다.
  - 조건이 맞으면 `ATTACHED` 로 바꾸고 `bannerFileId` 를 갱신한다. 이전 파일은 트리거가 지운다.
- [ ] **Step 6: 내려받기 권한** (serve-stored-file 의 accessReasons)
  - 관리자: `{ purpose: "PROGRAM_BANNER" }`.
  - 그 밖: `{ bannerFor: { isPublic: true } }`.
  - 빈 객체 가지를 만들지 않는다(파일 안 주석의 OR 함정).
  - 배너 이미지 응답은 `Content-Disposition: inline` 이어야 `<img>` 에서도 안전하다. purpose 가 `PROGRAM_BANNER` 일 때만 inline 으로 하고 `nosniff` 는 그대로 둔다. 그러려면 select 에 `purpose` 를 더한다.
- [ ] **Step 7: 통합 테스트** (`PROJECT_PROGRAM_INTEGRATION_TEST=true` 일 때만 돈다. 기존 integration 파일의 틀을 따른다)
  - 관리자가 READY 배너 A 를 붙인다. B 로 바꾸면 A 의 `stored_file` 행이 없다.
  - `fileId: null` 로 지우면 B 행도 없다.
  - 다른 프로그램 경로에 올린 파일은 붙지 않는다(`false`).
- [ ] **Step 8: 확인**
  - Run: `npx vitest run src/modules/file && PROJECT_PROGRAM_INTEGRATION_TEST=true npx vitest run src/modules/project-program/infrastructure/prisma-program-banner.integration.test.ts`
  - Expected: PASS.
- [ ] **Step 9: 커밋** `feat: 프로그램 배너 저장 칸과 업로드`

### Task 2: 관리 화면 배너 칸

**Files:**
- Create: `src/app/topics/_management/program-banner-actions.ts`(`"use server"`)
- Create: `src/app/topics/_management/program-banner-form.tsx`
- Modify: `src/app/topics/_management/program-management-workspace.tsx`(신청서 설정 카드 옆에 카드 하나)
- Modify: `src/shared/i18n/ui-messages.en.json`
- Test: `src/app/topics/_management/program-banner-form.test.tsx`

**Interfaces:**
- Consumes: `setProgramBanner`, `uploadStoredFile` (Task 1).
- Produces: `saveProgramBannerAction(state: ProgramActionState, formData: FormData): Promise<ProgramActionState>`. 폼 필드는 `programId`(uuid), `bannerUploadId`(uuid 또는 ""), `remove`("true" 또는 없음).

- [ ] **Step 1: 실패하는 테스트**
  - 배너가 없으면 "배너 이미지" 칸과 안내 "PNG, JPEG, WebP 5MB까지 · 2:1 권장"이 보인다.
  - 배너가 있으면 미리보기 `<img src="/api/files/<id>">` 와 "배너 지우기" 단추가 보인다.
  - 5MB 를 넘는 파일을 고르면 업로드하지 않고 "배너는 5MB까지 올릴 수 있습니다."를 띄운다.
- [ ] **Step 2: 구현** (`program-application-panel.tsx` 의 `ProgramApplicationSettingsForm` 과 `application-form-actions.ts` 를 그대로 본뜬다)
  - 관리자만 바꿀 수 있다.
  - 저장 뒤 `revalidatePath("/programs")`, `revalidatePath("/topics")`.
  - 성공 문구 "배너를 저장했습니다." / "배너를 지웠습니다."
  - 영어 짝 추가.
- [ ] **Step 3: 확인**
  - Run: `npx vitest run src/app/topics/_management/program-banner-form.test.tsx && npm run test:architecture`
  - Expected: PASS.
- [ ] **Step 4: 커밋** `feat: 프로그램 설정에서 배너 올리기`

### Task 3: 정렬·묶음 순수 함수

**Files:**
- Create: `src/modules/project-program/domain/program-showcase.ts`
- Test: `src/modules/project-program/domain/program-showcase.test.ts`

**Interfaces:**
- Produces:
```ts
export type ProgramPhase = "upcoming" | "live" | "ended";
export type ShowcaseProgram = { id: string; name: string; category: string; startsAt: Date; endsAt: Date; bannerFileId: string | null };
export type CategoryCard = { category: string; programCount: number; activeCount: number; latest: ShowcaseProgram; coverBannerFileId: string | null };
export type YearGroup = { year: number; programs: ShowcaseProgram[] };
export function programPhase(program: Pick<ShowcaseProgram, "startsAt" | "endsAt">, now: Date): ProgramPhase;
export function sortPrograms(programs: ShowcaseProgram[], now: Date): ShowcaseProgram[];
export function buildCategoryCards(programs: ShowcaseProgram[], categoryOrder: string[], now: Date): CategoryCard[];
export function groupByYear(programs: ShowcaseProgram[], now: Date): YearGroup[];
export function pickMyPrograms(programs: ShowcaseProgram[], myIds: ReadonlySet<string>, now: Date): ShowcaseProgram[];
export function programHref(program: Pick<ShowcaseProgram, "id" | "endsAt">, now: Date): string;
```

- [ ] **Step 1: 실패하는 테스트** (now = `2026-12-19T00:00:00+09:00`)
  - `programPhase`:
    - startsAt 2027-01-21 이면 `"upcoming"`.
    - 2026-09-01~2026-12-31 이면 `"live"`.
    - endsAt 2026-07-31 이면 `"ended"`.
    - endsAt 이 now 와 같으면 `"ended"`.
  - `sortPrograms`: upcoming·live 가 먼저, 그 안에서는 startsAt 이 늦은 순, ended 는 그 뒤에 startsAt 이 늦은 순.
  - `buildCategoryCards`:
    - 활동 중(upcoming 또는 live)인 프로그램이 있는 대분류가 먼저 온다. 같은 그룹 안에서는 `categoryOrder` 순서를 따른다. 목록에 없는 대분류는 뒤에 가나다순.
    - `programCount`, `activeCount` 가 맞는다.
    - `latest` 는 `sortPrograms` 의 첫 항목이다.
    - `coverBannerFileId` 는 `sortPrograms` 순서에서 배너가 있는 첫 프로그램의 것이고, 없으면 `null`.
    - 프로그램이 0개인 대분류는 만들지 않는다.
  - `groupByYear`: KST 기준 시작 연도로 묶고, 연도가 늦은 것이 먼저 온다. 각 묶음 안은 `sortPrograms` 순서다. 2026-12-31T16:00Z 시작은 2027 년이다.
  - `pickMyPrograms`: myIds 에 있는 것만 `sortPrograms` 순서로, 최대 4개.
  - `programHref`:
    - 종료가 아니면 `/topics?programId=<id>`.
    - 종료면 `/topics?view=past&programId=<id>`.
- [ ] **Step 2: 실패 확인**
  - Run: `npx vitest run src/modules/project-program/domain/program-showcase.test.ts`
  - Expected: FAIL(모듈 없음).
- [ ] **Step 3: 구현** (연도는 기존 `getProgramStartYear` 가 KST 를 다루면 그것을 쓴다)
- [ ] **Step 4: 통과 확인**
  - 같은 명령, PASS.
- [ ] **Step 5: 커밋** `feat: 프로그램 첫 화면 정렬 규칙`

### Task 4: 첫 화면 조회

**Files:**
- Create: `src/modules/project-program/infrastructure/prisma-program-showcase-query.ts`
- Test: `src/modules/project-program/infrastructure/prisma-program-showcase-query.integration.test.ts`

**Interfaces:**
- Consumes: `ShowcaseProgram` (Task 3), `listProgramCategoryOrder` (기존).
- Produces: `loadProgramShowcase(client: PrismaClient, actor: { id: string; role: Role }): Promise<{ programs: ShowcaseProgram[]; myProgramIds: Set<string>; categoryOrder: string[] }>`

- [ ] **Step 1: 실패하는 통합 테스트**
  - 학생 A:
    - 공개 P1 의 팀원이다(`endedAt: null`).
    - 공개 P2 에 참가 신청을 냈다.
    - 비공개 P3 의 팀원이다.
    - 공개 P4 의 팀원이었다가 `endedAt` 이 있다.
  - A 의 결과: `programs` 에 P1·P2·P4 는 있고 P3 은 없다. `myProgramIds` 는 {P1, P2}.
  - 관리자는 P3 까지 받는다. 관리자의 `myProgramIds` 는 `ProgramManager` 와 `ProgramJudge` 로 지정된 프로그램이다.
  - 심사위원으로 지정된 교수도 그 프로그램이 `myProgramIds` 에 든다.
- [ ] **Step 2: 구현** (쿼리 수가 프로그램 수와 상관없이 고정)
  - `projectProgram.findMany` 1번. where 는 관리자면 없음, 아니면 `{ isPublic: true }`.
  - 내 프로그램 id 를 모으는 조회는 멤버십·신청·담당자·심사위원 각 1번이고 `Promise.all` 로 묶는다.
  - 학생은 담당자 조회를 건너뛴다.
  - 대분류 순서 1번.
  - `myProgramIds` 는 보이는 프로그램과 교집합만 남긴다.
- [ ] **Step 3: 확인**
  - Run: `PROJECT_PROGRAM_INTEGRATION_TEST=true npx vitest run src/modules/project-program/infrastructure/prisma-program-showcase-query.integration.test.ts`
  - Expected: PASS.
- [ ] **Step 4: 커밋** `feat: 프로그램 첫 화면 조회`

### Task 5: `/programs` 화면

**Files:**
- Create: `src/app/programs/page.tsx`
- Create: `src/app/programs/_components/program-card.tsx`
- Create: `src/app/programs/_components/category-card.tsx`
- Create: `src/app/programs/_components/program-cover.tsx`(배너 또는 글자 표지)
- Create: `src/app/programs/programs.module.css`
- Modify: `src/shared/i18n/ui-messages.en.json`
- Test: `src/app/programs/_components/program-showcase.test.tsx`

**Interfaces:**
- Consumes: Task 3 함수 전부, `loadProgramShowcase` (Task 4), `programCoverTone(seed)` (기존 `src/modules/project-program/domain/program-cover-tone.ts`, 아직 쓰는 곳 없음).
- Produces: 경로 `/programs` 와 `/programs?category=<encodeURIComponent(name)>`.
  - 기획서의 `/programs/category/[name]` 대신 검색어 칸을 쓴다. 괄호·슬래시가 든 대분류 이름을 경로 조각으로 다루지 않기 위해서다.

- [ ] **Step 1: 실패하는 컴포넌트 테스트**
  - `ProgramCover`:
    - 배너가 있으면 `img[src="/api/files/<id>"]` 를 alt "" 로 그린다.
    - 없으면 대분류 이름과 프로그램 이름 글자를 그리고, `data-tone` 이 `programCoverTone(category)` 값이다.
  - `CategoryCard`:
    - "프로그램 3개" 를 보여 준다.
    - 활동 중이 있으면 "진행 2", 없으면 "모두 종료" 를 보여 준다.
    - 링크 href 는 `/programs?category=%EC%9D%B8%EA%B3%B5%EC%A7%80%EB%8A%A5(AI)%EB%B6%84%EC%95%BC...` 처럼 `encodeURIComponent` 결과다.
  - `ProgramCard`: 상태 칩 문구는 "곧 시작" / "진행 중" / "종료" 이고, 기간은 `2027. 1. 21. ~ 1. 22.` 꼴이다. href 는 `programHref` 결과다.
- [ ] **Step 2: 페이지** (`src/app/dashboard/page.tsx` 처럼 `getCurrentActor` + `AppShell currentPath="/programs"`)
  - 로그인이 안 됐으면 `/` 로 보낸다. `ADVISOR` 는 `/advisor` 로 보낸다.
  - `category` 가 없을 때:
    - "내 프로그램" 칸은 `pickMyPrograms` 결과가 있을 때만 보인다. 첫 카드는 크게(2열 폭), 나머지는 보통 크기.
    - "사업 둘러보기" 칸은 `buildCategoryCards` 결과를 격자로 보여 준다.
  - `category` 가 있을 때:
    - 그 대분류의 보이는 프로그램이 없으면 `notFound()`.
    - 있으면 경로 "프로그램 / <대분류>" 와 `groupByYear` 연도별 격자를 보여 준다.
  - 메타데이터 제목은 "프로그램"이다.
- [ ] **Step 3: 스타일**
  - 격자: `repeat(auto-fill, minmax(240px, 1fr))`, 간격 16px.
  - 커버: `aspect-ratio: 2 / 1`.
  - 글자 표지 8가지 tone 은 `[data-tone="1"]`~`"8"` 로 쓴다. 안쪽 화면 PNU 파랑 `#0658A0` accent-ladder 와 어울리는 깊은 색 8개이고, 흰 글자 대비가 4.5:1 이상이어야 한다.
  - 연도 묶음: 왼쪽 연도 라벨(70px) + 격자. 640px 아래에서는 세로로 쌓는다.
  - 카드 hover 는 테두리 색만 바꾸고, `prefers-reduced-motion` 을 존중한다.
- [ ] **Step 4: 영어 짝 추가 후 확인**
  - Run: `npx vitest run src/app/programs && npm run test:architecture && npm run typecheck`
  - Expected: PASS.
- [ ] **Step 5: 커밋** `feat: 프로그램 첫 화면과 대분류 화면`

### Task 6: 첫 이동과 메뉴

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/_components/app-shell.tsx`
- Test: `src/app/_components/app-shell.test.tsx`, `src/app/page.test.tsx`(있으면 추가, 없으면 만들지 않고 app-shell 만)

**Interfaces:**
- Consumes: 경로 `/programs` (Task 5).

- [ ] **Step 1: 실패하는 테스트**
  - app-shell 메뉴 첫 항목이 "프로그램"(href `/programs`, 아이콘 `"home"` 아님 → 새 아이콘 이름 `"grid"`)이다. 대상은 STUDENT·PROFESSOR·ADMIN 이고, ADVISOR 메뉴에는 없다.
  - `/programs` 에 있을 때 그 항목이 활성이다.
  - Brand 링크 href 가 `/programs` 이다.
  - page.tsx(테스트가 있으면): 진행 중 팀이 없는 학생과 관리자는 `/programs` 로 간다. 교수와 진행 중 팀이 있는 학생은 `/dashboard` 로 간다.
- [ ] **Step 2: 구현**
  - page.tsx 마지막 `redirect("/topics")` 를 `redirect("/programs")` 로 바꾼다. 나머지 순서는 그대로 둔다.
  - app-shell:
    - `NavigationItem.icon` 에 `"grid"` 를 추가하고 아이콘 렌더 분기에 2×2 칸 SVG 를 넣는다.
    - 메뉴 라벨 ko "프로그램", en "Programs".
    - Brand href 두 곳을 `/programs` 로 바꾼다.
- [ ] **Step 3: 확인**
  - Run: `npx vitest run src/app/_components && npm run typecheck && npm test`
  - Expected: 전부 PASS.
- [ ] **Step 4: 커밋** `feat: 로그인 뒤 첫 화면을 프로그램 화면으로`
