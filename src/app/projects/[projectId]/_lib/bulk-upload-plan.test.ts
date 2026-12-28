import { describe, expect, it } from "vitest";

import { BULK_UPLOAD_MAX_FILES, defaultThumbnailKey, planBulkUpload } from "@/app/projects/[projectId]/_lib/bulk-upload-plan";

const file = (name: string, type: string, size = 1000) => new File([new Uint8Array(size)], name, { type });

describe("planBulkUpload", () => {
  it("사진은 갤러리, 문서는 자료로 나누고 제목은 확장자를 뺀 파일 이름이다", () => {
    const plan = planBulkUpload([file("메인 화면.png", "image/png"), file("최종 발표.pdf", "application/pdf")]);
    expect(plan.items.map(({ kind, title }) => [kind, title])).toEqual([["IMAGE", "메인 화면"], ["DOCUMENT", "최종 발표"]]);
    expect(plan.rejected).toEqual([]);
  });

  it("문서는 확장자로도 알아본다", () => {
    const plan = planBulkUpload([file("slides.pptx", ""), file("report.hwp", "")]);
    expect(plan.items.map(({ kind }) => kind)).toEqual(["DOCUMENT"]);
    expect(plan.rejected).toEqual([{ name: "report.hwp", reason: "업로드할 수 없는 파일 형식입니다." }]);
  });

  it("문서는 100MB 를 넘으면 받지 않는다", () => {
    const plan = planBulkUpload([file("big.zip", "application/zip", 100 * 1024 * 1024 + 1)]);
    expect(plan.items).toEqual([]);
    expect(plan.rejected[0]?.reason).toBe("100MB 를 넘는 문서는 올릴 수 없습니다.");
  });

  it(`한 번에 ${BULK_UPLOAD_MAX_FILES}개까지만 받는다`, () => {
    const files = Array.from({ length: BULK_UPLOAD_MAX_FILES + 2 }, (_, index) => file(`${index}.jpg`, "image/jpeg"));
    const plan = planBulkUpload(files);
    expect(plan.items).toHaveLength(BULK_UPLOAD_MAX_FILES);
    expect(plan.overflow).toBe(2);
  });

  it("제목이 비면 사진은 사진 n, 문서는 자료다", () => {
    const plan = planBulkUpload([file(".png", "image/png"), file(".pdf", "application/pdf")]);
    expect(plan.items.map(({ title }) => title)).toEqual(["사진 1", "자료"]);
  });

  it("휴대폰, 카카오톡, 캡처 이름의 사진은 사진 n 으로 이어 붙인다", () => {
    const plan = planBulkUpload([
      file("KakaoTalk_20261130_01.jpg", "image/jpeg"),
      file("IMG_4821.png", "image/png"),
      file("스크린샷 2026-11-30 오후 3.12.05.png", "image/png"),
      file("메인 화면.png", "image/png"),
    ], 0, 2);
    expect(plan.items.map(({ title }) => title)).toEqual(["사진 3", "사진 4", "사진 5", "메인 화면"]);
  });
});

describe("defaultThumbnailKey", () => {
  const plan = planBulkUpload([file("a.pdf", "application/pdf"), file("b.png", "image/png"), file("c.png", "image/png")]);

  it("대표 이미지가 비어 있으면 첫 사진이다", () => {
    expect(defaultThumbnailKey(plan.items, false)).toBe(plan.items[1]!.key);
  });

  it("대표 이미지가 있으면 바꾸지 않는다", () => {
    expect(defaultThumbnailKey(plan.items, true)).toBeNull();
  });
});
