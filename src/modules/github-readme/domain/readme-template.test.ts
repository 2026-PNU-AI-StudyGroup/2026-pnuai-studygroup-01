import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { readmeImageCandidates, readmeIntro, readmeTitleAndSummary } from "@/modules/github-readme/domain/readme";

// 결과물 화면에서 나눠 주는 양식. 양식이나 README 읽기 규칙을 바꾸면 이 시험이 둘이 어긋나지 않았는지 본다.
const template = readFileSync(join(process.cwd(), "public/templates/README.md"), "utf8");
const source = { owner: "alice", repo: "agent", branch: "main" };

describe("학생 README 양식", () => {
  it("제목, 소개, 대표 그림을 채우고 실행 방법은 소개 글에서 뺀다", () => {
    expect(readmeTitleAndSummary(template).title).toBe("프로젝트 이름");
    expect(readmeImageCandidates(template, source)).toEqual(["https://raw.githubusercontent.com/alice/agent/main/images/screenshot.png"]);

    const intro = readmeIntro(template, source);
    expect(intro).toContain("## 주요 기능");
    expect(intro).toContain("## 에이전트 구성");
    expect(intro).not.toContain("git clone");
  });
});
