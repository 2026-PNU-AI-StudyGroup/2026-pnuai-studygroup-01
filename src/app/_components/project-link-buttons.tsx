import type { resolveShowcaseRepository } from "@/modules/team/domain/showcase-repository";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { GithubIcon } from "@/shared/ui/github-icon";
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

/**
 * 저장소로 보내는 첫 손잡이.
 *
 * 심사는 리드미를 읽고 이뤄지는데 저장소 링크가 사진과 소개 아래에 묻혀 있어 거기까지
 * 닿지 못한다는 이야기를 들었다. 프로젝트 머리의 버튼 자리에 두어 스크롤 없이 보이게 한다.
 */
export function ProjectRepositoryCallout({ repository, primary = false }: {
  repository: NonNullable<ReturnType<typeof resolveShowcaseRepository>>;
  /** 지원처럼 더 앞선 할 일이 없을 때만 채운 버튼으로 둔다. */
  primary?: boolean;
}) {
  return (
    <a
      href={repository.url}
      target="_blank"
      rel="noreferrer"
      title={`${repository.owner}/${repository.repo}`}
      className={`${primary ? "button-primary" : "button-secondary"} button-compact gap-1.5`}
    >
      <GithubIcon className="size-4 shrink-0" />
      <UiText>{"GitHub 바로가기"}</UiText>
      <span className="sr-only"> <UiText>{"새 창"}</UiText></span>
    </a>
  );
}
