"use client";

import { useState } from "react";

import { UiText } from "@/modules/translation/ui/i18n-provider";

export function CopyRow({ name, text }: { name: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-2 px-5 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
      <span className="pt-1.5 text-[var(--muted)]"><UiText>{name}</UiText></span>
      <pre className="min-w-0 overflow-x-auto whitespace-pre-wrap [overflow-wrap:anywhere] [word-break:keep-all] rounded-[var(--radius-control)] bg-[var(--workspace)] px-3 py-1.5 font-mono text-[0.8125rem] text-[var(--ink)]">{text}</pre>
      <button
        type="button"
        className="button-secondary button-compact"
        onClick={() => { void navigator.clipboard?.writeText(text).then(() => setCopied(true)); }}
      >
        <UiText>{copied ? "복사함" : "복사"}</UiText>
      </button>
    </div>
  );
}
