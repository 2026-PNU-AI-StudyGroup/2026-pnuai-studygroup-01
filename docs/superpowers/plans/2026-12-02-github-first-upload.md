# 처음 결과물 올리기는 GitHub 링크부터 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 결과물이 빈 팀의 학생에게 GitHub 링크 한 칸짜리 시작 단계를 보이고, 프로그램 설정으로 탈출구를 끌 수 있게 한다.

**Architecture:** 결과물 페이지(서버 컴포넌트)가 처음 상태를 판단해, 클라이언트 감싸개 `FirstUploadGate` 에 시작 단계와 지금의 편집 화면을 함께 넘긴다. 시작 단계는 기존 `GithubShowcaseImport` 를 `variant="start"` 로 재사용한다. 설정은 `project_program.requireGithubRepo` 칸 하나와 바로 올리기 설정과 같은 꼴의 폼.

**Tech Stack:** Next.js 16 App Router, React 19, Prisma 7, zod, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-github-first-upload-design.md`

## Global Constraints

- 관리자는 시작 단계를 보지 않는다.
- 처음 상태 = 학생, 등록 가능(canRegisterArtifact), 결과물 0건, `reportWorkspace.showcaseIntro` 비어 있음(주제 설명 대체 글 무시), 대표 이미지 없음.
- "레포가 없어요" 선택은 화면 안 상태만. 저장하지 않는다.
- `requireGithubRepo` 는 화면 안내만. 서버 저장을 막지 않는다. 기본 false.
- 화면 고정 한국어 문구는 모두 `src/shared/i18n/ui-messages.en.json` 에 영어 추가(ui-localization 아키텍처 시험).
- 원시 input/radio 금지: `ChoiceCard`, `TextInput` 사용(form-control-system 시험).
- 문구에 가운뎃점, 긴 줄표 금지.
- 시험 실행: `node --env-file=.env node_modules/vitest/vitest.mjs run <path>`.

## Review Focus

- README 없는 레포: 시작 단계에서 막히지 않고 [링크 저장하고 계속] 으로 소스 코드 결과물이 생겨야 한다. (Task 3 시험)
- 필수 프로그램: "레포가 없어요" 가 안 보여야 한다. (Task 3 시험)
- 이미 소개 글만 저장한 팀: 시작 단계가 다시 보이면 안 된다. (Task 2 시험)
- 관리자: 빈 팀이어도 편집 화면. (Task 2 시험)
- 바로 올리기 설정 저장 폼과 나란히 있을 때 두 폼이 서로의 값을 되돌리지 않아야 한다(onSubmit 패턴). 수동 확인.

---

### Task 1: 프로그램 설정 "GitHub 레포 필수"

**Files:**
- Create: `prisma/migrations/20261202000000_program_require_github_repo/migration.sql` (`ALTER TABLE "project_program" ADD COLUMN "requireGithubRepo" BOOLEAN NOT NULL DEFAULT false;`; 테이블 이름은 schema.prisma 의 @@map 확인)
- Modify: `prisma/schema.prisma` (ProjectProgram, studentProjectInstantPublish 아래 `requireGithubRepo Boolean @default(false)`), 이후 `npm run db:generate`
- Modify: `src/modules/project-program/infrastructure/prisma-project-program-repository.ts` (`setRequireGithubRepo`, 관리 화면 select 에 `requireGithubRepo: true`)
- Modify: `src/modules/project-program/application/manage-project-programs.ts`
- Modify: `src/app/topics/_management/program-actions.ts`, `program-management-forms.tsx`, `program-management-workspace.tsx`
- Test: `src/modules/project-program/application/manage-project-programs.test.ts`

**Interfaces:**
- Produces: repository `setRequireGithubRepo(id: string, enabled: boolean): Promise<"UPDATED" | "NOT_FOUND">`; service `updateRequireGithubRepo(actor, id, enabled): Promise<void>` (관리자 아님이면 assertProgramAdmin 이 던짐, NOT_FOUND 면 `ProjectProgramOperationError("설정할 프로그램이 없습니다.")`); action `updateProgramRequireGithubAction(_state, formData)` (필드 programId, requireGithub "true"|"false"), 성공 문구 "GitHub 레포를 필수로 했습니다." / "레포 없이도 올릴 수 있게 했습니다."

- [ ] **Step 1: 실패 시험** `updateRequireGithubRepo` 가 `setRequireGithubRepo("p1", true)` 를 부르고, 관리자 아니면 던지고, NOT_FOUND 면 "설정할 프로그램이 없습니다." 로 던진다. (기존 updateInstantPublish 시험 꼴, 모의 저장소에 `setRequireGithubRepo: vi.fn()` 추가)
- [ ] **Step 2: 실행, 실패 확인**
- [ ] **Step 3: 구현.** 저장소는 `updateMany({ where: { id }, data: { requireGithubRepo: enabled } })`, count 1 이면 UPDATED. 폼 `RequireGithubForm` 은 `InstantPublishForm` 을 복사한 꼴(onSubmit+startTransition), 두 ChoiceCard: "레포 없이도 올리기 허용 (기본)" / "GitHub 레포 필수 (수업용)", 설명 "필수로 하면 결과물을 처음 올릴 때 '레포가 없어요' 를 숨깁니다.", 저장 단추 "레포 설정 저장". ProgramOperationPanel 에서 학생 등록 여부와 상관없이 항상 보인다.
- [ ] **Step 4: 시험, tsc 통과**
- [ ] **Step 5: 커밋** `feat: 프로그램에 GitHub 레포 필수 설정을 둔다`

### Task 2: 처음 상태 판단과 워크스페이스에 설정 싣기

**Files:**
- Create: `src/app/projects/[projectId]/_lib/first-upload.ts`, `first-upload.test.ts`
- Modify: `src/modules/team/infrastructure/prisma-team-workspace-query-repository.ts` (program select 에 `requireGithubRepo: true`, 결과에 `requireGithubRepo`)
- Modify: 팀 워크스페이스 타입(`src/modules/team/application/manage-team-workspace.ts` 또는 domain 의 workspace 타입)에 `requireGithubRepo: boolean`. 시험용 워크스페이스 픽스처가 깨지면 `false` 추가.

**Interfaces:**
- Produces: `isFirstUpload(input: { isAdmin: boolean; canRegister: boolean; artifactCount: number; showcaseIntro: string | null | undefined; thumbnailPath: string | null | undefined }): boolean`; `workspace.requireGithubRepo: boolean`

- [ ] **Step 1: 실패 시험**
  - 학생, 등록 가능, 0건, 소개 null, 대표 없음 → true
  - 관리자 → false
  - canRegister false → false
  - artifactCount 1 → false
  - showcaseIntro "  소개 " → false, "   " → true
  - thumbnailPath "x" → false
- [ ] **Step 2: 실행, 실패 확인**
- [ ] **Step 3: 구현** (한 줄 조건)
- [ ] **Step 4: 시험, tsc 통과**
- [ ] **Step 5: 커밋** `feat: 결과물 처음 올리기 상태를 판단한다`

### Task 3: 시작 단계와 편집 화면 나누기

**Files:**
- Create: `src/app/projects/[projectId]/_components/first-upload-gate.tsx`
- Modify: `src/app/projects/[projectId]/_actions/github-showcase-actions.ts` (미리 보기 오류 state 에 `reason?: string` 추가, README 실패면 그 사유)
- Modify: `src/app/projects/[projectId]/_components/github-showcase-import.tsx`
- Modify: `src/app/projects/[projectId]/artifacts/page.tsx`
- Modify: `src/shared/i18n/ui-messages.en.json`
- Test: `src/app/projects/[projectId]/_components/github-showcase-import.test.tsx`, `first-upload-gate.test.tsx`

**Interfaces:**
- Consumes: `isFirstUpload`, `workspace.requireGithubRepo` (Task 2); `registerArtifactAction(formData)` (기존, 필드 teamId, type "SOURCE_CODE", title "소스 코드", externalUrl)
- Produces: `GithubShowcaseImport` props 추가 `variant?: "start" | "reload"` (기본 "reload"), `onSkip?: () => void` (있으면 "레포가 없어요" 단추를 보임); `FirstUploadGate({ teamId, allowSkip, children }: { teamId: string; allowSkip: boolean; children: ReactNode })` 는 클라이언트 컴포넌트로, skipped 상태가 false 면 `<GithubShowcaseImport variant="start" teamId onSkip={allowSkip ? skip : undefined} />`, true 면 children.

- [ ] **Step 1: 실패 시험 (github-showcase-import.test.tsx)**
  - variant="start": 제목 "프로젝트 결과물 올리기", 설명 "README 에서 소개, 사진, 영상을 채웁니다. README 가 없어도 됩니다." 가 보인다.
  - 미리 보기 액션이 `{ status: "error", message, reason: "NO_README" }` 를 주면 "README 가 없습니다. 레포 링크만 저장하고 직접 채울 수 있습니다." 와 단추 "링크 저장하고 계속" 이 보이고, 누르면 `registerArtifactAction` 이 type SOURCE_CODE, externalUrl 입력값으로 불린다. (액션 모듈 vi.mock)
  - onSkip 있으면 "레포가 없어요" 단추가 있고 누르면 onSkip 호출. 없으면 단추 없음.
- [ ] **Step 2: 실패 시험 (first-upload-gate.test.tsx)** allowSkip true 에서 "레포가 없어요" 를 누르면 children 이 보인다. allowSkip false 면 단추가 없다.
- [ ] **Step 3: 실행, 실패 확인**
- [ ] **Step 4: 구현**
  - start 변형은 FormSection 제목, 설명만 바꾸고 나머지 미리 보기와 저장은 그대로. 단추 문구 "불러오기".
  - NO_README 일 때 링크 저장 성공하면 `router.refresh()` (결과물 1건이 생겨 편집 화면이 된다). 실패하면 그 메시지를 alert 로.
  - 페이지: `firstUpload = isFirstUpload({ isAdmin: actor.role === "ADMIN", canRegister: canRegisterArtifact, artifactCount: reportWorkspace.artifacts.length, showcaseIntro: reportWorkspace.showcaseIntro, thumbnailPath: reportWorkspace.thumbnailPath })`. 처음이면 KpiStrip 아래 본문 전체(`@container` div)를 `<FirstUploadGate teamId allowSkip={!workspace.requireGithubRepo}>{본문}</FirstUploadGate>` 로 감싼다. 서버 컴포넌트 본문을 children 으로 넘긴다.
  - 편집 상태의 GitHub 묶음은 `<details>` 로 접는다. summary 문구 "README 다시 불러오기". (처음 상태가 아니고 canRegister 일 때)
  - 새 문구 영어: "Upload your project results", "We fill in the intro, photos and video from your README. A README is optional.", "Load", "There is no README. Save just the repository link and fill in the rest yourself.", "Save link and continue", "I have no repository", "Reload from README".
- [ ] **Step 5: 시험 통과, 전체 시험, lint 출력에서 error 0 확인, tsc**
- [ ] **Step 6: 커밋** `feat: 처음 결과물 올리기는 GitHub 링크 한 칸부터`

### Task 4: 로컬 화면 확인

- [ ] 로컬 개발 서버, 목 로그인 학생으로 빈 팀 결과물 화면: 시작 단계, README 있는 레포 불러오기, README 없는 레포 링크 저장, 레포가 없어요.
- [ ] 관리자 운영 설정에서 GitHub 레포 필수 켜고 "레포가 없어요" 사라짐 확인.
- [ ] 사용자에게 확인받은 뒤에만 푸시.
