import { ARTIFACT_MAX_BYTES } from "@/modules/file/domain/upload-policy";

export const BULK_UPLOAD_MAX_FILES = 20;
export const BULK_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
export const BULK_DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ".zip"] as const;
export const BULK_ACCEPT = [BULK_IMAGE_ACCEPT, ...BULK_DOCUMENT_EXTENSIONS].join(",");

export type BulkUploadItem = {
  /** 목록 안에서만 쓰는 열쇠. 같은 이름 파일이 둘이어도 겹치지 않는다. */
  key: string;
  kind: "IMAGE" | "DOCUMENT";
  title: string;
  file: File;
};

export type BulkUploadPlan = {
  items: BulkUploadItem[];
  rejected: Array<{ name: string; reason: string }>;
  /** 한 번에 받는 개수를 넘어 빠진 파일 수. */
  overflow: number;
};

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function extension(name: string): string {
  const match = name.toLowerCase().match(/\.[^./\\]+$/);
  return match ? match[0] : "";
}

// 휴대폰, 카카오톡, 화면 캡처가 붙이는 이름. 사진 제목으로는 뜻이 없다.
const MEANINGLESS_PHOTO_NAME = /^(?:img|image|photo|pxl|dsc|dcim|kakaotalk|whatsapp|screenshot|screen shot|capture|스크린샷|화면\s*캡처|사진|캡처)[\s_-]?|^[\d\s_.:-]+$|^[0-9a-f-]{16,}$/i;

function titleOf(name: string, kind: BulkUploadItem["kind"], photoNumber: number): string {
  const base = name.replace(/\.[^./\\]+$/, "").trim().slice(0, 200);
  if (kind === "IMAGE") return !base || MEANINGLESS_PHOTO_NAME.test(base) ? `사진 ${photoNumber}` : base;
  return base || "자료";
}

/**
 * 고른 파일을 올릴 줄로 나눈다. 사진은 갤러리, 문서는 자료로 간다.
 * 사진 크기는 올리기 전에 줄이므로 여기서 막지 않는다. 줄인 뒤의 한도는 올릴 때 검사한다.
 */
/** photoStart: 이미 목록에 있는 사진 수. 자동 제목 "사진 n" 이 이어지게 한다. */
export function planBulkUpload(files: readonly File[], startKey = 0, photoStart = 0): BulkUploadPlan {
  const items: BulkUploadItem[] = [];
  const rejected: BulkUploadPlan["rejected"] = [];
  let overflow = 0;
  files.forEach((file, index) => {
    const isImage = IMAGE_TYPES.has(file.type);
    const isDocument = !isImage && (BULK_DOCUMENT_EXTENSIONS as readonly string[]).includes(extension(file.name));
    if (!isImage && !isDocument) {
      rejected.push({ name: file.name, reason: "업로드할 수 없는 파일 형식입니다." });
      return;
    }
    if (isDocument && file.size > ARTIFACT_MAX_BYTES) {
      rejected.push({ name: file.name, reason: "100MB 를 넘는 문서는 올릴 수 없습니다." });
      return;
    }
    if (items.length >= BULK_UPLOAD_MAX_FILES) {
      overflow += 1;
      return;
    }
    const kind = isImage ? "IMAGE" : "DOCUMENT";
    const photoNumber = items.filter((item) => item.kind === "IMAGE").length + photoStart + 1;
    items.push({ key: `f${startKey + index}`, kind, title: titleOf(file.name, kind, photoNumber), file });
  });
  return { items, rejected, overflow };
}

/** 대표 이미지 기본값. 비어 있으면 첫 사진, 이미 있으면 바꾸지 않는다(null). */
export function defaultThumbnailKey(items: readonly BulkUploadItem[], hasThumbnail: boolean): string | null {
  if (hasThumbnail) return null;
  return items.find(({ kind }) => kind === "IMAGE")?.key ?? null;
}
