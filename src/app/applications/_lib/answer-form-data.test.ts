import { describe, expect, it } from "vitest";

import { readAnswers } from "@/app/applications/_lib/answer-form-data";

describe("readAnswers", () => {
  it("여러 줄 글의 \\r\\n 을 \\n 으로 맞추고 기타 직접 입력을 붙인다", () => {
    const form = new FormData();
    form.set("a:summary", "첫 줄\r\n둘째 줄");
    form.append("a:type", "웹");
    form.append("a:type", "__other__");
    form.set("o:type", " 키오스크 ");
    const answers = readAnswers(form, [
      { id: "summary", label: "요약", type: "LONG_TEXT", scope: "TEAM", required: true, maxLength: 1000 },
      { id: "type", label: "형태", type: "MULTI_CHOICE", scope: "TEAM", required: true, options: ["웹"], allowOther: true },
    ]);
    expect(answers).toEqual({ summary: "첫 줄\n둘째 줄", type: ["웹", "기타:키오스크"] });
  });
});
