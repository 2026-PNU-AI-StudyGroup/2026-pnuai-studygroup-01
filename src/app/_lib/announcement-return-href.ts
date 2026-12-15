import { safeNextPath } from "@/shared/navigation/safe-next-path";

/** 같은 사이트 안의 경로만 받는다. 탭 같은 제어 문자는 브라우저가 지워 "//다른사이트" 가 되므로 함께 막는다. */
export function announcementReturnHref(value: unknown, fallback = "/announcements"): string {
  return safeNextPath(value) ?? fallback;
}
