import { describe, expect, it } from "vitest";

import { isAllowedGithubAssetUrl, parseGithubRepo, readmeImageCandidates, readmeIntro, readmeYoutubeUrl } from "@/modules/github-readme/domain/readme";

const source = { owner: "alice", repo: "agent", branch: "main" };

describe("parseGithubRepo", () => {
  it("repository 주소에서 owner 와 repo 를 뽑는다", () => {
    expect(parseGithubRepo("https://github.com/Alice/Agent")).toEqual({ owner: "alice", repo: "agent" });
    expect(parseGithubRepo("https://github.com/alice/agent.git")).toEqual({ owner: "alice", repo: "agent" });
    expect(parseGithubRepo("https://github.com/alice/agent/tree/main/src")).toEqual({ owner: "alice", repo: "agent" });
  });

  it("GitHub repository가 아니면 null", () => {
    expect(parseGithubRepo("https://gitlab.com/alice/agent")).toBeNull();
    expect(parseGithubRepo("https://github.com/alice")).toBeNull();
    expect(parseGithubRepo("not a url")).toBeNull();
    expect(parseGithubRepo("https://github.com/../agent")).toBeNull();
    expect(parseGithubRepo("https://github.com/alice/..")).toBeNull();
    expect(parseGithubRepo("https://github.com/./agent")).toBeNull();
  });
});

describe("isAllowedGithubAssetUrl", () => {
  it("GitHub 그림 주소만 받는다", () => {
    expect(isAllowedGithubAssetUrl("https://raw.githubusercontent.com/alice/agent/main/a.png")).toBe(true);
    expect(isAllowedGithubAssetUrl("https://github.com/user-attachments/assets/1234")).toBe(true);
    expect(isAllowedGithubAssetUrl("https://private-user-images.githubusercontent.com/1/a.png?jwt=x")).toBe(true);
    expect(isAllowedGithubAssetUrl("https://github-production-user-asset-6210df.s3.amazonaws.com/1/a.png?X-Amz-Signature=x")).toBe(true);
    expect(isAllowedGithubAssetUrl("https://other-bucket.s3.amazonaws.com/a.png")).toBe(false);
    expect(isAllowedGithubAssetUrl("https://github.com/alice/agent")).toBe(false);
    expect(isAllowedGithubAssetUrl("https://i.imgur.com/a.png")).toBe(false);
    expect(isAllowedGithubAssetUrl("http://raw.githubusercontent.com/a.png")).toBe(false);
    expect(isAllowedGithubAssetUrl("https://raw.githubusercontent.com:8443/a.png")).toBe(false);
    expect(isAllowedGithubAssetUrl("https://user@raw.githubusercontent.com/a.png")).toBe(false);
  });
});

describe("readmeImageCandidates", () => {
  it("상대 경로를 기본 브랜치 원본 주소로 바꾼다", () => {
    expect(readmeImageCandidates("# 제목\n\n![화면](./docs/screen.png)", source))
      .toEqual(["https://raw.githubusercontent.com/alice/agent/main/docs/screen.png"]);
  });

  it("배지는 건너뛰고 문서 순서대로 고른다", () => {
    const markdown = [
      "![build](https://img.shields.io/badge/build-passing-green)",
      "<img src=\"images/main.webp\" width=\"600\">",
      "![두번째](second.png)",
    ].join("\n");
    expect(readmeImageCandidates(markdown, source)).toEqual([
      "https://raw.githubusercontent.com/alice/agent/main/images/main.webp",
      "https://raw.githubusercontent.com/alice/agent/main/second.png",
    ]);
  });

  it("blob 주소는 raw 주소로 바꾼다", () => {
    expect(readmeImageCandidates("![a](https://github.com/alice/agent/blob/main/a.png?raw=true)", source))
      .toEqual(["https://raw.githubusercontent.com/alice/agent/main/a.png"]);
  });

  it("허용 목록 밖 그림과 상위 경로는 버린다", () => {
    expect(readmeImageCandidates("![a](https://i.imgur.com/a.png)\n![b](../b.png)", source)).toEqual([]);
  });

  it("GIF 는 건너뛰고 SVG 와 확장자 없는 첨부 그림은 남긴다", () => {
    const markdown = [
      "<img src=\"./frontend/src/assets/thumbnail.svg\" width=\"830\"/>",
      "![demo](demo.gif)",
      "<img alt=\"arch\" src=\"https://github.com/user-attachments/assets/1752d050\" />",
    ].join("\n");
    expect(readmeImageCandidates(markdown, source)).toEqual([
      "https://raw.githubusercontent.com/alice/agent/main/frontend/src/assets/thumbnail.svg",
      "https://github.com/user-attachments/assets/1752d050",
    ]);
  });

  it("그림이 없으면 빈 목록", () => {
    expect(readmeImageCandidates("# 제목\n\n설명만 있다.", source)).toEqual([]);
  });
});

describe("readmeIntro", () => {
  it("본문 제목 아래 기술 스택 배지는 남긴다", () => {
    const markdown = [
      "# 코드플레이스",
      "[![build](https://img.shields.io/badge/build-passing-green)](https://github.com)",
      "",
      "## 개발 스택",
      "",
      "**Backend** &nbsp;",
      "<img src=\"https://img.shields.io/badge/Python_3.11-3776AB?style=flat-square\"/>",
    ].join("\n");
    expect(readmeIntro(markdown)).toBe([
      "## 개발 스택",
      "",
      "**Backend** &nbsp;",
      "<img src=\"https://img.shields.io/badge/Python_3.11-3776AB?style=flat-square\"/>",
    ].join("\n"));
  });

  it("제목 아래부터 개발자용 제목 전까지 가져오고 그림은 두고 배지 줄만 뺀다", () => {
    const markdown = [
      "# 일정 비서",
      "",
      "메일을 읽고 일정을 잡는 에이전트입니다.",
      "",
      "![대표 화면](images/main.png)",
      "<img src=\"images/sub.png\" width=\"300\">",
      "[![build](https://img.shields.io/badge/build-passing-green)](https://github.com)",
      "",
      "## 주요 기능",
      "",
      "- 메일 분류",
      "",
      "## 실행 방법",
      "",
      "npm install",
    ].join("\n");
    expect(readmeIntro(markdown, { owner: "o", repo: "r", branch: "main" })).toBe([
      "메일을 읽고 일정을 잡는 에이전트입니다.",
      "",
      "![대표 화면](https://raw.githubusercontent.com/o/r/main/images/main.png)",
      "<img src=\"https://raw.githubusercontent.com/o/r/main/images/sub.png\" width=\"300\">",
      "",
      "## 주요 기능",
      "",
      "- 메일 분류",
    ].join("\n"));
  });

  it("영어 제목의 설치 안내도 끊고 이메일은 지운다", () => {
    const markdown = "# Agent\n\nContact me@example.com for help.\n\n## Getting Started\n\nrun it";
    expect(readmeIntro(markdown)).toBe("Contact for help.");
  });

  it("HTML 제목을 알아보고 GitHub 첨부 영상 주소 줄은 뺀다", () => {
    const markdown = [
      "https://github.com/user-attachments/assets/60247514-87d4-4a31-b63a-013ab363e54a",
      "",
      "<h1>아이캐치</h1>",
      "",
      "**한 줄만 남기면 되는 육아 비서**",
    ].join("\n");
    expect(readmeIntro(markdown)).toBe("**한 줄만 남기면 되는 육아 비서**");
  });

  it("HTML 은 그대로 둔다. 소개 글이 안전한 HTML 만 골라 그린다", () => {
    expect(readmeIntro("# 앱\n\n<sub>카카오테크 캠퍼스 4기</sub> <b>부산대</b><br>3팀")).toBe("<sub>카카오테크 캠퍼스 4기</sub> <b>부산대</b><br>3팀");
  });

  it("목차는 빼고, 상대 경로 그림과 문서 링크는 GitHub 주소로 바꾼다", () => {
    const markdown = [
      "# 앱",
      "",
      "소개입니다. [설계](docs/design.md)",
      "",
      "## 목차",
      "- [소개](#소개)",
      "",
      "## 화면",
      "",
      "<table><tr><td><img src=\"docs/a.png\" width=\"180\"></td><td>설명</td></tr></table>",
      "",
      "## 직접 돌려 보기",
      "npm start",
    ].join("\n");
    expect(readmeIntro(markdown, { owner: "o", repo: "r", branch: "main" })).toBe([
      "소개입니다. [설계](https://github.com/o/r/blob/main/docs/design.md)",
      "",
      "## 화면",
      "",
      "<table><tr><td><img src=\"https://raw.githubusercontent.com/o/r/main/docs/a.png\" width=\"180\"></td><td>설명</td></tr></table>",
    ].join("\n"));
  });

  it("개발자용 칸은 그 칸만 건너뛰고 다음 칸부터 다시 가져온다", () => {
    const markdown = ["# 앱", "", "소개", "", "## 실행 방법", "", "```bash", "# 주석", "npm start", "```", "", "### 환경 변수", "x", "", "## 만든 사람들", "", "김부산"].join("\n");
    expect(readmeIntro(markdown)).toBe("소개\n\n## 만든 사람들\n\n김부산");
  });

  it("한도를 넘으면 문단 경계에서 자른다", () => {
    const block = "가".repeat(30_000);
    const intro = readmeIntro(`# 앱\n\n${block}\n\n<table><tr><td>${"나".repeat(30_000)}</td></tr></table>`);
    expect(intro).toBe(block);
  });

  it("제목이 없으면 처음부터 가져온다", () => {
    expect(readmeIntro("소개 글입니다.\n\n## Installation\n\nx")).toBe("소개 글입니다.");
  });
});

describe("readmeImageCandidates 버튼 그림", () => {
  it("btn, button, icon 이름의 그림은 사진 후보에서 뺀다", () => {
    const markdown = "![웹](docs/btn-web.png) ![아이콘](icon_app.png) ![화면](docs/01-write.png)";
    expect(readmeImageCandidates(markdown, { owner: "a", repo: "b", branch: "main" }, 10))
      .toEqual(["https://raw.githubusercontent.com/a/b/main/docs/01-write.png"]);
  });
});

describe("readmeYoutubeUrl", () => {
  it("본문의 첫 유튜브 링크를 찾는다", () => {
    expect(readmeYoutubeUrl("시연: [영상](https://youtu.be/Uou5iwWqTDA) 그리고 https://www.youtube.com/watch?v=abcdefghijk"))
      .toBe("https://youtu.be/Uou5iwWqTDA");
    expect(readmeYoutubeUrl("[![video](https://img.youtube.com/vi/x/0.jpg)](https://www.youtube.com/watch?v=abcdefghijk)"))
      .toBe("https://www.youtube.com/watch?v=abcdefghijk");
  });

  it("없으면 null", () => {
    expect(readmeYoutubeUrl("영상 없음")).toBeNull();
  });
});
