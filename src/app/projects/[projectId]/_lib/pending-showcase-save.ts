import type { GithubShowcaseApplyState } from "@/app/projects/[projectId]/_actions/github-showcase-actions";

type PendingSave = () => Promise<GithubShowcaseApplyState>;

// 불러온 README 를 아직 저장하지 않았을 때 그 저장 함수. "저장하고 방문자 화면 보기" 가 함께 저장한다.
let pending: PendingSave | null = null;

export function setPendingShowcaseSave(save: PendingSave | null) {
  pending = save;
}

export function pendingShowcaseSave(): PendingSave | null {
  return pending;
}
