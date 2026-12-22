import Link from "next/link";
import type { ReactNode } from "react";

import { EditInPlace } from "@/app/_components/edit-in-place";
import { inactiveSegmentClass, ViewSwitch } from "@/app/_components/view-switch";
import { ArtifactManagementForm } from "@/app/projects/[projectId]/_components/artifact-management-form";
import { ArtifactRegistrationForm } from "@/app/projects/[projectId]/_components/artifact-registration-form";
import { GithubDisconnectForm } from "@/app/projects/[projectId]/_components/github-disconnect-form";
import { GithubShowcaseImport } from "@/app/projects/[projectId]/_components/github-showcase-import";
import { ServiceLinkCard } from "@/app/projects/[projectId]/_components/service-link-card";
import { ShowcaseIntroEditor } from "@/app/projects/[projectId]/_components/showcase-intro-editor";
import { ShowcaseManager } from "@/app/projects/[projectId]/_components/showcase-manager";
import { ShowcaseVideoCard } from "@/app/projects/[projectId]/_components/showcase-video-card";
import type { ShowcaseEditContext } from "@/app/projects/[projectId]/_lib/showcase-edit-context";
import { UiText } from "@/modules/translation/ui/i18n-provider";

type Props = { context: ShowcaseEditContext };

/**
 * 공개 화면의 [방문자 화면 | 편집] 전환. 같은 주소에서 ?edit=1 만 붙였다 뗀다.
 * 아무것도 안 올린 팀은 처음 올리기(결과물 탭)로 보낸다. 처음에 한 번에 잘 올리는 것이 중요해서다.
 */
export function ShowcaseViewSwitch({ topicId, mode, firstUpload }: { topicId: string; mode: "visitor" | "edit"; firstUpload: boolean }) {
  const visitorHref = `/topics/${topicId}?view=public`;
  const editHref = firstUpload ? `/projects/${topicId}/artifacts` : `${visitorHref}&edit=1`;
  return mode === "edit"
    ? <ViewSwitch active="edit" other={<Link href={visitorHref} className={inactiveSegmentClass}><UiText>{"방문자 화면"}</UiText></Link>} />
    : <ViewSwitch active="visitor" other={<Link href={editHref} className={inactiveSegmentClass}><UiText>{"편집"}</UiText></Link>} />;
}

/** 편집 모드에서만 보이는 빈 자리. 방문자에게는 아무것도 그리지 않는 덩어리를 채우게 한다. */
export function EmptySlot({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-dashed border-[var(--line-strong)] px-4 py-3 text-[0.8125rem] text-[var(--muted)]">
      <span><UiText>{"비어 있음"}</UiText></span>
      {children}
    </div>
  );
}

/** 이미 보이는 단추나 그림 모서리에 연필을 겹친다. */
export function WithBadge({ children, pencil }: { children: ReactNode; pencil: ReactNode }) {
  return <span className="relative inline-flex">{children}<span className="absolute right-0 top-0 z-10 -translate-y-1/2 translate-x-1/2">{pencil}</span></span>;
}

const imagesVersion = (context: ShowcaseEditContext) => [context.thumbnailPath ?? "", ...context.showcaseImages.map(({ id }) => id)].join(":");

export function ThumbnailEdit({ context }: Props) {
  return (
    <EditInPlace badge label="대표 이미지 고치기" version={imagesVersion(context)}>
      <ShowcaseManager key={imagesVersion(context)} teamId={context.teamId} thumbnailPath={context.thumbnailPath ?? undefined} githubUrl={context.githubUrl} images={context.showcaseImages} />
    </EditInPlace>
  );
}

export function ServiceLinkEdit({ context }: Props) {
  return (
    <EditInPlace badge={Boolean(context.serviceUrl)} label="서비스 링크 고치기" version={context.serviceUrl ?? ""} text={context.serviceUrl ? undefined : "서비스 링크 추가"}>
      <ServiceLinkCard teamId={context.teamId} serviceUrl={context.serviceUrl} canManage />
    </EditInPlace>
  );
}

export function GithubEdit({ context }: Props) {
  return (
    <EditInPlace badge={Boolean(context.githubUrl)} label="GitHub 고치기" version={context.githubArtifactId ?? ""} text={context.githubUrl ? undefined : "GitHub 추가"}>
      {context.githubArtifactId && context.githubUrl
        ? <GithubDisconnectForm teamId={context.teamId} artifactId={context.githubArtifactId} url={context.githubUrl} />
        : null}
      <GithubShowcaseImport teamId={context.teamId} defaultRepoUrl={context.githubUrl} />
    </EditInPlace>
  );
}

export function MediaEdit({ context }: Props) {
  const video = context.showcaseVideo;
  return (
    <EditInPlace label="사진·영상 고치기" version={`${imagesVersion(context)}|${video?.externalUrl ?? ""}`}>
      <ShowcaseVideoCard teamId={context.teamId} video={video ? { id: video.id, title: video.title, externalUrl: video.externalUrl ?? undefined } : undefined} canManage />
      <ShowcaseManager key={imagesVersion(context)} teamId={context.teamId} thumbnailPath={context.thumbnailPath ?? undefined} githubUrl={context.githubUrl} images={context.showcaseImages} />
    </EditInPlace>
  );
}

export function IntroEdit({ context }: Props) {
  return (
    <EditInPlace label="소개 글 고치기" version={context.intro}>
      <ShowcaseIntroEditor teamId={context.teamId} intro={context.intro} canManage />
    </EditInPlace>
  );
}

export function ArtifactAddEdit({ context }: Props) {
  return (
    <EditInPlace label="자료 추가" version={context.artifacts.map(({ id }) => id).join(":")} text="자료 추가">
      <ArtifactRegistrationForm teamId={context.teamId} />
    </EditInPlace>
  );
}

/** 자료 줄 오른쪽 '수정'. 결과물 탭과 같은 부품이고, 영상 줄은 고칠 부품이 없어 비워 둔다. */
export function artifactRowAction(context: ShowcaseEditContext, artifactId: string): ReactNode {
  const artifact = context.artifacts.find(({ id }) => id === artifactId);
  if (!artifact || artifact.type === "PRESENTATION_VIDEO") return null;
  return <ArtifactManagementForm teamId={context.teamId} artifact={{ id: artifact.id, type: artifact.type, title: artifact.title, fileId: artifact.fileId ?? undefined }} />;
}
