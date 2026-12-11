// GitHub README 에서 카드에 쓸 값을 뽑는 순수 함수.
// 앱(프로젝트 카드 채우기)과 아카이브 이관 스크립트가 함께 쓴다. 스크립트는 운영 시드 이미지에서
// 돌고 그 이미지에는 `@/` 경로 해석이 없다. 그래서 이 파일은 `@/` 를 가져오지 않는다.

const GOAL_HEADING = /^#{1,6}\s.*목표/;
const ANY_HEADING = /^#{1,6}\s/;
// 팀원 명단이 들어 있는 소제목. 제목으로도 요약으로도 쓰지 않는다.
const TEAM_HEADING = /팀\s*(?:소개|원|구성)|구성원|멤버|contributors?|members?|\bteam\b/i;
// 제목으로 쓰지 않는 섹션 이름. 낱말 전체가 같을 때만 건너뛴다("README Generator" 같은 진짜 이름은 살린다).
const SECTION_TITLE = /^(?:프로젝트\s*(?:소개|개요)|소개|목차|개요|readme(?:\.md)?|introduction|intro|table of contents|toc|about|overview|features?|getting started|installation|install|usage|설치(?:\s*방법)?|사용\s*방법|실행\s*방법|기술\s*스택|tech\s*stack|주요\s*기능|기능)$/i;
const TITLE_LENGTH = 100;
const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: "\"", "#39": "'" };
// 앞뒤를 꾸미는 그림 문자(🚀 이름 ✨). 가운데 그림 문자는 이름의 일부일 수 있어 둔다.
const EDGE_EMOJI = /^[\p{Extended_Pictographic}\uFE0F\u200D\s]+|[\p{Extended_Pictographic}\uFE0F\u200D\s]+$/gu;
// "개발목표", "1 ) 개발 목표", "개발 배경 및 필요성", "주요 내용" 처럼 소제목 노릇만 하는 줄. 요약에 넣지 않는다.
const LABEL_LINE = /^(?:\d+\s*[.)]\s*)?(?:개발\s*(?:목표|배경)(?:\s*및\s*(?:주요\s*내용|필요성))?|주요\s*내용)$/;
const CLASSROOM_DESCRIPTION = /created by GitHub Classroom/i;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const STUDENT_ID = /\b20\d{7}\b/g;
const PHONE = /01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/g;
const SUMMARY_LENGTH = 200;

/**
 * 마크다운 한 줄에서 서식을 걷어내고 글자만 남긴다. 배지는 이미지가 먼저 지워져 빈 링크가 된다.
 * 번호 목록("1. ")은 지우지 않는다. 지우면 "# 2. 팀 소개" 가 범용 제목 검사를 빠져나가
 * 팀원 명단이 요약으로 나간다.
 */
function plainText(line: string): string {
  return line
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*[-*+]\s+/, "")
    .replace(/[*_`~>#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 요약에 이메일, 학번, 전화번호가 섞여 나가지 않게 지운다. 실제 졸업과제 README 에 이메일과 학번이 있었다. */
export function scrubPersonalInfo(text: string): string {
  return text.replace(EMAIL, " ").replace(STUDENT_ID, " ").replace(PHONE, " ").replace(/\s+/g, " ").trim();
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * start 줄부터 처음으로 글자가 남는 문단 하나를 모은다. 소제목과 "개발목표" 같은 낱말 줄은 소제목처럼 취급한다.
 * 팀 소개 소제목 아래는 start 앞에서 이어졌더라도 통째로 건너뛴다.
 */
function firstParagraph(lines: readonly string[], start: number): string {
  const collected: string[] = [];
  let inTeamSection = false;
  for (const [index, line] of lines.entries()) {
    if (ANY_HEADING.test(line)) {
      if (index >= start && collected.length) break;
      inTeamSection = TEAM_HEADING.test(plainText(line));
      continue;
    }
    if (index < start || inTeamSection) continue;
    const text = plainText(line);
    if (!text) {
      if (collected.length) break;
      continue;
    }
    if (LABEL_LINE.test(text)) {
      if (collected.length) break;
      continue;
    }
    collected.push(text);
  }
  return collected.join(" ");
}

/**
 * README 에서 카드에 쓸 제목과 요약을 뽑는다.
 *
 * 제목은 첫 `#`/`##` 제목이다. "1. 프로젝트 소개" 처럼 어느 repository에나 있는 제목은 건너뛴다.
 * 요약은 제목이 있으면 그 바로 아래 문단, 없으면 "목표" 가 든 소제목 아래 문단, 그것도 없으면
 * 첫 소제목 아래 문단이다. 대회 템플릿이 "개발 목표 및 주요 내용" 에 소개를 적게 되어 있다.
 */
export function readmeTitleAndSummary(markdown: string): { title: string | null; summary: string } {
  const lines = markdown.split(/\r?\n/);
  const candidates = titleHeadings(lines).filter(({ text }) => isTitleLike(text));
  // `#` 하나짜리가 있으면 그것이 이름이다. 없을 때만 첫 `##` 을 쓴다.
  const picked = candidates.find(({ level }) => level === 1) ?? candidates[0];
  const title = picked ? truncate(picked.text, TITLE_LENGTH) : null;
  const titleIndex = picked?.index ?? -1;
  const goalIndex = lines.findIndex((line) => GOAL_HEADING.test(line));
  const firstHeadingIndex = lines.findIndex((line) => ANY_HEADING.test(line));
  const start = titleIndex >= 0 ? titleIndex + 1 : goalIndex >= 0 ? goalIndex + 1 : firstHeadingIndex + 1;
  // 한 줄짜리 거대한 문단이 이메일 정규식을 느리게 만들지 못하게 지우기 전에 먼저 자른다.
  const paragraph = firstParagraph(lines, start).slice(0, 1000);
  return { title, summary: truncate(scrubPersonalInfo(paragraph), SUMMARY_LENGTH) };
}

function decodeEntities(text: string): string {
  return text.replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name] ?? " ");
}

function titleText(raw: string): string {
  return decodeEntities(plainText(raw)).replace(EDGE_EMOJI, "").replace(/\s+/g, " ").trim();
}

function isTitleLike(text: string): boolean {
  return Boolean(text) && !/^\d+\s*[.)]/.test(text) && !SECTION_TITLE.test(text) && !TEAM_HEADING.test(text) && /[\p{L}\p{N}]/u.test(text);
}

/**
 * 제목 후보(1, 2단계). `# 이름`, 가운데 정렬용 `<h1 align="center">이름</h1>`(여러 줄도),
 * 이름 아래 `===` 밑줄을 찾는다. 코드 블록 안의 `#` 줄(셸 주석)은 제목이 아니다.
 * 밑줄 `---` 은 가로줄과 헷갈려 제목으로 보지 않는다.
 */
function titleHeadings(lines: readonly string[]): Array<{ index: number; level: number; text: string }> {
  const found: Array<{ index: number; level: number; text: string }> = [];
  let inCode = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const atx = line.match(/^(#{1,2})\s+(.+?)\s*#*\s*$/);
    if (atx) {
      found.push({ index, level: atx[1]!.length, text: titleText(atx[2]!) });
      continue;
    }
    const html = line.match(/^\s*<h([12])\b[^>]*>(.*)$/i);
    if (html) {
      const level = Number(html[1]);
      const close = new RegExp(`</h${level}>`, "i");
      let body = html[2]!;
      let end = index;
      while (!close.test(body) && end < Math.min(lines.length - 1, index + 8)) {
        end += 1;
        body += ` ${lines[end]}`;
      }
      found.push({ index: end, level, text: titleText(body.split(close)[0]!) });
      index = end;
      continue;
    }
    if (/^=+\s*$/.test(lines[index + 1] ?? "") && line.trim() && !/^\s*[-*+>|]/.test(line)) {
      found.push({ index: index + 1, level: 1, text: titleText(line) });
      index += 1;
    }
  }
  return found;
}

function sameAsRepoName(title: string, repoName: string): boolean {
  const key = (value: string) => value.toLowerCase().replace(/[\s_.-]+/g, "");
  return key(title) === key(repoName);
}

/** README 제목, repository 설명, repository 이름 순. Classroom 이 넣은 기본 설명은 의미가 없어 건너뛴다. */
export function pickTitle(input: { readmeTitle: string | null; description: string | null; repoName: string }): string {
  const description = input.description?.trim();
  const usableDescription = description && !CLASSROOM_DESCRIPTION.test(description) ? description : null;
  // README 제목이 "2024-capstone-team3" 처럼 저장소 이름을 그대로 옮긴 것이면 설명이 더 낫다.
  if (input.readmeTitle && !(usableDescription && sameAsRepoName(input.readmeTitle, input.repoName))) return input.readmeTitle;
  return usableDescription ?? input.repoName;
}

/** 같은 저장소를 같은 문자열로 맞춘다. 중복 판단에 쓴다. */
export function normalizeRepoUrl(url: string): string {
  const cleaned = url
    .trim()
    .toLowerCase()
    .replace(/^http:\/\//, "https://")
    .replace(/^https:\/\/www\./, "https://")
    .replace(/[?#].*$/, "");
  const repo = cleaned.match(/^https:\/\/github\.com\/[^/]+\/[^/]+/)?.[0] ?? cleaned.replace(/\/+$/, "");
  return repo.replace(/\.git$/, "");
}

export type GithubRepo = { owner: string; repo: string };

/** repository 주소에서 owner 와 repo 를 뽑는다. 하위 경로와 .git 은 normalizeRepoUrl 이 걷어 낸다. */
export function parseGithubRepo(url: string): GithubRepo | null {
  const match = normalizeRepoUrl(url).match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)$/);
  if (!match) return null;
  // "." 와 ".." 는 문자 규칙을 통과하지만 경로 이동이라 이름이 될 수 없다.
  if ([match[1], match[2]].some((part) => part === "." || part === "..")) return null;
  return { owner: match[1]!, repo: match[2]! };
}

const ASSET_HOSTS = new Set([
  "raw.githubusercontent.com",
  "user-images.githubusercontent.com",
  "private-user-images.githubusercontent.com",
  "objects.githubusercontent.com",
  // github.com/user-attachments/ 그림이 리다이렉트되는 GitHub 의 S3 저장소
  "github-production-user-asset-6210df.s3.amazonaws.com",
]);

/**
 * 서버가 대신 받아도 되는 그림 주소인지 본다. 서버가 남의 주소를 받는 기능이라
 * 학생이 README 에 내부망 주소를 적어 서버를 찌르지 못하게 GitHub 그림 호스트로 묶는다.
 */
export function isAllowedGithubAssetUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  if (ASSET_HOSTS.has(url.hostname)) return true;
  return url.hostname === "github.com" && url.pathname.startsWith("/user-attachments/");
}

const MARKDOWN_IMAGE = /!\[[^\]]*\]\(\s*<?([^)\s>]+)/g;
const HTML_IMAGE = /<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi;
// 배지와 "웹으로 보기" 같은 버튼 그림. 사진이 아니라 꾸밈이다.
const BADGE_IMAGE = /shields\.io|badgen\.net|badge|codecov\.io|travis-ci|\/actions\/workflows\/|(?:^|[/_-])(?:btn|button|icon)[-_.]/i;

function resolveReadmeImage(src: string, source: GithubRepo & { branch: string }): string | null {
  const blob = src.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/([^?#]+)/);
  if (blob) return `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}/${blob[3]}`;
  if (/^[a-z][a-z\d+.-]*:/i.test(src) || src.startsWith("//")) return src;
  const path = src.replace(/[?#].*$/, "").replace(/^\.?\//, "");
  if (!path || path.split("/").includes("..")) return null;
  return `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${source.branch}/${path}`;
}

const NON_RASTER_IMAGE = /\.gif$/i;

/**
 * README 그림 가운데 대표 이미지 후보를 앞에서부터 고른다. 배지, 허용 목록 밖 주소, 움직이는 GIF 는
 * 건너뛴다. SVG 는 받을 때 PNG 로 바꾼다. 확장자 없는 주소는 받아 봐야 알 수 있어 여러 개를 돌려준다.
 */
export function readmeImageCandidates(markdown: string, source: GithubRepo & { branch: string }, limit = 3): string[] {
  const candidates = [...markdown.matchAll(MARKDOWN_IMAGE), ...markdown.matchAll(HTML_IMAGE)]
    .sort((left, right) => left.index - right.index)
    .map((match) => match[1]!);
  const result: string[] = [];
  for (const candidate of candidates) {
    if (BADGE_IMAGE.test(candidate)) continue;
    const resolved = resolveReadmeImage(candidate, source);
    if (!resolved || !isAllowedGithubAssetUrl(resolved)) continue;
    if (NON_RASTER_IMAGE.test(new URL(resolved).pathname) || result.includes(resolved)) continue;
    result.push(resolved);
    if (result.length === limit) break;
  }
  return result;
}

// 방문자에게 보일 소개가 끝나는 제목. 이 아래는 개발자용 안내라 가져오지 않는다.
const DEV_SECTION = /실행\s*방법|실행하기|돌려\s*보기|설치|시작하기|빌드|배포\s*방법|폴더\s*구조|디렉터리\s*구조|프로젝트\s*구조|라이선스|getting\s*started|installation|\binstall\b|\bsetup\b|\busage\b|how\s*to\s*run|\bbuild\b|project\s*structure|folder\s*structure|directory|contribut|license/i;
// report 의 SHOWCASE_INTRO_MAX_LENGTH 와 같다. 이 파일은 운영 시드 이미지에서도 돌아 `@/` 를 가져오지 않는다.
const INTRO_MAX_CHARS = 50_000;

/** 한 줄 안에서만 개인정보를 지운다. 줄바꿈은 마크다운 구조라 그대로 둔다. */
function scrubLine(line: string): string {
  return line.replace(EMAIL, " ").replace(STUDENT_ID, " ").replace(PHONE, " ").replace(/[ \t]{2,}/g, " ").trimEnd();
}


/**
 * 소개 글에서 뺄 줄인지. 제목 바로 아래 배지만 있는 줄, GitHub 첨부 영상 주소 한 줄이다. HTML 주석은 그릴 때 sanitize 가 지운다.
 * 그림은 README 자리 그대로 둔다. 소개 글이 안전한 HTML 과 그림을 그린다.
 * 본문 제목(##) 아래 배지는 기술 스택처럼 내용이라 남긴다(dropBadges false).
 */
function isDecorationLine(line: string, dropBadges: boolean): boolean {
  if (!line.trim()) return false;
  // GitHub 에 올린 영상과 그림은 주소만 한 줄로 적어도 GitHub 에서는 재생된다. PMS 에서는 글자로만 보인다.
  if (/^\s*<?https:\/\/(?:github\.com\/user-attachments\/|(?:private-)?user-images\.githubusercontent\.com\/)\S*>?\s*$/.test(line)) return true;
  if (!dropBadges) return false;
  const badges = [...line.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)[^)]*\)/g), ...line.matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)];
  if (!badges.length || !badges.every((match) => BADGE_IMAGE.test(match[1]!))) return false;
  const rest = line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/\[\s*\]\([^)]*\)/g, "")
    .replace(/<\/?(?:p|div|a)\b[^>]*>/gi, "")
    .trim();
  return rest === "";
}

// README 안 링크 모음. PMS 에서는 눌러도 갈 곳이 없어 통째로 뺀다.
const TOC_HEADING = /목차|table\s+of\s+contents|^#{1,6}\s*contents\s*$/i;

/** README 안 상대 경로를 GitHub 주소로 바꾼다. 그림은 원본 파일, 문서 링크는 repository 화면으로 간다. */
function absolutizeLine(line: string, source: GithubRepo & { branch: string }): string {
  const isRelative = (path: string) => !/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\/)/i.test(path);
  const clean = (path: string) => path.replace(/^\.\//, "");
  return line
    .replace(/(<img\b[^>]*?\ssrc\s*=\s*["'])([^"']+)(["'])/gi, (match, head: string, path: string, tail: string) => {
      const resolved = isRelative(path) ? resolveReadmeImage(path, source) : null;
      return resolved ? `${head}${resolved}${tail}` : match;
    })
    .replace(/(!\[[^\]]*\]\(\s*<?)([^)\s>]+)/g, (match, head: string, path: string) => {
      const resolved = isRelative(path) ? resolveReadmeImage(path, source) : null;
      return resolved ? `${head}${resolved}` : match;
    })
    .replace(/((?<!!)\[[^\]]*\]\(\s*<?)([^)\s>]+)/g, (match, head: string, path: string) => (
      isRelative(path) && !path.split("/").includes("..")
        ? `${head}https://github.com/${source.owner}/${source.repo}/blob/${source.branch}/${clean(path)}`
        : match
    ));
}

/**
 * 상세 화면에 실을 README 소개. 첫 `#` 제목 아래부터 끝까지이고, 실행 방법, 설치 같은 개발자용 칸과
 * 목차는 그 칸만 건너뛴다.
 * 그림과 HTML 은 그대로 두고 상대 경로만 GitHub 주소로 바꾼다. 배지, 목차는 빼고 이메일, 학번,
 * 전화번호는 지운다.
 */
export function readmeIntro(markdown: string, source?: GithubRepo & { branch: string }): string {
  const lines = markdown.split(/\r?\n/);
  // 제목은 `# 이름` 또는 가운데 정렬하려고 쓰는 `<h1>이름</h1>` 이다.
  const titleIndex = lines.findIndex((line) => /^#\s+\S/.test(line) || /^\s*<h1\b[^>]*>.*<\/h1>\s*$/i.test(line));
  const kept: string[] = [];
  // 건너뛰는 칸(개발자용 안내, 목차)의 제목 단계. 같거나 더 높은 제목이 나오면 다시 가져온다.
  let skipLevel: number | null = null;
  let inCode = false;
  let inBody = false;
  for (const line of lines.slice(titleIndex + 1)) {
    if (/^\s*(```|~~~)/.test(line)) inCode = !inCode;
    const heading = inCode ? null : line.match(/^(#{1,6})\s/);
    if (heading) {
      inBody = true;
      const level = heading[1]!.length;
      if (skipLevel !== null && level <= skipLevel) skipLevel = null;
      if (skipLevel === null && (DEV_SECTION.test(line) || TOC_HEADING.test(line))) skipLevel = level;
    }
    if (skipLevel !== null || isDecorationLine(line, !inBody)) continue;
    const scrubbed = scrubLine(line);
    kept.push(source ? absolutizeLine(scrubbed, source) : scrubbed);
  }
  const intro = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (intro.length <= INTRO_MAX_CHARS) return intro;
  // 표나 HTML 한가운데서 끊기면 모양이 망가진다. 한도 안의 마지막 문단 경계에서 자른다.
  const cut = intro.lastIndexOf("\n\n", INTRO_MAX_CHARS);
  return intro.slice(0, cut > 0 ? cut : INTRO_MAX_CHARS).trim();
}

const YOUTUBE_LINK = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}[^\s)"'<>\]]*/i;

/** README 에 적힌 첫 유튜브 영상 주소. 썸네일 그림 주소(img.youtube.com)는 고르지 않는다. */
export function readmeYoutubeUrl(markdown: string): string | null {
  return markdown.match(YOUTUBE_LINK)?.[0] ?? null;
}
