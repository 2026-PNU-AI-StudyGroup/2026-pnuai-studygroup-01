import { describe, expect, it } from "vitest";
import { pickTitle, readmeTitleAndSummary } from "./readme";

const title = (markdown: string) => readmeTitleAndSummary(markdown).title;

describe("README 제목 고르기", () => {
  it("가운데 정렬용 h1 을 한 줄이든 여러 줄이든 읽는다", () => {
    expect(title('<h1 align="center">캠퍼스 길찾기</h1>\n\n소개')).toBe("캠퍼스 길찾기");
    expect(title('<h1 align="center">\n  <img src="logo.png" />\n  <br/>모두의 길\n</h1>')).toBe("모두의 길");
  });

  it("밑줄(===) 제목을 읽고, 코드 블록 안 # 줄은 건너뛴다", () => {
    expect(title("스마트 출결\n=====\n\n설명")).toBe("스마트 출결");
    expect(title("```bash\n# install deps\nnpm i\n```\n\n# 실제 이름")).toBe("실제 이름");
  });

  it("# 이 있으면 앞의 ## 섹션보다 # 을 고른다", () => {
    expect(title("## Getting Started\n\n# 혼잡도 예측")).toBe("혼잡도 예측");
  });

  it("섹션 이름은 건너뛰고 진짜 이름은 살린다", () => {
    expect(title("## Features\n## 기술 스택\n## 주요 기능\n## 날씨 알림 봇")).toBe("날씨 알림 봇");
    expect(title("# README Generator")).toBe("README Generator");
  });

  it("앞뒤 그림 문자와 HTML 엔티티를 지우고 길면 자른다", () => {
    expect(title("# 🚀 PNU&nbsp;Market ✨")).toBe("PNU Market");
    expect(title(`# ${"가".repeat(150)}`)).toHaveLength(100);
  });

  it("README 제목이 저장소 이름 그대로면 설명을 쓴다", () => {
    expect(pickTitle({ readmeTitle: "2024-capstone-team3", description: "졸업 전시 안내 앱", repoName: "2024-capstone-team3" })).toBe("졸업 전시 안내 앱");
    expect(pickTitle({ readmeTitle: "2024-capstone-team3", description: null, repoName: "2024-capstone-team3" })).toBe("2024-capstone-team3");
    expect(pickTitle({ readmeTitle: "졸업 전시 안내", description: "설명", repoName: "repo" })).toBe("졸업 전시 안내");
  });
});
