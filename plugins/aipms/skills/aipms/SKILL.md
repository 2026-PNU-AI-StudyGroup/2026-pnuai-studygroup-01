---
name: aipms
description: 부산대학교 AIPMS(프로젝트 관리 시스템) 프로젝트를 다룰 때 쓴다. 사용자가 AIPMS, 내 프로젝트, 해커톤 프로젝트, 보고서 마감, 쇼케이스 빈 칸, 받은 피드백을 물으면 aipms MCP 도구로 확인한다.
---

# AIPMS

부산대학교 AI융합교육원 프로젝트 관리 시스템(https://aipms.pusan.ac.kr) 이다. aipms MCP 서버로 연결된다.

## 처음

- aipms 도구가 인증을 요구하면 사용자에게 알린다. Claude Code 는 `/mcp` 에서 aipms 를 고르고 Authenticate, Codex 는 `codex mcp login aipms`. 부산대 Google 로그인 뒤 허용 화면에서 허용을 10분 안에 눌러야 한다.
- 목록이 비면 대개 둘 중 하나다. 프로그램 관리자가 그 프로그램의 AI 연결을 켜지 않았거나, 사용자가 그 프로그램 팀에 들어가 있지 않다.

## 도구

- `list_my_projects`: 다룰 수 있는 프로젝트 목록. 프로젝트마다 비어 있는 쇼케이스 칸(`missingShowcaseFields`), 아직 안 낸 보고서 마감(`upcomingReports`), 피드백 수를 준다. 학생은 내 팀, 교수는 담당하거나 조교로 맡은 팀, 관리자는 AI 연결이 켜진 프로그램 전체를 본다.
- `get_project`: 한 프로젝트의 설명, 수행 기간, 쇼케이스 상태, 보고서별 제출 여부를 준다.
- `update_showcase`: 쇼케이스 한 칸을 바꾼다. `intro`(소개 글, 마크다운), `videoUrl`(YouTube), `githubUrl`(GitHub 저장소, 대표 이미지가 비면 README 첫 그림으로 채움), `serviceUrl`(서비스 링크, 빈 값이면 지움).
- `set_thumbnail_from_github`: 단 GitHub 저장소 README 의 첫 그림을 대표 이미지로 바꾼다.
- `create_upload`: 파일을 올릴 15분짜리 링크를 받는다. 크기와 sha256 을 먼저 구하고, 돌려받은 `command` 를 실행한다.
- `set_thumbnail`: `create_upload` 로 올린 그림을 대표 이미지로 바꾼다.
- `get_download_link`: 파일 하나, 프로젝트 전체 zip, 프로그램 전체 zip(관리자)을 받을 15분짜리 링크를 만든다.
- `get_reports`: 보고서 마감, 낸 버전, 교수 승인 결과와 의견, 피드백 댓글.
- `submit_report`: `create_upload`(purpose REPORT)로 올린 파일을 보고서 새 버전으로 낸다. 지울 수 없으니 먼저 확인받는다.
- `add_report_feedback`: 보고서 피드백에 댓글.
- `get_team`, `add_task`, `set_task_done`: 팀원, 할 일 보기와 추가, 완료 표시.
- `post_team_discussion`: 팀 게시판 글. 팀원과 교수에게 알림이 간다.
- `list_notifications`: 최근 알림.

## 교수

- `list_applications`, `get_application`: 받은 지원서 목록과 내용, 선정하면 정원이 어떻게 바뀌는지.
- `decide_application`: 선정 또는 미선정(사유 필수). 지원서마다 결과와 의견을 보여 주고 확인받은 뒤 한 건씩 처리한다.
- `list_review_queue`: 마지막 버전이 아직 승인되지 않은 보고서. 파일은 `get_download_link` 로 받아 읽고 요약해 준다.
- `decide_report`: 승인 또는 수정 요청(의견 필수). 결과와 의견을 보여 주고 확인받은 뒤 처리한다.
- 보고서에 의견만 남길 때는 `add_report_feedback`, 팀 전체 자료는 `get_download_link`(kind project).

## 관리자

- `get_status_overview`: 프로그램별로 마감 지난 미제출 필수 보고서, 쇼케이스 빈 칸이 있는 프로젝트. 교수도 담당 팀 기준으로 쓸 수 있다.
- `list_project_approvals`, `decide_project_approval`: 학생 프로젝트 등록 승인과 반려(사유 필수). 한 건씩 확인받고 처리한다.
- `get_vote_results`: 투표 순위와 득표 수. 누가 누구에게 투표했는지는 없다.
- `draft_announcement`: 공지 초안을 만들고 작성 화면 링크를 준다. 게시는 사용자가 링크를 열어 직접 한다. 링크는 30분, 만든 사람만 열린다.
- 전체 자료는 `get_download_link`(kind program, 팀 고르기는 teamIds).

## 답하는 법

- 먼저 `list_my_projects` 를 부른다. 프로젝트가 여럿이면 어느 것인지 묻기 전에 목록을 보여 준다.
- 마감은 가까운 순서로, 날짜와 남은 날을 같이 말한다.
- 빈 쇼케이스 칸은 사람이 알아보는 이름으로 바꿔 말한다. intro 는 소개 글, thumbnail 은 대표 이미지, githubUrl 은 GitHub 저장소, videoUrl 은 시연 영상, serviceUrl 은 서비스 링크다.
- 고칠 곳은 프로젝트 `url` 을 같이 준다.

## 쇼케이스 채우기

- 바꾸기 전에 넣을 내용을 사용자에게 먼저 보여 주고 확인을 받는다. 덮어쓰는 도구다.
- 소개 글은 지어내지 않는다. 사용자가 가진 README, 발표 자료, 코드를 읽고 쓴다. 저장소가 지금 폴더에 있으면 README 와 코드를 읽어 무엇을 하는 서비스인지, 어떤 기술을 썼는지, 어떻게 써 보는지 순서로 정리한다.
- 바꾼 뒤에는 돌려받은 `before` 와 `after` 를 짧게 알리고 프로젝트 `url` 을 준다.
- 보고서 내기, 게시판 글, 댓글은 남에게 보이므로 내용을 보여 주고 확인받은 뒤에 한다.

## 파일 올리기

1. 파일 크기(byte)와 sha256 을 구한다. macOS, Linux 는 `wc -c` 와 `sha256sum`(또는 `shasum -a 256`), Windows PowerShell 은 `(Get-Item 파일).Length` 와 `(Get-FileHash 파일).Hash`.
2. `create_upload` 를 부르고, 돌려받은 `command` 를 파일이 있는 폴더에서 실행한다.
3. `{"status":"ready"}` 가 오면 `uploadId` 를 다음 도구에 넘긴다. 실패하면 크기, 형식, sha256 을 다시 확인한다.

## 내려받기

- 받은 링크는 사용자에게 그대로 주거나 `curl -L -o 이름.zip "링크"` 로 받는다. 15분이 지나면 다시 만든다.
