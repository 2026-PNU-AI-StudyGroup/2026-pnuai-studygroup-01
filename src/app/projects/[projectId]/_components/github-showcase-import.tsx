"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import {
  applyGithubShowcaseAction,
  previewGithubShowcaseAction,
  type GithubShowcaseApplyState,
} from "@/app/projects/[projectId]/_actions/github-showcase-actions";
import { registerArtifactAction } from "@/app/projects/[projectId]/_actions/team-report-actions";
import { FormSection, rowActionClass } from "@/app/projects/[projectId]/_components/workspace-page-header";
import { setPendingShowcaseSave } from "@/app/projects/[projectId]/_lib/pending-showcase-save";
import type { GithubShowcasePreview } from "@/modules/github-readme/infrastructure/github-showcase-import";
import { SHOWCASE_INTRO_MAX_LENGTH } from "@/modules/report/domain/report-policy";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { renderMarkdown } from "@/shared/ui/render-markdown";
import { ChoiceCard, Textarea, TextInput } from "@/shared/ui/form-system";

type Selection = {
  useIntro: boolean;
  intro: string;
  thumbnailUrl: string | null;
  gallery: string[];
  useVideo: boolean;
  addSourceCode: boolean;
};

/** 미리 보기의 기본 선택. 비어 있는 칸만 채우고, 이미 있는 대표 이미지와 영상은 그대로 둔다. */
export function defaultSelection(preview: GithubShowcasePreview): Selection {
  return {
    useIntro: preview.intro.length > 0,
    intro: preview.intro,
    thumbnailUrl: preview.hasThumbnail ? null : preview.imageUrls[0] ?? null,
    gallery: preview.imageUrls,
    useVideo: Boolean(preview.youtubeUrl) && !preview.hasVideo,
    addSourceCode: !preview.hasSourceCode,
  };
}

/**
 * GitHub README 에서 한 번에 가져오기. 학생은 README 만 잘 쓰고 여기서 링크를 넣어 확인하고 저장한다.
 * 소개 글, 대표 이미지, 갤러리, 시연 영상, 소스 코드 링크를 README 에서 채운다.
 * variant "start" 는 결과물이 빈 팀의 시작 단계다. README 가 없으면 repository 링크만 저장하고 넘어가게 하고,
 * onSkip 이 있으면 repository 없는 팀이 편집 화면으로 가는 "repository가 없어요" 단추를 둔다.
 */
export function GithubShowcaseImport({ teamId, defaultRepoUrl, variant = "reload", onSkip }: {
  teamId: string;
  defaultRepoUrl?: string;
  variant?: "start" | "reload";
  onSkip?: () => void;
}) {
  const start = variant === "start";
  const router = useRouter();
  const titleId = useId();
  const [repoUrl, setRepoUrl] = useState(defaultRepoUrl ?? "");
  const [preview, setPreview] = useState<GithubShowcasePreview | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [result, setResult] = useState<GithubShowcaseApplyState | null>(null);
  const [error, setError] = useState("");
  // 링크만 저장할 수 있게 된 사유와 그때 확인한 주소. 주소를 고치면 지운다.
  const [linkOnly, setLinkOnly] = useState<{ reason: "NO_README" | "NOT_FOUND" | "GITHUB_LIMIT"; message: string; repoUrl: string } | null>(null);
  const [pending, startTransition] = useTransition();
  // README 원문은 HTML 이 섞여 있어 처음에는 그려진 모양으로 보인다.
  const [introPreview, setIntroPreview] = useState(true);

  function load() {
    setError("");
    setResult(null);
    setLinkOnly(null);
    startTransition(async () => {
      const state = await previewGithubShowcaseAction(teamId, repoUrl);
      if (state.status === "error") {
        setPreview(null);
        setSelection(null);
        if (start && state.reason) setLinkOnly({ reason: state.reason, message: state.message, repoUrl: repoUrl.trim() });
        else setError(state.message);
        return;
      }
      setPreview(state.preview);
      setSelection(defaultSelection(state.preview));
    });
  }

  async function apply(): Promise<GithubShowcaseApplyState> {
    if (!preview || !selection) return { status: "success", message: "" };
    const state = await applyGithubShowcaseAction({
      teamId,
      repoUrl: preview.repoUrl,
      intro: selection.useIntro ? selection.intro : null,
      // 주소 대신 README 그림 목록의 순번을 보낸다. 서버가 README 를 다시 읽어 주소를 찾는다.
      thumbnailIndex: selection.thumbnailUrl === null ? null : preview.imageUrls.indexOf(selection.thumbnailUrl),
      galleryIndexes: preview.imageUrls.flatMap((url, index) => (selection.gallery.includes(url) ? [index] : [])),
      useVideo: selection.useVideo && Boolean(preview.youtubeUrl),
      addSourceCode: selection.addSourceCode,
    });
    setResult(state);
    if (state.status === "success") {
      setPreview(null);
      setSelection(null);
    }
    return state;
  }

  // 불러온 뒤 아직 저장하지 않았으면 위 "방문자 화면" 단추가 함께 저장한다.
  useEffect(() => {
    if (!preview || !selection) return;
    setPendingShowcaseSave(apply);
    return () => setPendingShowcaseSave(null);
  });

  function save() {
    setError("");
    startTransition(async () => {
      if ((await apply()).status === "success") router.refresh();
    });
  }

  // README 없는 repository는 링크만 소스 코드 결과물로 남긴다. 결과물이 생기면 새로 고침 뒤 편집 화면이 된다.
  function saveLinkOnly() {
    if (!linkOnly) return;
    setError("");
    startTransition(async () => {
      const data = new FormData();
      data.set("teamId", teamId);
      data.set("type", "SOURCE_CODE");
      data.set("title", "소스 코드");
      data.set("externalUrl", linkOnly.repoUrl);
      const state = await registerArtifactAction(data);
      if (state.status === "error") {
        setError(state.message);
        return;
      }
      router.refresh();
    });
  }

  const update = (patch: Partial<Selection>) => setSelection((current) => (current ? { ...current, ...patch } : current));
  const toggleGallery = (url: string) => update({
    gallery: selection?.gallery.includes(url) ? selection.gallery.filter((item) => item !== url) : [...(selection?.gallery ?? []), url],
  });
  const nothingChosen = selection
    ? !selection.useIntro && selection.thumbnailUrl === null && selection.gallery.length === 0 && !selection.useVideo && !selection.addSourceCode
    : true;

  return (
    <FormSection
      id={titleId}
      title={<UiText>{start ? "프로젝트 결과물 올리기" : "GitHub README 에서 가져오기"}</UiText>}
      description={<UiText>{start ? "README 에서 소개, 사진, 영상을 채웁니다. README 가 없어도 됩니다." : "README 를 양식대로 쓰고 repository 주소를 넣으면 소개 글, 사진, 영상을 한 번에 채웁니다."}</UiText>}
      bodyClassName="space-y-4 px-5 py-4"
      // 양식대로 쓰면 소개, 그림, 영상이 더 잘 채워진다. 교수님이 따로 나눠 주지 않아도 여기서 받는다.
      aside={<a href="/templates/README.md" download="README.md" className={rowActionClass}><UiText>{"README 양식 받기"}</UiText></a>}
    >
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          type="url"
          value={repoUrl}
          placeholder="https://github.com/아이디/repository"
          aria-label="GitHub repository 주소"
          disabled={pending}
          onChange={(event) => { setRepoUrl(event.target.value); setLinkOnly(null); }}
          // 주소를 붙여 넣고 Enter 를 누르는 학생이 많다. 폼으로 감싸지 않은 칸이라 직접 받는다.
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!pending && repoUrl.trim()) load();
          }}
          className="min-w-0 flex-1"
        />
        <button type="button" className="button-secondary button-compact min-h-10 px-4 font-medium" disabled={pending || !repoUrl.trim()} onClick={load}>
          <UiText>{pending && !preview ? "읽는 중" : preview ? "다시 읽기" : start ? "불러오기" : "가져오기"}</UiText>
        </button>
      </div>
      {onSkip && !preview ? (
        <div className="flex justify-end">
          <button type="button" className="button-quiet button-compact min-h-8 px-3 text-[0.8125rem] font-medium" disabled={pending} onClick={onSkip}>
            <UiText>{"repository가 없어요"}</UiText>
          </button>
        </div>
      ) : null}
      {linkOnly ? (
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-[var(--line)] px-4 py-3">
          <p className="min-w-0 flex-1 text-[0.8125rem] text-[var(--ink)]"><UiText>{linkOnly.reason === "GITHUB_LIMIT" ? linkOnly.message : linkOnly.reason === "NO_README" ? "README 가 없습니다. repository 링크만 저장하고 직접 채울 수 있습니다." : "repository를 읽지 못했습니다. 비공개 repository라면 링크만 저장하고 직접 채울 수 있습니다."}</UiText></p>
          <button type="button" className="button-primary button-compact min-h-8 px-3 font-medium" disabled={pending} onClick={saveLinkOnly}>
            <UiText>{pending ? "저장 중" : "링크 저장하고 계속"}</UiText>
          </button>
        </div>
      ) : null}

      {error ? <p role="alert" className="text-[0.8125rem] font-medium text-[var(--danger)]"><UiText>{error}</UiText></p> : null}
      {result ? (
        <p role={result.status === "error" ? "alert" : "status"} className={`text-[0.8125rem] font-medium ${result.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
          <UiText>{result.message}</UiText>
        </p>
      ) : null}

      {preview && selection ? (
        <div className="grid gap-5 border-t border-[var(--line)] pt-4">
          <div className="grid gap-2">
            <ChoiceCard type="checkbox" variant="inline" checked={selection.useIntro} disabled={pending || !preview.intro} onChange={() => update({ useIntro: !selection.useIntro })} label="소개 글 채우기" description={preview.intro ? "지금 소개 글을 README 내용으로 바꿉니다. 저장 전에 고칠 수 있습니다." : "README 에서 소개 부분을 찾지 못했습니다."} />
            {selection.useIntro ? (
              <>
                {introPreview ? (
                  <div className="space-y-3 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 text-sm leading-6 text-[var(--ink)]">
                    {renderMarkdown(selection.intro, { allowHtml: true })}
                  </div>
                ) : (
                  <Textarea value={selection.intro} rows={8} maxLength={SHOWCASE_INTRO_MAX_LENGTH} disabled={pending} aria-label="가져올 소개 글" onChange={(event) => update({ intro: event.target.value })} />
                )}
                {selection.intro.trim() ? (
                  <button type="button" className={`${rowActionClass} justify-self-end`} onClick={() => setIntroPreview((current) => !current)}>
                    <UiText>{introPreview ? "직접 고치기" : "미리보기"}</UiText>
                  </button>
                ) : null}
              </>
            ) : null}
          </div>

          {preview.imageUrls.length ? (
            <div className="grid gap-2">
              <p className="text-[0.8125rem] font-medium text-[var(--ink)]"><UiText>{`README 사진 ${preview.imageUrls.length}장`}</UiText></p>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {preview.imageUrls.map((url, index) => (
                  <li key={url} className="grid gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] p-2">
                    <div className="relative aspect-video overflow-hidden rounded bg-[var(--surface-subtle)]">
                      <Image src={url} alt={`README 사진 ${index + 1}`} fill unoptimized sizes="(min-width: 640px) 14rem, 45vw" className="object-cover" />
                    </div>
                    <ChoiceCard type="checkbox" variant="inline" density="compact" checked={selection.gallery.includes(url)} disabled={pending} onChange={() => toggleGallery(url)} label="갤러리에 넣기" />
                    <ChoiceCard variant="inline" density="compact" name={`${titleId}-thumbnail`} checked={selection.thumbnailUrl === url} disabled={pending} onChange={() => update({ thumbnailUrl: url })} label="대표 이미지" />
                  </li>
                ))}
              </ul>
              <ChoiceCard variant="inline" density="compact" name={`${titleId}-thumbnail`} checked={selection.thumbnailUrl === null} disabled={pending} onChange={() => update({ thumbnailUrl: null })} label={preview.hasThumbnail ? "대표 이미지 바꾸지 않음" : "대표 이미지 두지 않음"} />
            </div>
          ) : (
            <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"README 에서 쓸 수 있는 사진을 찾지 못했습니다. 사진은 아래에서 직접 올려 주세요."}</UiText></p>
          )}

          <div className="grid gap-1.5">
            {preview.youtubeUrl ? (
              <ChoiceCard type="checkbox" variant="inline" checked={selection.useVideo} disabled={pending} onChange={() => update({ useVideo: !selection.useVideo })} label="시연 영상 등록" description={preview.hasVideo ? `이미 있는 영상을 바꿉니다. ${preview.youtubeUrl}` : preview.youtubeUrl} />
            ) : (
              <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"README 에서 유튜브 링크를 찾지 못했습니다."}</UiText></p>
            )}
            {preview.hasSourceCode ? null : (
              <ChoiceCard type="checkbox" variant="inline" checked={selection.addSourceCode} disabled={pending} onChange={() => update({ addSourceCode: !selection.addSourceCode })} label="소스 코드 링크 등록" description={preview.repoUrl} />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="button-primary button-compact min-h-8 px-3 font-medium" disabled={pending || nothingChosen} onClick={save}>
              <UiText>{pending ? "저장 중" : "저장"}</UiText>
            </button>
            <button type="button" className="button-quiet button-compact min-h-8 px-3 font-medium" disabled={pending} onClick={() => { setPreview(null); setSelection(null); }}>
              <UiText>{"취소"}</UiText>
            </button>
          </div>
        </div>
      ) : null}
    </FormSection>
  );
}
