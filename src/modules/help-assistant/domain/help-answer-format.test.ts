import { describe, expect, it } from "vitest";

import { helpAnswerMarkdown } from "@/modules/help-assistant/domain/help-answer-format";

describe("helpAnswerMarkdown", () => {
  it("버튼 순서는 번호 목록, 주의는 주의 상자로 바꾼다", () => {
    expect(helpAnswerMarkdown("내 프로젝트 > (프로젝트) > 보고서\n주의: 기한 안에만")).toBe("1. 내 프로젝트\n2. (프로젝트)\n3. 보고서\n\n> **주의** 기한 안에만");
  });

  it("앞에 붙은 역할 이름표는 굵게 둔다", () => {
    expect(helpAnswerMarkdown("교수: 프로젝트 관리 > 지원 검토")).toBe("**교수**\n1. 프로젝트 관리\n2. 지원 검토");
  });

  it("버튼 순서가 아닌 줄은 그대로 둔다", () => {
    expect(helpAnswerMarkdown("불가.\n\n임시 계정끼리는 가능")).toBe("불가.\n\n임시 계정끼리는 가능");
  });
});
