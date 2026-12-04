import sharp from "sharp";

import { detectRasterImageType, type RasterImageType } from "@/modules/file/domain/upload-policy";
import {
  readmeImageCandidates,
  readmeIntro,
  readmeYoutubeUrl,
  isAllowedGithubAssetUrl,
  pickTitle,
  readmeTitleAndSummary,
  type GithubRepo,
} from "@/modules/github-readme/domain/readme";

export type ReadmePreview = {
  title: string;
  summary: string;
  imageUrls: string[];
  /** 상세 화면 소개 후보(마크다운). 개발자용 안내 전까지. */
  intro: string;
  youtubeUrl: string | null;
};
export type ReadmeFailure = "NOT_FOUND" | "NO_README" | "UNAVAILABLE" | "GITHUB_LIMIT";
export type ReadmeResult = { ok: true; preview: ReadmePreview } | { ok: false; reason: ReadmeFailure };

export const GITHUB_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 8_000;
const README_MAX_CHARS = 200_000;
const MAX_REDIRECTS = 3;

/** 읽지 않을 응답 본문을 닫아 연결을 돌려준다. */
async function discard(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

type ClientOptions = { fetch?: typeof fetch; token?: string };
type ReadmeOptions = ClientOptions & { /** 고를 그림 후보 수. 대표 이미지는 3장, 한 번에 가져오기는 갤러리까지 10장. */ imageLimit?: number };

function headers(accept: string, token?: string): Record<string, string> {
  return {
    Accept: accept,
    "User-Agent": "pnu-aipms",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/** 공개 repository의 README 를 읽어 카드 후보를 만든다. 비로그인 한도는 서버 IP 당 시간당 60회다. */
export async function fetchGithubReadme(repo: GithubRepo, options: ReadmeOptions = {}): Promise<ReadmeResult> {
  let result = await fetchReadmeOnce(repo, options);
  // 개인 토큰을 막아 둔 조직의 공개 repository 는 토큰을 붙이면 403 이고 빼면 열린다.
  if (options.token && "denied" in result) result = await fetchReadmeOnce(repo, { ...options, token: undefined });
  return result.ok ? result : { ok: false, reason: result.reason };
}

type ReadmeAttempt = ReadmeResult | { ok: false; reason: ReadmeFailure; denied: true };

function isDenied(status: number) {
  return status === 401 || status === 403;
}

// shortcut: 서버 메모리에 둔다. 운영이 컨테이너 한 대라 충분하다.
let githubLimitResetAt: number | null = null;

/** GitHub 요청 한도가 다시 차기까지 남은 분. 모르면 한도 창 크기인 60분. */
export function githubLimitWaitMinutes(now = Date.now()): number {
  if (githubLimitResetAt === null) return 60;
  return Math.max(1, Math.ceil((githubLimitResetAt - now) / 60_000));
}

/** 실패 응답을 사유로 바꾼다. 한도를 다 썼으면 다시 차는 시각을 적어 둔다. */
function failureOf(response: Response): ReadmeAttempt {
  const limited = response.status === 429 || (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0");
  if (limited) {
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    githubLimitResetAt = Number.isFinite(reset) && reset > 0 ? reset * 1000 : Date.now() + 60 * 60_000;
  }
  const reason: ReadmeFailure = limited ? "GITHUB_LIMIT" : "UNAVAILABLE";
  // 토큰 한도가 찼거나 토큰이 막힌 403 은 토큰 없이 한 번 더 시도할 수 있다.
  return isDenied(response.status) ? { ok: false, reason, denied: true } : { ok: false, reason };
}

async function fetchReadmeOnce(repo: GithubRepo, options: ReadmeOptions): Promise<ReadmeAttempt> {
  const request = options.fetch ?? fetch;
  const base = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`;
  try {
    const repoResponse = await request(base, {
      headers: headers("application/vnd.github+json", options.token),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (repoResponse.status === 404) {
      await discard(repoResponse);
      return { ok: false, reason: "NOT_FOUND" };
    }
    if (!repoResponse.ok) {
      await discard(repoResponse);
      return failureOf(repoResponse);
    }
    const meta = (await repoResponse.json()) as { default_branch?: string; description?: string | null; name?: string };

    const readmeResponse = await request(`${base}/readme`, {
      headers: headers("application/vnd.github.raw", options.token),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (readmeResponse.status === 404) {
      await discard(readmeResponse);
      return { ok: false, reason: "NO_README" };
    }
    if (!readmeResponse.ok) {
      await discard(readmeResponse);
      return failureOf(readmeResponse);
    }
    const markdown = (await readmeResponse.text()).slice(0, README_MAX_CHARS);

    const { title, summary } = readmeTitleAndSummary(markdown);
    return {
      ok: true,
      preview: {
        title: pickTitle({ readmeTitle: title, description: meta.description ?? null, repoName: meta.name ?? repo.repo }).slice(0, 200),
        summary,
        imageUrls: readmeImageCandidates(markdown, { ...repo, branch: meta.default_branch ?? "main" }, options.imageLimit ?? 3),
        intro: readmeIntro(markdown, { ...repo, branch: meta.default_branch ?? "main" }),
        youtubeUrl: readmeYoutubeUrl(markdown),
      },
    };
  } catch {
    return { ok: false, reason: "UNAVAILABLE" };
  }
}

async function readCapped(body: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

const SVG_MIN_WIDTH = 300;
const SVG_MIN_HEIGHT = 100;
const SVG_OUTPUT_MAX_WIDTH = 1600;

function looksLikeSvg(bytes: Uint8Array): boolean {
  return /<svg[\s>]/i.test(new TextDecoder().decode(bytes.subarray(0, 2048)));
}

/**
 * README 맨 위 배너는 SVG 인 경우가 많다. SVG 는 스크립트를 품을 수 있어 그대로 두지 않고 PNG 로 그려 저장한다.
 * 아이콘 크기의 작은 SVG 는 사진으로 쓸 수 없어 버린다.
 */
async function rasterizeSvg(bytes: Uint8Array): Promise<{ bytes: Uint8Array; contentType: RasterImageType } | null> {
  try {
    const image = sharp(Buffer.from(bytes), { density: 144, limitInputPixels: 40_000_000 });
    const { width = 0, height = 0 } = await image.metadata();
    if (width < SVG_MIN_WIDTH || height < SVG_MIN_HEIGHT) return null;
    const png = await image.resize({ width: SVG_OUTPUT_MAX_WIDTH, withoutEnlargement: true }).png().toBuffer();
    return { bytes: new Uint8Array(png), contentType: "image/png" };
  } catch {
    return null;
  }
}

/**
 * README 그림을 받는다. 리다이렉트는 손으로 따라가며 매번 허용 주소를 다시 본다.
 * 형식은 앞 바이트로 판단한다(PNG, JPEG, WebP). SVG 는 PNG 로 그려서 돌려준다.
 */
export async function downloadGithubImage(
  url: string,
  options: ClientOptions = {},
): Promise<{ bytes: Uint8Array; contentType: RasterImageType } | null> {
  const request = options.fetch ?? fetch;
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!isAllowedGithubAssetUrl(current)) return null;
      const response = await request(current, {
        redirect: "manual",
        headers: { "User-Agent": "pnu-aipms" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status >= 300 && response.status < 400) {
        await discard(response);
        const location = response.headers.get("location");
        if (!location) return null;
        current = new URL(location, current).toString();
        continue;
      }
      if (!response.ok || !response.body) {
        await discard(response);
        return null;
      }
      if (Number(response.headers.get("content-length") ?? 0) > GITHUB_IMAGE_MAX_BYTES) {
        await discard(response);
        return null;
      }
      const bytes = await readCapped(response.body, GITHUB_IMAGE_MAX_BYTES);
      if (!bytes) return null;
      const contentType = detectRasterImageType(bytes);
      if (contentType) return { bytes, contentType };
      return looksLikeSvg(bytes) ? await rasterizeSvg(bytes) : null;
    }
    return null;
  } catch {
    return null;
  }
}
