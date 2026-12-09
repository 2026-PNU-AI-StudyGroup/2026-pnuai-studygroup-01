# 학생 MCP 설계

날짜: 2026-12-09
상태: 초안. 사용자 검토 대기
앞선 설계: `2026-10-27-agentic-ai-upload-design.md`(Agentic AI 수업 개인 프로젝트, 프로그램별 키, 미구현). 이 문서가 그 MCP 부분을 대신한다.

## 목적

학생이 쓰는 AI(Claude Code, Codex, Claude 앱, claude.ai)가 AIPMS에 바로 붙어서, 학생 대신 프로젝트를 등록하고 결과물과 보고서를 올리게 한다. 학생은 "이 저장소 README 읽고 결과물 채워줘", "중간 보고서 이 파일로 내줘"처럼 말로 시킨다.

다른 MCP 처럼 **설정이 한 줄 또는 버튼 한 번**이어야 한다. 키를 복사해 붙이는 단계를 기본 흐름에서 없앤다.

교수, 관리자의 다운로드(제출물, 결과물, 점수)는 다음 단계다. 이 문서는 학생만 다룬다.

## 확정 결정

| 항목 | 결정 |
|---|---|
| 첫 범위 | 학생. 교수 다운로드는 다음 단계 |
| 연결 | OAuth(부산대 Google 로그인) 기본. 예비로 계정당 키 하나 |
| 켜는 사람 | 관리자가 프로그램마다 켠다 |
| 안내 | 켜면 참여 학생에게 메일. 메일에는 연결 버튼과 한 줄 명령(비밀값 없음) |
| 도구 | 내 현황 보기, 결과물 채우기, 보고서 제출, 프로젝트 새로 등록 |
| 규칙 | 웹 화면과 같은 서비스를 부른다. MCP 전용 규칙을 따로 두지 않는다 |
| 마켓플레이스 | 지금은 신청하지 않는다. 미리 채운 커넥터 링크로 대신한다. OAuth 라 나중에 신청할 수 있다 |

## 학생이 연결하는 방법

| 도구 | 학생이 하는 일 |
|---|---|
| Codex(앱, CLI) | `codex mcp add aipms --url https://aipms.pusan.ac.kr/api/mcp` 입력, 뜨는 로그인 창에서 허용 |
| Claude Code | `claude mcp add --transport http aipms https://aipms.pusan.ac.kr/api/mcp` 입력, `/mcp` 에서 로그인 |
| Claude 앱, claude.ai | **Claude에 연결** 링크를 누르면 커넥터 추가 창이 이름과 주소가 채워진 채로 열린다. 연결, 로그인, 허용 |
| 설정 파일을 쓰는 도구 | `{ "mcpServers": { "aipms": { "url": "https://aipms.pusan.ac.kr/api/mcp" } } }` 붙여넣기 |
| OAuth 가 안 되는 도구 | 내 계정에서 예비 키를 만들어 `Authorization: Bearer <키>` 로 연결 |

명령의 정확한 모양은 구현 때 각 도구 최신 문서로 다시 맞춘다(Codex 는 `codex mcp add --help`). Codex 앱에서 이미 열린 대화창이 OAuth 연결을 바로 못 잡는 보고가 있어, 화면 안내에 "새 대화창을 여세요"를 넣고 예비 키를 둔다.

AIPMS 안에 **AI 연결** 화면을 둔다(내 계정 아래). 도구별 탭에 위 명령, JSON, 링크를 복사 버튼과 함께 싣고, 연결된 앱 목록과 끊기 버튼, 예비 키 만들기를 둔다. 관리자 메일의 버튼은 이 화면으로 온다.

## 관리자

프로그램 관리(⚙) 기본 정보 탭에 **AI 연결** 칸.

- `AI 연결 허용` 토글. 켜면 그 프로그램의 프로젝트를 MCP로 다룰 수 있다. 끄면 그 자리에서 막힌다.
- `학생에게 안내 메일 보내기` 버튼. 그 프로그램에 팀원으로 있는 학생(학생 등록 프로그램이면 아직 팀이 없는 학생은 받지 않는다. 이들은 프로젝트 찾기 화면의 안내로 들어온다)에게 기존 이메일 작업 큐로 보낸다. 같은 학생에게 하루 한 번까지.
- 학생별 상태: 메일 보냄, 연결함, 마지막 사용 시각. 키나 토큰 원문은 관리자에게도 보이지 않는다.
- 감사 이력: `AI_ACCESS_ENABLED`, `AI_ACCESS_DISABLED`, `AI_GUIDE_SENT`.

데이터: `ProjectProgram.aiAccessEnabled Boolean @default(false)`.

## 인증

### OAuth(기본)

`@better-auth/mcp`(better-auth 1.7 의 MCP 용 OAuth 2.1 제공자)를 붙인다. 지금 로그인(부산대 Google)이 그대로 OAuth 로그인 화면이 된다.

- 동적 클라이언트 등록(DCR)을 켠다. Codex, Claude 가 스스로 등록한다.
- 허용 화면: "OO 앱이 내 AIPMS 프로젝트를 읽고 결과물과 보고서를 올리려 합니다." 허용, 거절.
- 범위(scope)는 하나: `projects:write`. 읽기 전용 범위는 교수 단계에서 더한다.
- 액세스 토큰은 짧게(1시간), 리프레시 토큰으로 이어 간다. 학기 종료일이 지나면 리프레시도 막는다.
- MCP 라우트는 `verifyAccessTokenRequest`(better-auth/oauth2)로 토큰을 확인하고, 실패하면 `createResourceServerChallenge` 로 401 과 `WWW-Authenticate` 를 돌려준다. 이것이 Codex, Claude 가 로그인 창을 띄우는 신호다.
- 보호 자원 메타데이터(`/.well-known/oauth-protected-resource`)와 인가 서버 메타데이터를 낸다.

설치 전에 확인할 것: 패키지 정확한 이름과 API, Prisma 어댑터에 필요한 표, 지금 better-auth 설정(`src/modules/identity`)과 겹치는 곳. 맞지 않으면 better-auth 의 `oauth-provider` 를 직접 쓴다.

### 예비 키

자문위원 초대 토큰(`advisor-access-token.ts`)과 같은 방식.

- 표 `AiAccessKey`: `id`, `userId @unique`(계정당 하나), `tokenHash @unique`(SHA-256), `createdAt`, `lastUsedAt`, `expiresAt`(학기 말), `revokedAt`.
- `aipms_` 로 시작. 만든 직후 한 번만 보인다. 새로 만들면 이전 키는 그 자리에서 무효.
- 감사 이력 `AI_ACCESS_KEY_ISSUED`, `AI_ACCESS_KEY_REVOKED`.

### 두 방식 공통

- 토큰이나 키로 알아낸 사람이 학생(`STUDENT`, `ACTIVE`)이 아니면 거절한다. 교수와 관리자는 다음 단계에서 연다.
- 다룰 수 있는 프로젝트는 그 학생이 팀원인 프로젝트 가운데 **AI 연결이 켜진 프로그램**의 것뿐이다. 새 등록은 AI 연결이 켜진 학생 등록 프로그램에만.
- 속도 제한: 사람마다 1분에 30번. 기존 사용자 한도(`createUserQuota`)를 쓴다.
- MCP 로 한 저장은 웹과 같은 감사 이력에 남기고, 출처를 `MCP` 로 표시한다.

## MCP 서버

- 경로 `/api/mcp`, Next 라우트 핸들러. 공식 TypeScript SDK 의 Streamable HTTP 를 상태 없이 쓴다.
- 도구 설명에 "올리거나 제출하기 전에 학생에게 내용을 보여 주고 확인받으라"를 넣는다. 공개되는 글과 제출물이라 AI 가 멋대로 올리는 것을 줄인다.
- 도구마다 읽기 전용, 되돌릴 수 없음 같은 안전 표시(annotations)를 단다. 마켓플레이스 신청 조건이기도 하다.

### 도구

| 도구 | 입력 | 하는 일 | 부르는 기존 코드 |
|---|---|---|---|
| `list_my_projects` | 없음 | 내 프로젝트마다 프로그램, 상태, 빈 칸(소개, 영상, 대표 이미지, GitHub, 서비스 링크), 다가오는 보고서 마감, 받은 피드백 수 | 대시보드 조회 |
| `get_project` | `projectId` | 현재 내용, 칸별 한도와 규칙, 제출할 보고서 목록과 상태, 등록 기간 | 결과물 화면과 보고서 화면 조회 |
| `update_showcase` | `projectId`, `intro?`, `githubUrl?`, `videoUrl?`, `serviceUrl?` | 보낸 칸만 저장 | `ArtifactManagementService.setShowcaseIntro`, `ShowcaseVideoService`, `setServiceUrl`, 결과물 등록 |
| `start_upload` | `projectId`, `fileName`, `contentType`, `size`, `purpose` | 올릴 주소(미리 서명한 PUT 주소)와 `uploadId` 를 돌려준다 | `/api/uploads/presign` 과 같은 `UploadService` |
| `set_thumbnail` | `projectId`, `uploadId` 또는 `imageUrl` | 대표 이미지 | `setThumbnail`. `imageUrl` 은 GitHub 이미지 주소만 |
| `add_photo` | `projectId`, `uploadId` 또는 `imageUrl`, `title?` | 쇼케이스 사진 | 이미지 결과물 등록 |
| `submit_report` | `projectId`, `reportId`, `uploadId`, `note?` | 보고서 제출. 마감, 수행 기간, 팀원 여부 거절 이유를 그대로 돌려준다 | `ReportSubmissionService` |
| `list_open_programs` | 없음 | 지금 등록할 수 있는 학생 등록 프로그램과 등록 기간, 분과, 지원서 문항 | 프로젝트 찾기 조회 |
| `register_project` | `programId`, `title`, `description`, `divisionId?`, 문항 답, `teamId?` | 새 프로젝트 등록과 승인 요청. 팀이 없으면 1인 팀을 만든다. 승인 없는 프로그램이면 바로 공개 | 웹 등록 창과 같은 서비스(`CreateTopicService`, 학생 팀 만들기) |

파일 올리기는 두 번에 나뉜다. AI 가 `start_upload` 로 주소를 받고, 그 주소로 파일을 보낸 뒤(Claude Code 와 Codex 는 셸로 `curl -T`), 받은 `uploadId` 를 `submit_report` 나 `set_thumbnail` 에 넘긴다. 업로드 완료 확인과 형식 검사(앞 16바이트)는 기존 경로가 한다. claude.ai 처럼 내 파일을 못 다루는 곳은 GitHub 이미지 주소만 된다.

`imageUrl` 허용 목록과 리다이렉트, 크기, 시간 제한은 10월 설계의 `set_thumbnail` 규칙을 그대로 쓴다(GitHub 호스트만, https 만, 20MB, 10초, 다른 호스트로의 리다이렉트 거절).

## 구조

새 모듈 `ai-access`(domain, application, infrastructure, ui). 아키텍처 시험 규칙을 따른다.

| 자리 | 맡는 일 |
|---|---|
| `ai-access/application` | 호출자 확인(`resolveMcpActor`: 토큰이나 키로 학생과 허용 프로그램 알아내기), 예비 키 서비스, 안내 메일 보내기 |
| `ai-access/infrastructure` | 키 표 저장소, OAuth 설정, 메일 작업 등록 |
| `src/app/api/mcp/route.ts` | 호출자 확인 뒤 도구마다 기존 서비스를 부른다. 저장 규칙은 두지 않는다 |
| `src/app/account/ai` | AI 연결 화면 |

## 보안 정리

- 기본 흐름에 비밀값이 오가지 않는다. 메일에는 링크와 명령만.
- 예비 키는 원문을 저장하지 않고 한 번만 보인다.
- 학생 한 명이 닿는 범위는 자기 프로젝트, 그리고 AI 연결이 켜진 프로그램뿐이다. 웹에서 못 하는 일은 MCP 로도 못 한다.
- 관리자가 프로그램 토글을 끄거나, 학생이 앱 연결을 끊거나, 계정이 비활성이 되면 그 자리에서 막힌다.
- Claude 앱은 Anthropic 서버에서 접속하므로 `/api/mcp` 와 OAuth 경로가 학교 밖에서 열려 있어야 한다. 배포 뒤 실제 연결로 확인한다.

## 시험

- domain: 허용 범위 계산(켜진 프로그램, 팀원 여부), 이미지 주소 허용 목록
- application: 학생 아님, 비활성, 꺼진 프로그램, 남의 프로젝트, 만료와 끊긴 키는 거절. 예비 키 새로 만들면 이전 키 무효
- MCP 라우트: 토큰 없으면 401 과 `WWW-Authenticate`. `tools/list` 목록. 도구마다 기존 서비스를 부르고 거절 이유를 그대로 돌려주는지. 속도 제한
- 손 확인: 운영 주소에 Codex, Claude Code, Claude 앱으로 실제 연결해서 결과물 채우기, 보고서 제출, 새 등록

## 일정과 PR

| PR | 내용 | 마이그레이션 |
|---|---|---|
| 1 | 프로그램 AI 연결 토글, OAuth 제공자, `/api/mcp` 와 읽기 도구(`list_my_projects`, `get_project`), AI 연결 화면 | 토글, OAuth 표 |
| 2 | 결과물 도구(`update_showcase`, `start_upload`, `set_thumbnail`, `add_photo`), 예비 키 | 키 표 |
| 3 | `submit_report`, `list_open_programs`, `register_project`, 안내 메일 | 없음 |

PR 1 이 나가면 연결과 읽기를 실제 도구로 먼저 확인한다. OAuth 가 막히면 PR 2 의 예비 키를 앞당겨 연결부터 연다.

## 범위 밖

- 교수, 관리자 도구(제출물과 결과물 내려받기, 점수표). 다음 설계
- Claude, ChatGPT 마켓플레이스 신청
- 프로젝트 지우기, 팀원 초대와 내보내기
- 10월 설계의 "개인 프로젝트 바로 올리기" 프로그램 옵션과 한 화면 올리기. 필요하면 따로 진행
