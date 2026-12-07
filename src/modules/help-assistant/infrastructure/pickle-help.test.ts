import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { referenceForRole } from "@/modules/help-assistant/infrastructure/pickle-help";

const reference = readFileSync("docs/quick-reference.md", "utf8");

describe("referenceForRole", () => {
  it("학생에게는 학생 장과 안 되는 것만 준다", () => {
    const text = referenceForRole("STUDENT", reference);
    expect(text).toContain("# AIPMS 빠른 참조");
    expect(text).toContain("## 학생");
    expect(text).toContain("## 안 되는 것");
    expect(text).not.toContain("## 교수");
    expect(text).not.toContain("## 관리자");
  });

  it("관리자 장은 하위 절까지 함께 준다", () => {
    const text = referenceForRole("ADMIN", reference);
    expect(text).toContain("### 프로그램 설정");
    expect(text).toContain("### 운영 관리");
    expect(text).not.toContain("## 학생");
  });

  it("자문위원 장을 찾는다", () => {
    expect(referenceForRole("ADVISOR", reference)).toContain("## 외부 자문위원");
  });
});
