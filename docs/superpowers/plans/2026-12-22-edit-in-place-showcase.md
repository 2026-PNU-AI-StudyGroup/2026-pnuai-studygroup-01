# 공개 화면에서 바로 고치기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로젝트 공개 화면(`/topics/[id]`)에서 '편집'을 켜면 같은 배치 그대로 덩어리 옆 연필이 생기고, 그 자리 창에서 결과물 탭과 같은 부품으로 고친다.

**Architecture:** 편집 가능 여부와 편집에 필요한 데이터는 서버 함수 `loadShowcaseEditContext(topicId)` 하나가 계산한다(결과물 탭과 같은 권한 함수 `canEditShowcase`). 공개 화면은 `?edit=1` 이고 이 컨텍스트가 있을 때만 연필을 그린다. 연필은 클라이언트 부품 `EditInPlace`(연필 단추 + `<dialog>`)이고 안에 결과물 탭의 기존 카드 부품을 그대로 넣는다. 저장 동작은 새로 만들지 않는다.

**Tech Stack:** Next.js 16 App Router(RSC, server actions), React 19, Tailwind, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-in-place-showcase-design.md`

## Global Constraints

- 저장 동작(서버 액션)과 권한 규칙은 새로 만들지 않는다. 권한은 지금 결과물 탭의 `canRegisterArtifact` 규칙과 똑같다.
- 편집을 켜도 방문자 화면과 배치가 같아야 한다. 연필과 빈 자리 안내만 더해진다.
- 고칠 권한이 없는 사람은 `?edit=1` 이 있어도 방문자 화면 그대로, '편집' 칸도 안 보인다.
- 한 번도 안 올린 팀(`isFirstUpload` 참)은 '편집'이 결과물 탭(`/projects/[id]/artifacts`)으로 간다.
- 결과물 탭의 '한 번에 올리기', 'README 다시 불러오기', `FirstUploadGate` 는 그대로 둔다. 1차에서는 결과물 탭의 개별 카드도 지우지 않는다(Ruling: 위험 대비 이득 작음, 2차에서 정리).
- 새 한글 문구는 `src/shared/i18n/ui-messages.en.json` 끝에 덧붙인다(정렬하지 않음).
- 화면 문구에 긴 줄표(—) 금지, 가운뎃점(·) 사용. 설명 문장보다 짧은 칩과 짧은 줄.
- 커밋 메시지는 한글, Co-Authored-By 줄과 `#번호` 없이.
- 시험 실행: `node --env-file=.env node_modules/vitest/vitest.mjs run <경로>`. 커밋 전 `npx tsc --noEmit -p .` 와 바꾼 파일 `npx eslint`.

## Review Focus

1. 저장 뒤 공개 화면이 새 내용으로 바뀌는지. 지금 액션들은 `revalidatePath("/projects", "layout")` 만 부른다. `/topics/[id]` 가 갱신 안 되면 `EditInPlace` 가 `router.refresh()` 를 불러야 한다(Task 2 에서 처리, Task 4 브라우저 확인).
2. 권한 없는 계정(다른 팀 학생, 교수, 자문위원)이 `?edit=1` 로 들어온 경우 연필 없음(Task 3 시험).
3. 관리자가 끝난(COMPLETED) 프로젝트를 고칠 때 연필이 보이는지. 끝난 프로젝트는 `ArchivedProjectDetail` 로 그려진다(Task 5).
4. 빈 덩어리: 소개 글·사진·영상·서비스 링크·GitHub 이 비어 있을 때 편집 모드에서만 "추가" 자리가 보이고 방문자 모드에서는 안 보임(Task 3 시험).
5. 창 안에서 저장 실패(잘못된 주소 등) 때 창이 닫히지 않고 오류가 보임(Task 2 시험).

---

### Task 1: 편집 권한과 데이터 한 곳에서 계산

**Files:**
- Create: `src/app/projects/[projectId]/_lib/showcase-edit-context.ts`
- Modify: `src/app/projects/[projectId]/artifacts/page.tsx` (자체 `canRegisterArtifact`, `showcaseImages`, `showcaseVideo`, `githubUrl`, `serviceUrl` 계산을 새 함수로 바꿈)
- Test: `src/app/projects/[projectId]/_lib/showcase-edit-context.test.ts`

**Interfaces:**
- Produces:
  - `canEditShowcase(input: { role: Role; status: TeamStatus; canContribute: boolean; executionStartsAt: Date; executionEndsAt: Date; now: Date }): boolean` — 지금 artifacts/page.tsx 의 `canRegisterArtifact` 식 그대로.
  - `type ShowcaseEditContext = { teamId: string; topicId: string; firstUpload: boolean; serviceUrl: string | null; thumbnailPath: string | null; intro: string; showcaseImages: { id: string; title: string; src: string }[]; showcaseVideo: (artifacts 원소 타입) | undefined; githubUrl: string | undefined; githubArtifactId: string | undefined; artifacts: (reportWorkspace.artifacts 타입) }`
  - `loadShowcaseEditContext(topicId: string): Promise<ShowcaseEditContext | null>` — 로그인 안 했거나, 작업 공간을 못 열거나(`TeamWorkspaceQueryService.canOpen` 거짓, ADVISOR), `canEditShowcase` 거짓이면 `null`. `loadTeamReportWorkspace` 는 못 열면 `notFound()` 를 던지므로 `canOpen` 으로 먼저 거른다.

- [ ] **Step 1: 실패하는 시험** — `canEditShowcase` 표 시험:
  - ADMIN + IN_PROGRESS → true, ADMIN + COMPLETED → true, ADMIN + FORMING → false
  - STUDENT + IN_PROGRESS + canContribute + now 가 수행 기간 안 → true
  - STUDENT + 기간 전/후 → false, canContribute 거짓 → false, COMPLETED → false
- [ ] **Step 2:** 실행해 실패 확인.
- [ ] **Step 3:** 구현. `githubArtifactId` 는 `githubUrl` 을 고른 같은 SOURCE_CODE 자료의 id.
- [ ] **Step 4:** artifacts/page.tsx 가 새 함수를 쓰게 바꾸고 기존 결과물 탭 시험(`tests/routes/pages/*artifact*`, `src/app/projects/[projectId]/**/*.test.tsx`) 통과 확인.
- [ ] **Step 5: 커밋** `feat: 결과물 편집 권한과 데이터를 한 곳에서 계산`

### Task 2: 연필 + 그 자리 창 부품

**Files:**
- Create: `src/app/_components/edit-in-place.tsx` (client)
- Test: `src/app/_components/edit-in-place.test.tsx`

**Interfaces:**
- Produces: `EditInPlace({ label, version, children, className? }: { label: string; version: string; children: ReactNode; className?: string })`
  - 연필 `IconButton`(`@/shared/ui/icon-button`) + `EditIcon` size-4, `aria-label={label}` (예: "소개 글 고치기").
  - 누르면 `<dialog>` `showModal()`. 머리에 label 과 닫기 단추(`CloseIcon`, aria-label `${label} 닫기`). 껍데기 클래스는 `team-project-info-form.tsx` 의 dialog 와 같게.
  - `version` 이 바뀌면(서버가 새 데이터로 다시 그림) 열린 창을 닫는다. `useEffect` 에서 `dialogRef.current?.close()` 만 하고 setState 는 하지 않는다(린트 `react-hooks/set-state-in-effect`). 창 안 `form` 의 `submit` 이 끝난 뒤 `router.refresh()` 를 한 번 부른다(Review Focus 1).
  - 실패하면 children 의 오류 문구가 창 안에 그대로 보이고 창은 열려 있다(version 이 안 바뀌므로).
- `version` 값 규칙: 각 덩어리의 실제 내용으로 만든 문자열(예: 소개 글 본문, 자료 id 들을 `:` 로 이은 것, 서비스 주소).

- [ ] **Step 1: 실패하는 시험**
  - 연필(`getByRole("button", { name: "소개 글 고치기" })`)을 누르면 창 안 children 이 보인다(jsdom 은 `showModal` 이 없으니 `HTMLDialogElement.prototype.showModal/close` 를 시험 안에서 흉내 냄. 기존 dialog 시험이 쓰는 방식을 grep 해서 따른다).
  - 같은 version 으로 다시 그리면 열린 채, 다른 version 으로 다시 그리면 `close` 호출.
- [ ] **Step 2:** 실패 확인. **Step 3:** 구현. **Step 4:** 통과 확인.
- [ ] **Step 5: 커밋** `feat: 보이는 자리에서 여는 연필 창`

### Task 3: 진행 중 공개 화면에 편집 켜기

**Files:**
- Modify: `src/app/topics/[topicId]/page.tsx`
- Modify: `src/app/_components/view-switch.tsx`
- Create: `src/app/topics/_components/showcase-edit-blocks.tsx` (덩어리별 연필 묶음. 서버 컴포넌트로 컨텍스트를 받아 `EditInPlace` 안에 기존 부품을 넣는다)
- Test: `tests/routes/pages/topic-detail-edit-mode.test.tsx` (기존 `/topics/[id]` 페이지 시험이 목을 거는 방식을 따른다. `grep -rln "topics/\[topicId\]/page" tests` 로 찾음)

**Interfaces:**
- Consumes: `loadShowcaseEditContext`, `EditInPlace`.
- Produces:
  - `ShowcaseViewSwitch({ topicId, mode, firstUpload }: { topicId: string; mode: "visitor" | "edit"; firstUpload: boolean })` — `[방문자 화면 | 편집]`. visitor 칸은 `/topics/${id}?view=public`, 편집 칸은 firstUpload 이면 `/projects/${id}/artifacts`, 아니면 `/topics/${id}?view=public&edit=1`. 기존 `VisitorViewSwitch` 는 이것으로 대체(호출처 grep).
  - 덩어리 부품(`showcase-edit-blocks.tsx` 에서 export): `ThumbnailEdit`, `ServiceLinkEdit`, `GithubEdit`, `MediaEdit`, `IntroEdit`, `ArtifactRowEdit`, `ArtifactAddEdit` — 각각 `{ context: ShowcaseEditContext }`(+ 줄 부품은 `artifact`) 를 받는다.

동작:
- 페이지는 `loadShowcaseEditContext(topicId)` 를 부르고, `editing = searchParams.edit === "1" && context !== null`.
- 전환 단추: 지금 `workspaceLink` 자리. 컨텍스트가 있으면(학생이든 관리자든) `ShowcaseViewSwitch`. 없으면 지금 분기 그대로(관리자 '진행 현황', '프로젝트 관리').
- 편집 중 자리(설계 표 그대로):
  - 썸네일: `ObjectHeader media` 를 `<div class="relative">` 로 감싸 오른쪽 위 `EditInPlace label="대표 이미지 고치기"`, 안에 `ShowcaseManager`.
  - 서비스 링크: 단추 옆 `EditInPlace label="서비스 링크 고치기"` 안에 `ServiceLinkCard canManage`. 주소가 없으면 단추 대신 연필에 "서비스 링크 추가" 글자를 붙인 작은 단추.
  - GitHub: `EditInPlace label="GitHub 고치기"` 안에 현재 주소, `githubArtifactId` 가 있으면 `removeArtifactAction` 폼('연결 끊기', `artifact-management-form.tsx` 의 삭제 폼과 같은 입력 이름), 그리고 `GithubShowcaseImport defaultRepoUrl`. 저장소가 `topic.sourceUrl` 에서 온 것이면(`githubArtifactId` 없음 + `topic.sourceUrl`) 연필 없음.
  - 사진·영상: '프로젝트 소개' 카드 머리 `CardHead action` 에 `EditInPlace label="사진·영상 고치기"` 안에 `ShowcaseVideoCard` + `ShowcaseManager`.
  - 소개 글: 같은 카드, 소개 글 위 오른쪽 `EditInPlace label="소개 글 고치기"` 안에 `ShowcaseIntroEditor canManage`.
  - 자료: `ProjectArtifactSection` 에 `renderRowAction?: (artifactId: string) => ReactNode` 와 `footer?: ReactNode` 를 더한다. 편집 중이면 줄마다 `ArtifactManagementForm`(이미 자체 '수정' 단추 + 창이 있으므로 `EditInPlace` 로 감싸지 않음, PRESENTATION_VIDEO 줄은 없음), 끝에 `EditInPlace label="자료 추가"` 안에 `ArtifactRegistrationForm`.
- 빈 덩어리: 편집 중이고 비어 있으면 그 자리에 `text-[var(--muted)]` 한 줄 "비어 있음" + 연필. 방문자 모드에서는 지금처럼 안 그림.

- [ ] **Step 1: 실패하는 시험**
  - 고칠 수 있는 학생 + `edit=1` → `getByRole("button", { name: "소개 글 고치기" })` 와 "사진·영상 고치기", "서비스 링크 고치기" 가 있다.
  - 같은 학생 + edit 없음 → 연필 없음, `getByRole("link", { name: "편집" })` 의 href 가 `?view=public&edit=1` 로 끝남.
  - 고칠 수 없는 계정(컨텍스트 null) + `edit=1` → 연필 없음, "편집" 링크 없음.
  - firstUpload 컨텍스트 → "편집" href 가 `/projects/<id>/artifacts`.
  - 소개 글 없음 + edit → "비어 있음" 보임, edit 없음 → 안 보임.
- [ ] **Step 2:** 실패 확인. **Step 3:** 구현. **Step 4:** 통과 + 기존 topic 상세 시험 통과.
- [ ] **Step 5: 커밋** `feat: 프로젝트 공개 화면에서 편집 켜기`

### Task 4: 브라우저로 확인 (진행 중 프로젝트)

- [ ] 로컬 dev 서버(워크트리, 포트 3000. `.claude/launch.json` 에 `dev-edit-in-place` 추가). 학생 정하늘(목 로그인 `role=STUDENT`)로 코드플레이스 `fe4bcbeb-15ed-406c-b347-32b13222f35f` 공개 화면 → 편집.
- [ ] 소개 글 한 줄 고쳐 저장 → 창 닫힘, 화면에 새 글(Review Focus 1). 서비스 링크에 잘못된 주소 → 창 안 오류, 창 열림(Review Focus 5). 되돌려 놓기.
- [ ] 다른 팀 학생 계정으로 같은 주소 `?edit=1` → 연필 없음.
- [ ] 고친 것이 있으면 Task 3 에 덧붙여 커밋.

### Task 5: 끝난 프로젝트 화면

**Files:**
- Modify: `src/app/topics/_components/archived-project-detail.tsx` (선택 prop `editContext?: ShowcaseEditContext | null`, `editing?: boolean`)
- Modify: `src/app/topics/[topicId]/page.tsx` (archived 분기에도 컨텍스트와 전환 단추 전달)
- Test: `src/app/topics/_components/archived-project-detail.test.tsx` (있으면 덧붙이고 없으면 새로)

- 덩어리와 연필 자리는 Task 3 의 `showcase-edit-blocks.tsx` 부품을 그대로 쓴다. 두 화면에 같은 덩어리 배치 코드가 두 벌 생기지 않게, 덩어리 부품만 공유하고 배치는 각 화면이 지금 하던 대로.
- 이관된 지난 프로젝트(팀 작업 공간 없음)는 컨텍스트가 null 이라 연필 없음. 그대로 둔다.

- [ ] **Step 1: 실패하는 시험** — `editing` + 컨텍스트 → "소개 글 고치기" 있음. 컨텍스트 null → 없음.
- [ ] **Step 2~4:** 실패 확인, 구현, 통과.
- [ ] **Step 5:** 관리자 목 로그인으로 끝난 프로젝트 하나에서 소개 글 고쳐 보고 되돌림(Review Focus 3).
- [ ] **Step 6: 커밋** `feat: 끝난 프로젝트 화면에서도 편집 켜기`

### Task 6: 결과물 탭 정리와 마무리

**Files:**
- Modify: `src/app/projects/[projectId]/artifacts/page.tsx` — 머리 `actions` 의 '방문자 화면 보기' 링크와 저장 막대 옆에 `ShowcaseViewSwitch` 대신 "공개 화면에서 고치기" 링크(`/topics/${topicId}?view=public&edit=1`, firstUpload 이면 안 보임).
- Modify: `docs/quick-reference.md` — 결과물 고치기 줄을 "프로젝트 공개 화면 → 편집 → 연필" 로.
- Modify: `src/shared/i18n/ui-messages.en.json` — 이 계획에서 새로 쓴 문구 전부(고치기 label 들, "편집", "비어 있음", "서비스 링크 추가", "GitHub 추가", "자료 추가", "연결 끊기", "공개 화면에서 고치기").

- [ ] **Step 1:** 바꾸고 `tests/architecture` 전체(문구 번역 검사 포함) 통과.
- [ ] **Step 2:** 전체 시험 `node --env-file=.env node_modules/vitest/vitest.mjs run` (기준선 실패: `app-folder-structure` 윈도 경로, `server-action-exports` 시간 초과는 무시).
- [ ] **Step 3: 커밋** `feat: 결과물 탭에서 공개 화면 편집으로 가는 길`
