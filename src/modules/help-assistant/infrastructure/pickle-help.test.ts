import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { fetchWithConnectRetry, referenceForRole } from "@/modules/help-assistant/infrastructure/pickle-help";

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

  it("관리자는 관리자, 교수, 학생 장을 모두 받는다", () => {
    const text = referenceForRole("ADMIN", reference);
    expect(text).toContain("### 프로그램 설정");
    expect(text).toContain("### 운영 관리");
    expect(text).toContain("## 교수");
    expect(text).toContain("## 학생");
    expect(text).not.toContain("## 외부 심사위원");
  });

  it("교수는 교수와 학생 장을 받는다", () => {
    const text = referenceForRole("PROFESSOR", reference);
    expect(text).toContain("## 교수");
    expect(text).toContain("## 학생");
    expect(text).not.toContain("## 관리자");
  });

  it("교수 권한 관리자는 교수 장도 받는다", () => {
    const text = referenceForRole("ADMIN", reference, true);
    expect(text).toContain("## 관리자");
    expect(text).toContain("## 교수");
    expect(text).toContain("### 관리자 AI로 하기");
    expect(text).not.toContain("### 교수 AI로 하기");
    expect(text).toContain("| 지원서 선정 |");
  });

  it("외부 심사위원 장을 찾는다", () => {
    expect(referenceForRole("ADVISOR", reference)).toContain("## 외부 심사위원");
  });
});

describe("fetchWithConnectRetry", () => {
  it("연결 실패는 다시 시도해 성공한 응답을 돌려준다", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(new Response("ok"));
    const response = await fetchWithConnectRetry("https://example.test", {}, 3, fetcher);
    expect(await response.text()).toBe("ok");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("세 번 모두 실패하면 마지막 오류를 던진다", async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchWithConnectRetry("https://example.test", {}, 3, fetcher)).rejects.toThrow("fetch failed");
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("응답을 받았으면 상태가 나빠도 다시 부르지 않는다", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("busy", { status: 429 }));
    expect((await fetchWithConnectRetry("https://example.test", {}, 3, fetcher)).status).toBe(429);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
