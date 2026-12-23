# UI 용어 감사 (2026-12)

기준: 쉬운 말로 풀어 쓴 문구 대신 정확한 표준 용어를 쓴다(사람마다→개인별, 누가 쓰나→응답 단위). 익숙한 서비스를 본뜬 기능은 그 서비스의 공식 한국어 용어를 쓴다(구글 폼: 질문, 응답, 필수, 단답형, 장문형, 객관식 질문, 체크박스, 드롭다운, 날짜, 설정, 섹션). 문구는 짧게, 구분자는 가운뎃점(·).

대상: `src/shared/i18n/ui-messages.en.json`의 한국어 키 3,650개 중 지금 화면에 쓰이는 것(위치를 확인한 것만). 키만 남고 코드에서 쓰이지 않는 문구, 법정 문서(개인정보 처리방침), 이미 정확한 긴 안내문은 뺐다. 위치는 `origin/main` 기준 `chore/precise-terms` 워크트리에서 확인했다.

규모: 바꿀 문구 150행 · 판단 필요(○) 43행.

## 상위 30개

가장 자주 보이는 화면이고 가장 헷갈리는 것부터.

| # | 현재 문구 | 위치 | 바꿀 문구 | 이유 | 판단 필요 |
|---|---|---|---|---|---|
| 1 | 주제 관리 | `src/app/professor/topics/page.tsx:131`<br>`src/app/_components/app-shell.tsx:51` | 프로젝트 관리 | 메뉴·제목. 다른 화면은 모두 '프로젝트'(490회) | ○ |
| 2 | 소속 학생, 지도교수, 담당 교수 | `src/app/announcements/_components/announcement-form.tsx:155` | 팀원, 지도교수 | '지도교수'와 '담당 교수'가 한 줄에 함께 나와 다른 사람처럼 읽힘 | ○ |
| 3 | 프로젝트 올리기 | `src/modules/topic/ui/personal-project-form.tsx:82` | 프로젝트 등록 | '등록'이 표준(프로젝트 등록 다수)·'올리기'는 구어 |  |
| 4 | 신청서 받기 | `src/app/topics/_management/program-application-panel.tsx:54` | 신청서 접수 | 구글 폼의 '응답 받기'에 해당. '받기'는 학생 화면 '양식 받기'(다운로드)와 같은 말 | ○ |
| 5 | 양식 받기 | `src/app/topics/_components/program-application-card.tsx:58` | 양식 다운로드 | '받기'는 관리자 화면의 '신청서 받기'(접수)와 같은 말로 다른 동작 |  |
| 6 | 지원 질문 | `src/app/topics/_components/topic-application-editor.tsx:168` | 지원서 질문 | '지원서 문항'·'지원 질문'·'질문' 혼용. 구글 폼 용어 '질문'으로 | ○ |
| 7 | 응답 조건 | `src/modules/topic/ui/topic-form.tsx:554` | 필수 여부·글자 수 제한 | 무엇의 조건인지 모호. 실제 내용은 필수·글자 수 | ○ |
| 8 | 개인 프로젝트 바로 올리기 | `src/app/topics/_management/program-form.tsx:162`<br>`src/app/topics/_management/program-management-forms.tsx:144` | 개인 프로젝트 바로 공개 | 같은 설정을 '바로 올리기'·'바로 공개' 두 이름으로 부름 | ○ |
| 9 | 편집 | `src/app/_components/view-switch.tsx:16`<br>`src/app/_components/view-switch.tsx:26` | 수정 화면 | '방문자 화면'과 짝인 전환 탭·'편집'은 여기만 쓰임 | ○ |
| 10 | 방문자 화면 | `src/app/projects/[projectId]/artifacts/page.tsx:100`<br>`src/app/projects/[projectId]/_components/showcase-save-all-bar.tsx:88` | 공개 화면 | '방문자'는 정의 없는 말·로그인 없이 보이는 '공개' 페이지 | ○ |
| 11 | 담당자 결정 대기 | `src/app/dashboard/_components/project-application-list.tsx:61` | 담당 교수 결정 대기 | '담당자'는 할 일 담당자와 같은 말 | ○ |
| 12 | 관계자 전용 | `src/app/projects/[projectId]/evaluations/page.tsx:22`<br>`src/app/projects/[projectId]/evaluations/page.tsx:23` | 교수·관리자 전용 | '관계자'는 정의 없는 말 |  |
| 13 | 내부 심사 | `src/app/topics/_management/program-scoreboard-panel.tsx:65`<br>`src/app/topics/_management/program-scoreboard-panel.tsx:260` | 지도교수·관리자 채점 | 집계표 열. '학교 심사위원'도 학내 인원이라 '내부'가 누구인지 모호 | ○ |
| 14 | 프로젝트 대표 | `src/modules/topic/ui/topic-form.tsx:213`<br>`src/modules/topic/ui/topic-form.tsx:286` | 팀장 | 학생 등록 양식의 대표 학생. 팀 화면은 '팀장'(58회) | ○ |
| 15 | 대표 지원자 | `src/app/professor/applications/_components/received-application-detail.tsx:94` | 팀장 | 팀 지원서의 대표. 팀 화면은 '팀장' |  |
| 16 | 보고서 참여자에게 공개 | `src/app/projects/[projectId]/_components/report-score-feedback-forms.tsx:40` | 팀원·지도교수에게 공개 | '보고서 참여자'는 정의 없는 말 | ○ |
| 17 | 지도 | `src/app/projects/[projectId]/_components/team-people-panel.tsx:136` | 지도교수·조교 | 팀 화면 카드 제목. '지도'만으로는 지도(map)와도 혼동 |  |
| 18 | 프로젝트 토론 | `src/modules/email/ui/email-delivery-presentation.ts:27` | 팀 대화 | 같은 기능(프로젝트 대화방)을 '팀 대화'(5회)로 통일 |  |
| 19 | 팀장 위임 | `src/app/projects/[projectId]/_components/team-people-panel.tsx:400`<br>`src/app/projects/[projectId]/_components/team-people-panel.tsx:402` | 팀장 변경 | '위임'·'이전'·'인계'·'변경' 4가지 혼용 | ○ |
| 20 | 초대 철회 | `src/app/teams/_components/student-team-controls.tsx:74` | 초대 취소 | 같은 동작이 팀 '철회'·조교 '취소'·심사위원 '회수' 세 가지 | ○ |
| 21 | {0} 님을 팀에서 내보내시겠습니까? | `src/app/teams/_components/student-team-controls.tsx:91` | {0} 님을 팀에서 제외하시겠습니까? | '내보내기'는 Export 버튼 이름과 같음 |  |
| 22 | 제출 구분 | `src/app/topics/_management/program-create-definition-builders.tsx:284`<br>`src/app/topics/_management/program-create-definition-builders.tsx:354` | 필수 여부 | 값이 '필수/선택'인데 '구분'은 무엇을 나누는지 모호 |  |
| 23 | 채점 시트 | `src/app/advisor/sheet/[rubricId]/page.tsx:49` | 채점표 | '채점표'(72회)로 통일 |  |
| 24 | {0}칸 비었음 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:296` | 미입력 {0}개 | '칸' |  |
| 25 | repository가 없어요 | `src/app/projects/[projectId]/_components/github-showcase-import.tsx:179`<br>`src/app/topics/_management/program-management-forms.tsx:172` | GitHub 저장소 없음 | 영문 'repository'와 '저장소'(8회) 혼용·해요체 혼용 | ○ |
| 26 | 직접 고치기 | `src/app/projects/[projectId]/_components/github-showcase-import.tsx:214` | 직접 수정 | '수정'(51회)로 통일 |  |
| 27 | 한 번에 올리기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:164` | 일괄 업로드 | '한 번에 올리기'는 구어·'일괄 업로드'가 정확 |  |
| 28 | {0} 수정 요청을 받았습니다. {1}까지 수정본을 내 주세요. | `src/app/projects/[projectId]/reports/page.tsx:38` | {0} 수정 요청을 받았습니다. {1}까지 수정본을 제출해 주세요. | '내 주세요'→'제출해 주세요'·'제출'(129회)로 통일 |  |
| 29 | 사업 둘러보기 | `src/app/programs/page.tsx:75` | 프로그램 둘러보기 | '프로그램'(216회)과 '사업'(13회) 혼용 | ○ |
| 30 | 수행 기간, 할 일, 보고서 마감 전. 팀마다 따로 옵니다. | `src/app/account/_components/email-preference-form.tsx:18` | 수행 기간·할 일·보고서 마감 전 발송 · 팀별 발송 | '팀마다 따로 옵니다'→'팀별 발송'(사용자 예시: 사람마다→개인별) |  |

## 용어 통일 기준

근거의 숫자는 `ui-messages.en.json` 한국어 키 가운데 그 말을 포함한 키 수.

| 개념 | 정한 용어 | 버릴 용어 | 근거 | 판단 필요 |
|---|---|---|---|---|
| 파일 전송 | 업로드 | 올리기·올릴·올린 | 키 기준 업로드 23 · 올리기 계열 40. 파일 입력의 표준 용어 |  |
| 프로젝트 생성 | 등록 | 올리기 | '프로젝트 등록' 계열 키 25개 이상 |  |
| 보고서·파일 제출 | 제출 | 내기·내다·냈습니다·냄 | 제출 129 · 내기 계열 약 30 |  |
| 내용 변경 | 수정 | 고치기·고칠·고친·편집 | 수정 51 · 고치 계열 12 · 편집 3 |  |
| 삭제 | 삭제 | 지우기·지웠습니다 | 삭제 70 · 지우 계열 9 |  |
| 목록에서 빼기 | 제외 | 빼기·내보내기 | '내보내기'는 Export 버튼 이름과 겹침. 팀원 제외 키 다수 |  |
| 파일 내려받기 | 다운로드 | 내려받기·받기 | 내려받기 13 · 다운로드 5지만 '업로드'와 짝이 맞고 '받기'는 '접수'와 겹침 | ○ |
| 학생이 하는 과제 | 프로젝트 | 주제·과제·작품·출품작 | 프로젝트 490 · 주제 13. 교수 메뉴만 '주제 관리' | ○ |
| 운영 단위 | 프로그램 | 사업 | 프로그램 216 · 사업 13 | ○ |
| 프로그램 안 하위 묶음 | 분과 | 트랙 | 분과 65 · 트랙 4 |  |
| 프로그램 묶음(대분류) | 대분류 | 분류·프로그램 분류 | 관리자 화면 이름은 '대분류'·설정 칸은 '분류' | ○ |
| 팀 대표 학생 | 팀장 | 대표·대표 지원자·프로젝트 대표 | 팀장 58 · 대표(사람) 3 |  |
| 프로젝트 책임 교수 | 지도교수(학생 등록형)·담당 교수(교수 등록형) | 프로젝트 관리자·프로젝트 담당자·지정 교수 | 지도교수 16 · 담당 교수 4 · '프로젝트 관리자'는 시스템 관리자와 혼동 | ○ |
| 할 일 책임자 | 담당자 | 맡은 사람·담당 | 담당자 18 |  |
| 프로그램 책임 관리자 | 담당 관리자 | 담당자·대표 | '담당자'는 할 일 담당자와 겹침 |  |
| 채점 양식 | 채점표 | 평가표·채점 시트 | 채점표 72 · 평가표 2 · 채점 시트 1 |  |
| 외부 위원 | 외부 심사위원 | 자문·위원·외부(칩) | 외부 심사위원 56 · 자문 5 |  |
| 교수·관리자 위원 | 학교 심사위원 | 학교(칩) | 학교 심사위원 4 |  |
| 지도교수·관리자 채점 | (결정 필요) | 내부 심사 | '학교 심사위원'도 학내 인원이라 '내부'가 모호 | ○ |
| 심사 점수 합산 | 집계 | 취합·정리 | 점수 집계·투표 집계·심사 집계 |  |
| 팀원 모집 게시물 | 모집 공고 | 모집 글 | 모집 공고 13 · 모집 글 6 |  |
| 지원자가 적는 역할 | 희망 역할 | 예상 역할·맡을 역할 | 희망 역할이 지원서 칸 이름 |  |
| 팀 만들기 | 구성 | 꾸리기·꾸린·꾸려진 | 구성 55 · 꾸 계열 19 |  |
| 팀 대화방 | 팀 대화 | 프로젝트 토론·팀 게시판 | 화면 메뉴 이름이 '팀 대화' |  |
| 팀 작업 화면 | 팀 작업 공간 | 팀 워크스페이스·팀 작업공간 | 세 표기 혼용 | ○ |
| 그림 파일 | 이미지(사진은 사진 업로드에 한정) | 그림 | 이미지 50 · 그림 11 |  |
| GitHub 저장소 | GitHub 저장소 | repository | 저장소 8 · repository 18. 영문·한글 혼용 | ○ |
| 초대 무르기 | 초대 취소 | 초대 철회·초대 회수 | 취소 4 · 철회 6 · 회수 8. 링크 무효화는 '링크 회수'로 따로 | ○ |
| 권한 빼기 | 권한 해제 | 권한 회수 | 해제 9 · 회수 7 |  |
| 팀장 넘기기 | 팀장 변경 | 위임·이전·인계 | 위임 3 · 인계 12 · 이전 다수 혼용 | ○ |
| 팀·채점표 맡기기 | 배정 | 할당 | 배정 15 · 할당 14. 사람·팀에는 '배정' | ○ |
| 끝난 상태 | 종료 | 끝난·끝남 | 종료 66 · 끝 19 |  |
| 입력 자리 | 항목 | 칸 | 칸 21. 채점표·연락처·쇼케이스 모두 '항목' |  |
| 지원서 질문 | 질문(구글 폼 용어) | 문항·지원 질문 | 질문 29 · 문항 14 | ○ |
| 글 쓴 사람 | 작성자 | 글쓴이 | 작성자 2 · 글쓴이 1 |  |
| 운영 주체 | 관리자 | 운영진·관계자·교수진 | 관리자 119 · 운영진 10 · 관계자 5 | ○ |
| 공개 페이지 | 공개 화면 | 방문자 화면 | '방문자'는 정의 없는 말 | ○ |
| 용량 단위 | MB | MiB | MB 19 · MiB 6 |  |

## 바꿀 문구

### 학생 화면

62행

| 현재 문구 | 위치 | 바꿀 문구 | 이유 | 판단 필요 |
|---|---|---|---|---|
| 프로젝트 올리기 | `src/modules/topic/ui/personal-project-form.tsx:82` | 프로젝트 등록 | '등록'이 표준(프로젝트 등록 다수)·'올리기'는 구어 |  |
| 올리는 중 | `src/modules/topic/ui/personal-project-form.tsx:82` | 등록 중 | 버튼 진행 상태도 '등록'으로 통일 |  |
| 이미지 올리기 | `src/app/projects/[projectId]/_components/showcase-manager.tsx:191` | 이미지 업로드 | 파일 전송은 '업로드'(23회)로 통일 |  |
| 한 번에 올리기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:164` | 일괄 업로드 | '한 번에 올리기'는 구어·'일괄 업로드'가 정확 |  |
| {0}/{1} 올리는 중 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:271` | {0}/{1} 업로드 중 | 업로드 통일 |  |
| 올릴 파일 고르기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:184` | 업로드할 파일 선택 | '고르기'→'선택', '올릴'→'업로드할' |  |
| 파일 고르기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:157` | 파일 선택 | 표준 파일 입력 용어 |  |
| 올릴 수 없는 형식입니다. | `src/app/projects/[projectId]/_lib/bulk-upload-plan.ts:52` | 업로드할 수 없는 파일 형식입니다. | 업로드 통일 |  |
| 멈추기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:273` | 업로드 중지 | 무엇을 멈추는지 화면에 없음 |  |
| 빼기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:254` | 제외 | '빼기'는 구어·목록에서 빼는 동작은 '제외' |  |
| {0} 빼기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:214` | {0} 제외 | '빼기'는 구어·목록에서 빼는 동작은 '제외' |  |
| README 에서 쓸 수 있는 그림을 찾지 못했어요. 대표 이미지를 직접 올려 주세요. | `src/modules/github-readme/ui/github-readme-messages.ts:16` | README에서 사용할 이미지를 찾지 못했습니다. 대표 이미지를 직접 업로드해 주세요. | 그림→이미지·해요체→합니다체·올려→업로드 |  |
| repository가 없어요 | `src/app/projects/[projectId]/_components/github-showcase-import.tsx:179`<br>`src/app/topics/_management/program-management-forms.tsx:172` | GitHub 저장소 없음 | 영문 'repository'와 '저장소'(8회) 혼용·해요체 혼용 | ○ |
| GitHub repository 주소 | `src/app/projects/[projectId]/_components/github-showcase-import.tsx:161`<br>`src/modules/topic/ui/personal-project-form.tsx:65` | GitHub 저장소 주소 | 'GitHub 저장소'로 통일 |  |
| README 가 없어요. 칸을 직접 채워 주세요. | `src/modules/github-readme/ui/github-readme-messages.ts:7` | README가 없습니다. 항목을 직접 입력해 주세요. | 해요체·'칸' |  |
| repository를 열 수 없어요. 공개 repository인지 확인하거나 칸을 직접 채워 주세요. | `src/modules/github-readme/ui/github-readme-messages.ts:6` | GitHub 저장소를 열 수 없습니다. 공개 저장소인지 확인하거나 항목을 직접 입력해 주세요. | repository·해요체·'칸' |  |
| GitHub 응답이 늦어요. 잠시 뒤 다시 눌러 주세요. | `src/modules/github-readme/ui/github-readme-messages.ts:8` | GitHub 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요. | 해요체·'눌러'보다 '다시 시도'가 표준 오류 문구 |  |
| GitHub 가져오기를 너무 자주 눌렀어요. 10분 뒤 다시 시도해 주세요. | `src/modules/github-readme/ui/github-readme-messages.ts:10` | GitHub 가져오기 요청이 너무 많습니다. 10분 후 다시 시도해 주세요. | 해요체 |  |
| GitHub 요청 한도를 다 썼어요. 잠시 뒤 다시 눌러 주세요. | `src/modules/github-readme/ui/github-readme-messages.ts:9` | GitHub 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요. | 해요체·'다 썼어요'→'초과했습니다' |  |
| 직접 고치기 | `src/app/projects/[projectId]/_components/github-showcase-import.tsx:214` | 직접 수정 | '수정'(51회)로 통일 |  |
| README 양식 받기 | `src/app/projects/[projectId]/_components/github-showcase-import.tsx:154` | README 양식 다운로드 | '받기'는 받는 쪽인지 내려받는 쪽인지 모호 |  |
| 편집 | `src/app/_components/view-switch.tsx:16`<br>`src/app/_components/view-switch.tsx:26` | 수정 화면 | '방문자 화면'과 짝인 전환 탭·'편집'은 여기만 쓰임 | ○ |
| 방문자 화면 | `src/app/projects/[projectId]/artifacts/page.tsx:100`<br>`src/app/projects/[projectId]/_components/showcase-save-all-bar.tsx:88` | 공개 화면 | '방문자'는 정의 없는 말·로그인 없이 보이는 '공개' 페이지 | ○ |
| 프로젝트 소개 글은 결과물 화면에서 고칩니다. | `src/app/projects/[projectId]/_components/team-project-info-form.tsx:37` | 프로젝트 소개 글은 결과물 화면에서 수정합니다. | 고치다→수정 |  |
| 떠나면 고친 내용이 사라집니다. | `src/app/projects/[projectId]/_components/showcase-save-all-bar.tsx:77` | 이동하면 수정한 내용이 사라집니다. | 고치다→수정 |  |
| 맡을 역할 | `src/app/recruitments/_components/recruitment-post-list.tsx:47`<br>`src/app/recruitments/_components/recruitment-post-list.tsx:108` | 모집 역할 | 팀원 모집 공고의 역할 칸. '맡을'·'예상'·'희망' 3가지가 섞임 |  |
| 예상 역할 | `src/app/topics/[topicId]/page.tsx:223`<br>`src/modules/topic/ui/managed-project-summary.tsx:29` | 희망 역할 | 지원자가 적는 역할은 '희망 역할'로 통일 |  |
| 모집 글에 지원했습니다. | `src/app/_actions/recruitment-actions.ts:35` | 모집 공고에 지원했습니다. | '모집 공고'(13회)로 통일·'글'은 모호 |  |
| 모집 글을 등록했습니다. | `src/app/_actions/recruitment-actions.ts:27` | 모집 공고를 등록했습니다. | '모집 공고'(13회)로 통일·'글'은 모호 |  |
| {0} 수정 요청을 받았습니다. {1}까지 수정본을 내 주세요. | `src/app/projects/[projectId]/reports/page.tsx:38` | {0} 수정 요청을 받았습니다. {1}까지 수정본을 제출해 주세요. | '내 주세요'→'제출해 주세요'·'제출'(129회)로 통일 |  |
| 한글(HWP, HWPX) 또는 PDF 파일만 낼 수 있으며 최대 용량은 20MB입니다. | `src/modules/file/ui/upload-file.ts:239` | 한글(HWP, HWPX) 또는 PDF 파일만 제출할 수 있으며 최대 용량은 20MB입니다. | '내 주세요'→'제출해 주세요'·'제출'(129회)로 통일 |  |
| 한글(HWP, HWPX) 또는 PDF 파일만 낼 수 있습니다. | `src/modules/file/application/manage-upload.ts:187` | 한글(HWP, HWPX) 또는 PDF 파일만 제출할 수 있습니다. | '내 주세요'→'제출해 주세요'·'제출'(129회)로 통일 |  |
| 양식 받기 | `src/app/topics/_components/program-application-card.tsx:58` | 양식 다운로드 | '받기'는 관리자 화면의 '신청서 받기'(접수)와 같은 말로 다른 동작 |  |
| 보고서 참여자에게 공개 | `src/app/projects/[projectId]/_components/report-score-feedback-forms.tsx:40` | 팀원·지도교수에게 공개 | '보고서 참여자'는 정의 없는 말 | ○ |
| 지도 | `src/app/projects/[projectId]/_components/team-people-panel.tsx:136` | 지도교수·조교 | 팀 화면 카드 제목. '지도'만으로는 지도(map)와도 혼동 |  |
| 담당별 남은 할 일 | `src/app/projects/[projectId]/tasks/page.tsx:186` | 담당자별 남은 할 일 | 할 일 담당자는 '담당자'(18회) |  |
| 모두 끝남 | `src/app/topics/_components/project-portal-chrome.tsx:81` | 모두 완료 | 상태명은 '완료' |  |
| 프로젝트 토론 | `src/modules/email/ui/email-delivery-presentation.ts:27` | 팀 대화 | 같은 기능(프로젝트 대화방)을 '팀 대화'(5회)로 통일 |  |
| 수행 기간, 할 일, 보고서 마감 전. 팀마다 따로 옵니다. | `src/app/account/_components/email-preference-form.tsx:18` | 수행 기간·할 일·보고서 마감 전 발송 · 팀별 발송 | '팀마다 따로 옵니다'→'팀별 발송'(사용자 예시: 사람마다→개인별) |  |
| 지원 받기 | `src/modules/topic/ui/topic-form.tsx:598` | 팀원 모집함 | '팀원 모집' 항목 값. '지원 받기'는 '지원'(프로젝트 지원)과 혼동 |  |
| 지원 안 받기 | `src/modules/topic/ui/topic-form.tsx:598` | 팀원 모집 안 함 | '팀원 모집' 항목 값. '지원 받기'는 '지원'(프로젝트 지원)과 혼동 |  |
| 프로젝트 대표 | `src/modules/topic/ui/topic-form.tsx:213`<br>`src/modules/topic/ui/topic-form.tsx:286` | 팀장 | 학생 등록 양식의 대표 학생. 팀 화면은 '팀장'(58회) | ○ |
| 프로젝트 대표를 지정해 주세요. | `src/modules/topic-approval/application/manage-topic-approvals.ts:131` | 팀장을 지정해 주세요. | 학생 등록 양식의 대표 학생. 팀 화면은 '팀장'(58회) | ○ |
| 지원 질문 | `src/app/topics/_components/topic-application-editor.tsx:168` | 지원서 질문 | '지원서 문항'·'지원 질문'·'질문' 혼용. 구글 폼 용어 '질문'으로 | ○ |
| 담당자 결정 대기 | `src/app/dashboard/_components/project-application-list.tsx:61` | 담당 교수 결정 대기 | '담당자'는 할 일 담당자와 같은 말 | ○ |
| 관계자 전용 | `src/app/projects/[projectId]/evaluations/page.tsx:22`<br>`src/app/projects/[projectId]/evaluations/page.tsx:23` | 교수·관리자 전용 | '관계자'는 정의 없는 말 |  |
| 받는 중 | `src/app/topics/_components/program-application-card.tsx:56`<br>`src/app/topics/_management/program-management-workspace.tsx:436` | 접수 중 | 구글 폼의 '응답 받기'에 해당. '받기'는 학생 화면 '양식 받기'(다운로드)와 같은 말 |  |
| 초대 철회 | `src/app/teams/_components/student-team-controls.tsx:74` | 초대 취소 | 같은 동작이 팀 '철회'·조교 '취소'·심사위원 '회수' 세 가지 | ○ |
| 팀장 위임 | `src/app/projects/[projectId]/_components/team-people-panel.tsx:400`<br>`src/app/projects/[projectId]/_components/team-people-panel.tsx:402` | 팀장 변경 | '위임'·'이전'·'인계'·'변경' 4가지 혼용 | ○ |
| {0} 님을 팀에서 내보내시겠습니까? | `src/app/teams/_components/student-team-controls.tsx:91` | {0} 님을 팀에서 제외하시겠습니까? | '내보내기'는 Export 버튼 이름과 같음 |  |
| 팀원을 내보냈습니다. | `src/app/teams/_actions/student-team-actions.ts:85` | 팀원을 제외했습니다. | '내보내기'는 Export 버튼 이름과 같음 |  |
| 할당된 채점표가 없습니다 | `src/app/projects/[projectId]/evaluations/page.tsx:122` | 배정된 채점표가 없습니다 | '할당'(14회)·'배정'(15회) 혼용. 사람·팀에는 '배정' | ○ |
| 저장한 것이 없습니다. | `src/app/projects/[projectId]/_actions/github-showcase-actions.ts:76` | 저장한 항목이 없습니다. | '것' |  |
| 서비스 링크를 지웠습니다. | `src/app/projects/[projectId]/_actions/team-report-actions.ts:283` | 서비스 링크를 삭제했습니다. | '삭제'(70회)로 통일 |  |
| 비공개 사업 | `src/app/topics/_components/project-portal-chrome.tsx:55` | 비공개 프로그램 | '프로그램'(216회)과 '사업'(13회) 혼용 | ○ |
| 사업 기간과 보고서 마감 | `src/app/projects/[projectId]/page.tsx:247` | 프로그램 기간과 보고서 마감 | '프로그램'(216회)과 '사업'(13회) 혼용 | ○ |
| 관리자에게만 보이는 비공개 사업 미리보기입니다. | `src/app/topics/_components/project-explorer-view.tsx:49` | 관리자에게만 보이는 비공개 프로그램 미리보기입니다. | '프로그램'(216회)과 '사업'(13회) 혼용 | ○ |
| 빈 연락처 {0}칸 | `src/app/account/page.tsx:59` | 미입력 연락처 {0}개 | '칸' |  |
| 사진은 5MiB 이하여야 합니다. | `src/app/account/_lib/profile-photo-upload.ts:18`<br>`src/modules/identity/domain/profile-image-policy.ts:39` | 사진은 5MB 이하여야 합니다. | 'MiB'(6회)·'MB'(19회) 혼용 |  |
| 다시 올리기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:267` | 다시 업로드 | 업로드 통일 |  |
| 사진 {0}장, 자료 {1}개 올리기 | `src/app/projects/[projectId]/_components/bulk-artifact-upload.tsx:47` | 사진 {0}장, 자료 {1}개 업로드 | 일괄 업로드 버튼(uploadButtonLabel) |  |
| 방문자 화면 보기 | `src/app/projects/[projectId]/page.tsx:184`<br>`src/app/projects/[projectId]/artifacts/page.tsx:125` | 공개 화면 보기 | '방문자 화면'과 같은 이유 | ○ |

### 교수 화면

11행

| 현재 문구 | 위치 | 바꿀 문구 | 이유 | 판단 필요 |
|---|---|---|---|---|
| 열린 팀원 모집 글 | `src/app/professor/topics/[topicId]/page.tsx:104` | 모집 중인 팀원 모집 공고 | '모집 공고'(13회)로 통일·'글'은 모호·'열린' 대신 상태명 '모집 중' |  |
| 정원이 충족되어 모집 글도 마감됩니다. | `src/app/professor/applications/_components/decision-form.tsx:56` | 정원이 충족되어 모집 공고도 마감됩니다. | '모집 공고'(13회)로 통일·'글'은 모호 |  |
| 주제 관리 | `src/app/professor/topics/page.tsx:131`<br>`src/app/_components/app-shell.tsx:51` | 프로젝트 관리 | 메뉴·제목. 다른 화면은 모두 '프로젝트'(490회) | ○ |
| 대표 지원자 | `src/app/professor/applications/_components/received-application-detail.tsx:94` | 팀장 | 팀 지원서의 대표. 팀 화면은 '팀장' |  |
| 문항 추가 | `src/modules/topic/ui/topic-form.tsx:524` | 질문 추가 | 구글 폼 공식 용어 '질문 추가' | ○ |
| 문항 목록 | `src/modules/topic/ui/topic-form.tsx:608` | 질문 목록 | 구글 폼 공식 용어 '질문 추가' | ○ |
| 응답 조건 | `src/modules/topic/ui/topic-form.tsx:554` | 필수 여부·글자 수 제한 | 무엇의 조건인지 모호. 실제 내용은 필수·글자 수 | ○ |
| 교수 정의 지원서 | `src/modules/topic-application/infrastructure/prisma-topic-application-submission-repository.ts:112`<br>`src/modules/topic-application/infrastructure/prisma-topic-application-submission-repository.ts:113` | 지원서 질문 응답 | 지원서 기본 칸에 채워지는 자리표시 값. 학생·교수 화면에 그대로 노출 | ○ |
| 프로젝트 관리자 본인은 조교로 초대할 수 없습니다. | `src/modules/project-assistant/application/manage-project-assistants.ts:67` | 담당 교수 본인은 조교로 초대할 수 없습니다. | '프로젝트 관리자'는 시스템 '관리자' 역할과 혼동 | ○ |
| 프로젝트 관리자의 조교 초대를 수락하면 담당 프로젝트가 표시됩니다. | `src/app/professor/topics/page.tsx:66` | 담당 교수의 조교 초대를 수락하면 담당 프로젝트가 표시됩니다. | '프로젝트 관리자'는 시스템 '관리자' 역할과 혼동 | ○ |
| 소속 학생, 지도교수, 담당 교수 | `src/app/announcements/_components/announcement-form.tsx:155` | 팀원, 지도교수 | '지도교수'와 '담당 교수'가 한 줄에 함께 나와 다른 사람처럼 읽힘 | ○ |

### 관리자 화면

49행

| 현재 문구 | 위치 | 바꿀 문구 | 이유 | 판단 필요 |
|---|---|---|---|---|
| 결과물 GitHub repository | `src/app/topics/_management/program-form.tsx:167`<br>`src/app/topics/_management/program-management-forms.tsx:168` | 결과물 GitHub 저장소 | 'GitHub 저장소'로 통일 |  |
| 아직 꾸려진 팀이 없습니다 | `src/app/topics/_management/program-report-matrix.tsx:23` | 아직 구성된 팀이 없습니다 | '구성'(55회)로 통일 |  |
| 관리자와 담당 교수·조교만 확인 | `src/app/topics/_management/program-create-definition-builders.tsx:26`<br>`src/app/topics/_management/rubric-manager.tsx:47` | 관리자·지도교수·조교만 확인 | '지도교수'와 '담당 교수'가 한 줄에 함께 나와 다른 사람처럼 읽힘 | ○ |
| 관계자가 등록, 학생이 지원 (졸업과제 등) | `src/app/topics/_management/program-form.tsx:152`<br>`src/app/topics/_management/program-management-forms.tsx:109` | 교수·관리자가 등록, 학생이 지원 (졸업과제 등) | '관계자'는 정의 없는 말 |  |
| 학생이 등록, 관계자가 승인 (해커톤 등) | `src/app/topics/_management/program-form.tsx:153`<br>`src/app/topics/_management/program-management-forms.tsx:110` | 학생이 등록, 교수·관리자가 승인 (해커톤 등) | '관계자'는 정의 없는 말 |  |
| 학생과 교수진에게 공개 중 | `src/app/topics/_management/program-status-form.tsx:57` | 학생·교수에게 공개 중 | '교수진'은 여기만 쓰임 |  |
| 신청서 받기 | `src/app/topics/_management/program-application-panel.tsx:54` | 신청서 접수 | 구글 폼의 '응답 받기'에 해당. '받기'는 학생 화면 '양식 받기'(다운로드)와 같은 말 | ○ |
| 켜기 (학생이 프로그램 화면에서 냄) | `src/app/topics/_management/program-application-panel.tsx:56` | 켜기 (학생이 프로그램 화면에서 제출) | 내다→제출 |  |
| 비우면 끌 때까지 받습니다. | `src/app/topics/_management/program-application-panel.tsx:58` | 비워 두면 접수를 끌 때까지 받습니다. | 무엇을 비우는지(마감)·무엇을 받는지 명시 |  |
| 학생이 한글 파일 한 개를 냅니다. 팀은 생기지 않습니다. | `src/app/topics/_management/program-management-workspace.tsx:433` | 학생이 신청서 파일 1개를 제출합니다. 팀은 구성되지 않습니다. | 내다→제출·'생기다'→'구성' |  |
| 개인 프로젝트 바로 올리기 | `src/app/topics/_management/program-form.tsx:162`<br>`src/app/topics/_management/program-management-forms.tsx:144` | 개인 프로젝트 바로 공개 | 같은 설정을 '바로 올리기'·'바로 공개' 두 이름으로 부름 | ○ |
| 바로 올리기 설정 저장 | `src/app/topics/_management/program-management-forms.tsx:150` | 바로 공개 설정 저장 | 같은 설정을 '바로 올리기'·'바로 공개' 두 이름으로 부름 | ○ |
| 개인 프로젝트 바로 올리기를 켰습니다. | `src/app/topics/_management/program-actions.ts:315` | 개인 프로젝트 바로 공개를 켰습니다. | 같은 설정을 '바로 올리기'·'바로 공개' 두 이름으로 부름 | ○ |
| repository 없이도 올리기 허용 (기본) | `src/app/topics/_management/program-form.tsx:168`<br>`src/app/topics/_management/program-management-forms.tsx:169` | GitHub 저장소 없이 등록 허용 (기본) | repository·올리기 |  |
| GitHub repository 필수 (수업용) | `src/app/topics/_management/program-form.tsx:169`<br>`src/app/topics/_management/program-management-forms.tsx:170` | GitHub 저장소 필수 (수업용) | repository→저장소 |  |
| repository 설정 저장 | `src/app/topics/_management/program-management-forms.tsx:174` | GitHub 저장소 설정 저장 | repository→저장소 |  |
| 예: 창업 트랙, 융합 트랙 | `src/app/topics/_management/program-form.tsx:140` | 예: 창업 분과, 융합 분과 | '분과'(65회)와 '트랙'(4회) 혼용. 같은 뜻 문구가 이미 있음 |  |
| 외부 | `src/app/topics/_management/program-advisor-panel.tsx:272` | 외부 심사위원 | 표 칩. '외부'만으로는 무엇의 외부인지 모름 |  |
| 학교 | `src/app/topics/_management/program-advisor-panel.tsx:272` | 학교 심사위원 | 표 칩. '외부'만으로는 무엇의 외부인지 모름 |  |
| 심사 취합 | `src/app/admin/judging/page.tsx:13`<br>`src/app/admin/judging/[rubricId]/page.tsx:19` | 심사 집계 | '집계'(점수 집계·투표 집계)로 통일 |  |
| 다시 부르면 새 링크가 발급됩니다. | `src/app/topics/_management/program-advisor-panel.tsx:61` | 다시 초대하면 새 링크가 발급됩니다. | '부르다'→'초대' |  |
| 회수한 위원 | `src/app/topics/_management/program-advisor-panel.tsx:60` | 초대 회수한 외부 심사위원 | '위원'만으로는 학교·외부 구분 안 됨 |  |
| 초대 회수 | `src/app/topics/_management/program-advisor-panel.tsx:185` | 초대 취소 | 같은 동작이 팀 '철회'·조교 '취소'·심사위원 '회수' 세 가지. 링크 무효화는 '링크 회수'로 구분 | ○ |
| 교수 권한 회수 | `src/app/admin/audit/page.tsx:23` | 교수 권한 해제 | 관리자·조교 권한은 '해제' |  |
| 프로젝트 팀장 이전 | `src/app/admin/audit/page.tsx:38` | 팀장 변경 | '위임'·'이전'·'인계'·'변경' 4가지 혼용 | ○ |
| 외부 심사위원 팀 할당 | `src/app/admin/audit/page.tsx:73` | 외부 심사위원 팀 배정 | '할당'(14회)·'배정'(15회) 혼용. 사람·팀에는 '배정' | ○ |
| 알림 메일 받는 사람. 비우면 관리자 전체에게 보냅니다. | `src/app/topics/_management/program-management-workspace.tsx:317` | 알림 메일 수신자 · 비워 두면 관리자 전체 | '받는 사람'→'수신자'·짧게 |  |
| 끝난 프로그램은 다시 열 수 없습니다. | `src/app/admin/judging/_actions/rubric-finalize-actions.ts:50` | 종료된 프로그램은 다시 열 수 없습니다. | 상태명 '종료'(66회) |  |
| 운영이 끝난 프로그램입니다. | `src/app/topics/_management/program-management-workspace.tsx:181` | 운영이 종료된 프로그램입니다. | 상태명 '종료'(66회) |  |
| 제출 구분 | `src/app/topics/_management/program-create-definition-builders.tsx:284`<br>`src/app/topics/_management/program-create-definition-builders.tsx:354` | 필수 여부 | 값이 '필수/선택'인데 '구분'은 무엇을 나누는지 모호 |  |
| 밀린 메일 없음 | `src/app/admin/emails/page.tsx:60` | 대기 중인 메일 없음 | '밀린'은 구어·화면 이름은 '대기열' |  |
| 보낼 메일이 밀려 있지 않습니다. | `src/app/admin/emails/page.tsx:56` | 대기 중인 메일이 없습니다. | '밀린'은 구어·화면 이름은 '대기열' |  |
| 로그인 링크 받기 | `src/app/admin/test-accounts/_components/test-account-forms.tsx:43` | 로그인 링크 발급 | '받기'·'발급' 혼용. 관리자가 만드는 동작은 '발급' |  |
| 새 링크 받기 | `src/app/admin/test-accounts/_components/test-account-forms.tsx:43` | 새 링크 발급 | '받기'·'발급' 혼용. 관리자가 만드는 동작은 '발급' |  |
| 배너 지우기 | `src/app/topics/_management/program-banner-form.tsx:61` | 배너 삭제 | '삭제'(70회)로 통일 |  |
| 배너를 지웠습니다. | `src/app/topics/_management/program-banner-actions.ts:28` | 배너를 삭제했습니다. | '삭제'(70회)로 통일 |  |
| 주요 변경 기록 | `src/app/_components/admin-sidebar.tsx:12` | 관리 이력 | 한 화면이 '관리 이력'·'운영 변경 기록'·'주요 변경 기록' 세 이름 |  |
| 운영 변경 기록 | `src/app/admin/audit/page.tsx:99` | 관리 이력 | 한 화면이 '관리 이력'·'운영 변경 기록'·'주요 변경 기록' 세 이름 |  |
| 득표현황 | `src/app/topics/_management/program-management-workspace.tsx:371`<br>`src/modules/project-voting/application/manage-project-voting.ts:150` | 득표 현황 | 띄어쓰기('투표 현황'·'제출 현황'과 같게) |  |
| 관리자만 고칠 수 있습니다. | `src/app/admin/judging/_actions/judging-actions.ts:31` | 관리자만 수정할 수 있습니다. | 고치다→수정 |  |
| 마감 뒤에 고칠 수 있습니다. | `src/app/admin/judging/_actions/judging-actions.ts:52` | 마감 후에 수정할 수 있습니다. | 고치다→수정 |  |
| 마감이 지난 채점표는 고칠 수 없습니다. | `src/app/topics/_management/rubric-actions.ts:50` | 마감이 지난 채점표는 수정할 수 없습니다. | 고치다→수정 |  |
| 심사 멈춤 | `src/app/topics/_management/program-advisor-panel.tsx:169`<br>`src/app/topics/_management/program-advisor-panel.tsx:183` | 심사 일시 중지 | '멈춤'은 구어·되돌릴 수 있는 정지는 '일시 중지' |  |
| 심사를 멈췄습니다. | `src/app/topics/_management/advisor-actions.ts:101` | 심사를 일시 중지했습니다. | '멈춤'은 구어·되돌릴 수 있는 정지는 '일시 중지' |  |
| CSV 내려받기 | `src/app/topics/_management/program-scoreboard-panel.tsx:38` | CSV 다운로드 | '다운로드'·'내려받기'·'받기' 혼용. '업로드'와 짝인 '다운로드'로 | ○ |
| 전체 내려받기 | `src/app/topics/_management/program-management-workspace.tsx:447` | 전체 다운로드 | '다운로드'·'내려받기'·'받기' 혼용. '업로드'와 짝인 '다운로드'로. 같은 뜻 문구 '전체 다운로드'가 이미 있음 | ○ |
| 내부 심사 | `src/app/topics/_management/program-scoreboard-panel.tsx:65`<br>`src/app/topics/_management/program-scoreboard-panel.tsx:260` | 지도교수·관리자 채점 | 집계표 열. '학교 심사위원'도 학내 인원이라 '내부'가 누구인지 모호 | ○ |
| 대표 | `src/app/topics/_management/program-manager-panel.tsx:61` | 대표 담당 관리자 | 담당 관리자 선택의 라디오. '대표'만으로는 무엇의 대표인지 모름 |  |
| 관리자에 의해 계정 사용이 중지되었습니다. 문의가 있으면 운영진에게 연락해 주세요. | `src/modules/identity/infrastructure/prisma-user-administration-repository.ts:107` | 관리자가 계정을 비활성화했습니다. 문의가 있으면 관리자에게 연락해 주세요. | '운영진'(10회)과 '관리자' 혼용·상태명 '비활성화' | ○ |

### 심사위원 화면

11행

| 현재 문구 | 위치 | 바꿀 문구 | 이유 | 판단 필요 |
|---|---|---|---|---|
| 채점 시트 | `src/app/advisor/sheet/[rubricId]/page.tsx:49` | 채점표 | '채점표'(72회)로 통일 |  |
| 내 채점 정리 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:333` | 내 채점 현황 | '정리'는 무엇을 하는지 모호 |  |
| 다 채웠습니다 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:299` | 모든 항목 입력 완료 | 구어 |  |
| {0}칸 비었음 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:296` | 미입력 {0}개 | '칸' |  |
| 비운 칸은 0점 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:296` | 미입력 항목은 0점 | '칸' |  |
| 저장 안 한 칸 {0} | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:252` | 미저장 항목 {0}개 | '칸' |  |
| {0} / {1}칸 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:334` | {0} / {1}개 항목 | '칸' |  |
| 저장되지 않은 칸이 있습니다. 이동할까요? | `src/app/advisor/sheet/[rubricId]/_components/unsaved-guard-link.tsx:32` | 저장하지 않은 항목이 있습니다. 이동할까요? | '칸' |  |
| 모든 칸을 채우고 저장한 뒤 제출할 수 있습니다. | `src/modules/advisor/application/advisor-review.ts:29` | 모든 항목을 입력하고 저장한 뒤 제출할 수 있습니다. | '칸' |  |
| 제출하면 더 고칠 수 없습니다 | `src/app/advisor/sheet/[rubricId]/_components/scoring-sheet-table.tsx:268` | 제출하면 수정할 수 없습니다 | 고치다→수정 |  |
| 파일 받기 | `src/app/advisor/[topicId]/page.tsx:127`<br>`src/shared/ui/artifact-media.tsx:49` | 파일 다운로드 | '다운로드'·'내려받기'·'받기' 혼용. '업로드'와 짝인 '다운로드'로 | ○ |

### 공통 (로그인 첫 화면·피드백 게시판·AI 연결 등)

17행

| 현재 문구 | 위치 | 바꿀 문구 | 이유 | 판단 필요 |
|---|---|---|---|---|
| 공개된 주제에 지원하거나, 이미 꾸린 팀으로 주제를 제안합니다. | `src/app/_components/sign-in-landing.tsx:29` | 공개된 프로젝트에 지원하거나, 구성한 팀으로 프로젝트를 등록합니다. | 주제→프로젝트·꾸린→구성한·'제안'은 실제 기능명 '등록'과 다름 |  |
| 주제를 찾아 지원하고, 팀을 꾸리고, 보고서와 결과물을 제출합니다. | `src/app/_components/sign-in-landing.tsx:66` | 프로젝트에 지원하고, 팀을 구성하고, 보고서와 결과물을 제출합니다. | 주제→프로젝트·꾸리고→구성하고 |  |
| 마음에 드는 작품에 투표하세요 | `src/app/_components/landing-notices.tsx:29` | 마음에 드는 프로젝트에 투표하세요 | '작품'·'출품작'은 여기만 쓰임. 투표 대상은 프로젝트 |  |
| 부산대학교 계정으로 로그인하면 출품작을 둘러보고 투표할 수 있습니다. | `src/app/_components/landing-notices.tsx:30` | 부산대학교 계정으로 로그인하면 프로젝트를 보고 투표할 수 있습니다. | '작품'·'출품작'은 여기만 쓰임. 투표 대상은 프로젝트 |  |
| 팀 워크스페이스 | `src/app/feedback/_lib/feedback-options.ts:25` | 팀 작업 공간 | '워크스페이스'·'작업공간'·'작업 공간' 세 표기 | ○ |
| 팀 작업공간 | `src/app/_components/sign-in-landing.tsx:59` | 팀 작업 공간 | 띄어쓰기 통일 |  |
| 주제와 지원 | `src/app/_components/sign-in-landing.tsx:58` | 프로젝트와 지원 | 로그인 첫 화면 소개. '주제'(13회)는 '프로젝트'의 다른 이름 | ○ |
| 교수가 주제와 정원을 등록하고, 학생 지원을 검토해 팀을 확정합니다. | `src/app/_components/sign-in-landing.tsx:58` | 교수가 프로젝트와 정원을 등록하고, 학생 지원을 검토해 팀을 확정합니다. | 로그인 첫 화면 소개. '주제'(13회)는 '프로젝트'의 다른 이름 | ○ |
| 주제를 등록하고 지원을 검토해 팀을 확정하며, 보고서를 승인합니다. | `src/app/_components/sign-in-landing.tsx:67` | 프로젝트를 등록하고 지원을 검토해 팀을 확정하며, 보고서를 승인합니다. | 로그인 첫 화면 소개. '주제'(13회)는 '프로젝트'의 다른 이름 | ○ |
| 코멘트를 남겼습니다. | `src/app/feedback/_actions/feedback-actions.ts:104` | 피드백을 남겼습니다. | 같은 기능을 '피드백'(45회)으로 부름 |  |
| 사업 둘러보기 | `src/app/programs/page.tsx:75` | 프로그램 둘러보기 | '프로그램'(216회)과 '사업'(13회) 혼용 | ○ |
| 글쓴이 | `src/app/feedback/_components/feedback-composer.tsx:66` | 작성자 | '작성자'(2회)와 혼용 |  |
| 게시글 쓰기 | `src/app/feedback/_components/feedback-composer.tsx:49` | 피드백 작성 | 피드백 게시판의 버튼. 화면은 '피드백'·'새 피드백' |  |
| 내용 (마크다운 지원) | `src/app/feedback/_components/feedback-composer.tsx:103` | 내용 (마크다운 사용 가능) | '지원'은 이 시스템에서 '프로젝트 지원' |  |
| 지원되는 결과물 파일만 등록할 수 있으며 최대 용량은 100MB입니다. | `src/modules/file/ui/upload-file.ts:237` | 허용된 결과물 파일만 등록할 수 있으며 최대 용량은 100MB입니다. | '지원'은 이 시스템에서 '프로젝트 지원' |  |
| 끝난 사업은 결과물로 남습니다 | `src/app/_components/sign-in-landing.tsx:206` | 종료된 프로그램은 결과물로 남습니다 | 로그인 첫 화면. 사업→프로그램·끝난→종료된 | ○ |
| 사업별 결과물 | `src/app/archive/page.tsx:23`<br>`src/app/archive/page.tsx:66` | 프로그램별 결과물 | 공개 아카이브 제목. 나머지 화면은 '프로그램' | ○ |

## 사용자 결정 필요

1. **프로젝트 vs 주제**: 교수 메뉴 '주제 관리'와 첫 화면 소개의 '주제'를 '프로젝트'로 바꿀지. 주소(`/topics`, `/professor/topics`)는 그대로 두고 글자만 바꾸는 안.
2. **지도교수 vs 담당 교수**: 학생 등록형은 '지도교수', 교수 등록형은 '담당 교수'로 나눌지, 하나('지도교수')로 합칠지. 결정 뒤 '프로젝트 관리자'·'프로젝트 담당자'·'담당자 결정 대기'를 함께 바꿈.
3. **프로그램 vs 사업**: 공개 아카이브 '사업별 결과물'과 '사업 둘러보기'까지 '프로그램'으로 바꿀지. 대외 공개 페이지라 '사업'을 의도했다면 공개 페이지만 예외로 둘 수 있음.
4. **지원서 질문 용어**: '문항'·'지원 질문'을 구글 폼 용어 '질문'으로 바꿀지. '응답 조건'은 '필수 여부·글자 수 제한'으로 풀지.
5. **신청서 접수 켜기**: '신청서 받기'를 '신청서 접수'로 할지 구글 폼처럼 '응답 받기'로 할지(구글 폼형 신청서로 바뀌면 '응답 받기'가 맞음).
6. **다운로드 vs 내려받기**: 키 수는 '내려받기'가 많음. '업로드'와 짝인 '다운로드'로 갈지.
7. **바로 공개 설정 이름**: '개인 프로젝트 바로 올리기'를 '바로 공개'로 합칠지.
8. **편집 / 방문자 화면 전환**: '수정 화면 / 공개 화면'으로 바꿀지, '편집 / 미리보기'처럼 다른 짝으로 할지.
9. **'내부 심사' 열 이름**: 집계표의 '내부 심사'를 '지도교수·관리자 채점'으로 할지 다른 이름으로 할지(학교 심사위원과 구분이 목적).
10. **초대 무르기**: 팀 '초대 철회'·조교 '초대 취소'·외부 심사위원 '초대 회수'를 '초대 취소' 하나로 할지. 외부 심사위원은 회수 뒤 '다시 초대'가 있어 '회수'를 남길 수도 있음.
11. **팀장 넘기기**: '팀장 위임'·'팀장 이전'·'인계'를 '팀장 변경'으로 할지 '팀장 위임'으로 할지.
12. **배정 vs 할당**: 채점표·팀 맡기기를 '배정'으로 통일할지.
13. **팀장 vs 프로젝트 대표**: 학생 프로젝트 등록 양식의 '프로젝트 대표'가 팀장과 같은 사람인지(다를 수 있으면 용어 유지).
14. **보고서 참여자**: 피드백 공개 대상이 정확히 누구인지(팀원·지도교수·조교·관리자) 확인 뒤 문구 확정.
15. **GitHub 저장소 표기**: '저장소'(한글)로 갈지 GitHub 한국어 화면 표기 '리포지토리'로 갈지. 'repository' 영문은 버림.
16. **팀 작업 공간 표기**: '팀 작업 공간'으로 할지 '팀 워크스페이스'로 할지.
17. **관리자 vs 운영진**: 사용자 대상 안내의 '운영진'을 '관리자'로 바꿀지(외부 심사위원 동의서의 '운영진'은 행사 운영 인력이라 유지 가능).
18. **교수 정의 지원서**: 지원서 기본 칸에 채워 넣는 자리표시 값이 학생·교수 화면에 그대로 보이는지 확인하고, 보이면 값 대신 빈칸 처리로 바꿀지.
