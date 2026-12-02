import { describe, expect, it } from "vitest";

import { isFirstUpload } from "@/app/projects/[projectId]/_lib/first-upload";

const empty = { isAdmin: false, canRegister: true, artifactCount: 0, showcaseIntro: null, thumbnailPath: null };

describe("결과물 처음 올리기 상태", () => {
  it("학생 팀이 아무것도 올리지 않았으면 처음이다", () => {
    expect(isFirstUpload(empty)).toBe(true);
    expect(isFirstUpload({ ...empty, showcaseIntro: "   " })).toBe(true);
  });

  it("관리자, 등록 불가, 무엇이든 하나 있으면 처음이 아니다", () => {
    expect(isFirstUpload({ ...empty, isAdmin: true })).toBe(false);
    expect(isFirstUpload({ ...empty, canRegister: false })).toBe(false);
    expect(isFirstUpload({ ...empty, artifactCount: 1 })).toBe(false);
    expect(isFirstUpload({ ...empty, showcaseIntro: "  소개 " })).toBe(false);
    expect(isFirstUpload({ ...empty, thumbnailPath: "x" })).toBe(false);
  });
});
