import { randomUUID } from "node:crypto";

import type { AnnouncementDraft } from "@/modules/ai-access/application/mcp-admin";

const TTL_MS = 30 * 60_000;
// shortcut: 서버 메모리에 30분만 둔다. 운영이 서버 한 대라 충분하다. 여러 대로 늘리면 DB 표로 옮긴다.
type SavedDraft = AnnouncementDraft & { ownerId: string; expiresAt: number };
// API 경로와 화면이 이 모듈을 따로 읽어도 같은 저장소를 보도록 globalThis 에 둔다.
const store = globalThis as typeof globalThis & { aipmsAnnouncementDrafts?: Map<string, SavedDraft> };
const drafts = (store.aipmsAnnouncementDrafts ??= new Map<string, SavedDraft>());

export function saveAnnouncementDraft(ownerId: string, draft: AnnouncementDraft, now = Date.now()) {
  for (const [id, saved] of drafts) if (saved.expiresAt <= now) drafts.delete(id);
  const id = randomUUID();
  drafts.set(id, { ...draft, ownerId, expiresAt: now + TTL_MS });
  return id;
}

/** 초안을 맡긴 사람만 꺼낸다. 다른 사람이 링크를 열면 빈 작성 화면이 된다. */
export function findAnnouncementDraft(id: string | undefined, ownerId: string, now = Date.now()): AnnouncementDraft | null {
  const saved = id ? drafts.get(id) : undefined;
  if (!saved || saved.ownerId !== ownerId || saved.expiresAt <= now) return null;
  return { title: saved.title, content: saved.content, target: saved.target };
}
