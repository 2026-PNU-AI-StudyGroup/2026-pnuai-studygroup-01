import { describe, expect, it } from "vitest";

import { safeNextPath } from "@/shared/navigation/safe-next-path";

describe("safeNextPath", () => {
  it("같은 사이트 경로는 그대로 돌려준다", () => {
    expect(safeNextPath("/projects/abc/reports?open=1")).toBe("/projects/abc/reports?open=1");
  });

  it("다른 사이트로 가는 값은 버린다", () => {
    for (const value of ["//evil.com", "/\\evil.com", "https://evil.com", "evil", "/a\\b", "/a\nb", undefined, 3]) {
      expect(safeNextPath(value)).toBeNull();
    }
  });
});
