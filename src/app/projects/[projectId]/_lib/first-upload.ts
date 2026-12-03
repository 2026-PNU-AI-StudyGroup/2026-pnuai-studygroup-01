/**
 * 결과물 화면을 GitHub 링크 한 칸짜리 시작 단계로 보일지. 학생 팀이 아직 아무것도 올리지 않았을 때만이다.
 * 주제 설명 대체 글은 세지 않는다. 관리자는 끝난 행사를 옮겨 넣으므로 늘 편집 화면이다.
 */
export function isFirstUpload(input: {
  isAdmin: boolean;
  canRegister: boolean;
  artifactCount: number;
  showcaseIntro: string | null | undefined;
  thumbnailPath: string | null | undefined;
}): boolean {
  return !input.isAdmin && input.canRegister && input.artifactCount === 0 && !input.showcaseIntro?.trim() && !input.thumbnailPath;
}
