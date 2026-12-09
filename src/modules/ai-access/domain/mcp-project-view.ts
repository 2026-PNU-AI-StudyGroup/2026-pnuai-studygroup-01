// MCP 도구가 AI 에게 돌려주는 프로젝트 모습. 웹 화면의 결과물, 보고서 탭과 같은 내용을 글자로 담는다.

export type McpProjectRecord = {
  projectId: string;
  teamId: string;
  title: string;
  description: string;
  programId: string;
  programName: string;
  executionStartsAt: Date;
  executionEndsAt: Date;
  serviceUrl: string | null;
  thumbnailPath: string | null;
  showcaseIntro: string | null;
  artifacts: Array<{ id: string; type: string; title: string; externalUrl: string | null; fileId: string | null }>;
  reports: Array<{
    id: string;
    title: string;
    dueAt: Date;
    required: boolean;
    submissionEnabled: boolean;
    submittedVersions: number;
    feedbackCount: number;
  }>;
  advisorFeedbackCount: number;
};

export type ShowcaseField = "intro" | "thumbnail" | "githubUrl" | "videoUrl" | "serviceUrl";

export function missingShowcaseFields(record: McpProjectRecord): ShowcaseField[] {
  const has = (type: string) => record.artifacts.some((artifact) => artifact.type === type);
  const missing: ShowcaseField[] = [];
  if (!record.showcaseIntro?.trim()) missing.push("intro");
  if (!record.thumbnailPath) missing.push("thumbnail");
  if (!has("SOURCE_CODE")) missing.push("githubUrl");
  if (!has("PRESENTATION_VIDEO")) missing.push("videoUrl");
  if (!record.serviceUrl) missing.push("serviceUrl");
  return missing;
}

/** 아직 안 낸, 마감이 지나지 않은 보고서. 마감이 가까운 순. */
export function upcomingReports(record: McpProjectRecord, now: Date) {
  return record.reports
    .filter((report) => report.submissionEnabled && report.submittedVersions === 0 && report.dueAt >= now)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .map((report) => ({ reportId: report.id, title: report.title, dueAt: report.dueAt.toISOString(), required: report.required }));
}

export function summarizeProject(record: McpProjectRecord, now: Date, baseUrl: string) {
  return {
    projectId: record.projectId,
    title: record.title,
    program: record.programName,
    url: `${baseUrl}/projects/${record.projectId}`,
    missingShowcaseFields: missingShowcaseFields(record),
    upcomingReports: upcomingReports(record, now),
    feedbackCount: record.advisorFeedbackCount + record.reports.reduce((sum, report) => sum + report.feedbackCount, 0),
  };
}

export function describeProject(record: McpProjectRecord, now: Date, baseUrl: string) {
  return {
    ...summarizeProject(record, now, baseUrl),
    description: record.description,
    executionPeriod: { startsAt: record.executionStartsAt.toISOString(), endsAt: record.executionEndsAt.toISOString() },
    showcase: {
      intro: record.showcaseIntro ?? "",
      serviceUrl: record.serviceUrl,
      hasThumbnail: Boolean(record.thumbnailPath),
      artifacts: record.artifacts.map(({ type, title, externalUrl, fileId }) => ({ type, title, externalUrl, fileId })),
    },
    reports: record.reports.map((report) => ({
      reportId: report.id,
      title: report.title,
      dueAt: report.dueAt.toISOString(),
      required: report.required,
      submissionEnabled: report.submissionEnabled,
      submitted: report.submittedVersions > 0,
      feedbackCount: report.feedbackCount,
    })),
    rules: {
      intro: "마크다운, 50,000자까지",
      serviceUrl: "http:// 또는 https:// 주소",
      videoUrl: "YouTube 주소",
      githubUrl: "https://github.com/아이디/저장소",
      thumbnail: "JPG, PNG, WebP, 20MB까지",
      editableWhen: "수행 기간 안에서 팀원만",
      files: "fileId 가 있는 결과물은 get_download_link 로 받는다",
    },
  };
}
