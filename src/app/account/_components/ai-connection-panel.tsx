"use client";

import { useActionState, useState } from "react";

import { disconnectAiAppAction, type AiConnectionActionState } from "@/app/account/_actions/ai-connection-actions";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";

type Connection = { clientId: string; clientName: string | null; connectedAt: Date };

export function AiConnectionPanel({ mcpUrl, accessibleProjectCount, connections }: {
  mcpUrl: string;
  accessibleProjectCount: number;
  connections: Connection[];
}) {
  const claudeLink = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=AIPMS&connectorUrl=${encodeURIComponent(mcpUrl)}`;
  const setups = [
    { name: "Codex", text: `codex mcp add aipms --url ${mcpUrl}` },
    { name: "Claude Code", text: `claude mcp add --transport http aipms ${mcpUrl}` },
    { name: "설정 파일(JSON)", text: JSON.stringify({ mcpServers: { aipms: { url: mcpUrl } } }, null, 2) },
  ];

  return (
    <div className="divide-y divide-[var(--line)] text-sm">
      <div className="px-5 py-4">
        <p className="text-[var(--ink)]">
          <UiText>{accessibleProjectCount > 0
            ? `AI 연결이 켜진 내 프로젝트가 ${accessibleProjectCount}개 있습니다.`
            : "아직 AI 연결이 켜진 내 프로젝트가 없습니다. 프로그램 관리자가 켜면 AI 도구에서 보입니다."}</UiText>
        </p>
        <a href={claudeLink} target="_blank" rel="noreferrer" className="button-primary button-compact mt-3">
          <UiText>{"Claude에 연결"}</UiText>
        </a>
        <p className="mt-2 text-[0.8125rem] text-[var(--muted)]"><UiText>{"Claude 앱과 claude.ai 는 위 버튼으로 커넥터 창을 열고 연결을 누르면 됩니다."}</UiText></p>
      </div>
      {setups.map((setup) => <CopyRow key={setup.name} name={setup.name} text={setup.text} />)}
      <div className="px-5 py-4">
        <p className="text-[0.8125rem] text-[var(--muted)]">
          <UiText>{"명령을 넣은 뒤 처음 쓸 때 부산대 로그인 창이 뜹니다. 로그인하고 허용을 누르세요. Codex 앱은 새 대화창을 열어야 연결이 잡힙니다."}</UiText>
        </p>
      </div>
      <div className="px-5 py-4">
        <h3 className="font-semibold text-[var(--ink)]"><UiText>{"연결된 앱"}</UiText></h3>
        {connections.length === 0 ? (
          <p className="mt-1 text-[var(--muted)]"><UiText>{"연결된 앱이 없습니다."}</UiText></p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--line)]">
            {connections.map((connection) => <ConnectionRow key={connection.clientId} connection={connection} />)}
          </ul>
        )}
      </div>
    </div>
  );
}

function CopyRow({ name, text }: { name: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-2 px-5 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
      <span className="pt-1.5 text-[var(--muted)]"><UiText>{name}</UiText></span>
      <pre className="min-w-0 overflow-x-auto rounded-[var(--radius-control)] bg-[var(--workspace)] px-3 py-1.5 font-mono text-[0.8125rem] text-[var(--ink)]">{text}</pre>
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

function ConnectionRow({ connection }: { connection: Connection }) {
  const [state, action, pending] = useActionState<AiConnectionActionState, FormData>(disconnectAiAppAction, { status: "idle", message: "" });
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div className="min-w-0">
        <p className="break-all text-[var(--ink)]">{connection.clientName ?? connection.clientId}</p>
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"연결한 날"}</UiText> <UiDate value={connection.connectedAt} /></p>
        {state.message ? <p role={state.status === "error" ? "alert" : "status"} className="text-[0.8125rem] text-[var(--muted)]"><UiText>{state.message}</UiText></p> : null}
      </div>
      <form action={action}>
        <input type="hidden" name="clientId" value={connection.clientId} />
        <button type="submit" disabled={pending} className="button-secondary button-compact"><UiText>{"끊기"}</UiText></button>
      </form>
    </li>
  );
}
