import { describe, expect, it } from "vitest";

import { announcementReturnHref } from "@/app/_lib/announcement-return-href";

describe("announcementReturnHref", () => {
  it("같은 사이트 경로는 그대로 둔다", () => {
    expect(announcementReturnHref("/teams?modal=create")).toBe("/teams?modal=create");
  });

  it("다른 사이트로 나가는 주소는 기본값으로 바꾼다", () => {
    for (const value of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "https://evil.example"]) {
      expect(announcementReturnHref(value)).toBe("/announcements");
    }
  });
});
