import { UiText } from "@/modules/translation/ui/i18n-provider";
import { ExternalLinkIcon } from "@/shared/ui/workspace-icons";

/** 학생이 배포한 서비스로 바로 가는 버튼. 프로젝트 머리 맨 앞에 둔다. */
export function ServiceLinkButton({ url, primary = true }: { url: string; primary?: boolean }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" title={url} className={`${primary ? "button-primary" : "button-secondary"} button-compact gap-1.5`}>
      <ExternalLinkIcon className="size-4 shrink-0" />
      <UiText>{"서비스 바로가기"}</UiText>
      <span className="sr-only"> <UiText>{"새 창"}</UiText></span>
    </a>
  );
}
