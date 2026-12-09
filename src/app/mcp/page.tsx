import type { Metadata } from "next";

import { ScreenTitle } from "@/app/_components/screen-title";
import { claudeConnectorLink, mcpSetups } from "@/modules/ai-access/domain/mcp-setup";
import { CopyRow } from "@/modules/ai-access/ui/copy-row";
import { MCP_RESOURCE } from "@/modules/identity/infrastructure/auth";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { Brand } from "@/shared/ui/brand";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("AI 도구에 AIPMS 연결하기");
}

const PLUGIN_MARKETPLACE = "2026-PNU-AI-StudyGroup/aipms-mcp";
const section = "rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]";
const heading = "px-5 pt-4 text-[0.9375rem] font-semibold text-[var(--ink)]";

// 사람도 읽고, 학생이 "이 페이지 보고 설치해줘" 하면 AI 도구도 읽는다. 그래서 로그인 없이 열리고 명령을 글자 그대로 둔다.
export default function McpInstallPage() {
  const installPrompt = `${new URL("/mcp", MCP_RESOURCE).toString()} 보고 AIPMS MCP 설치해줘`;
  const setups = mcpSetups(MCP_RESOURCE);
  return (
    <div className="min-h-screen bg-[var(--workspace)] text-[var(--ink)]">
      <header className="border-b border-[var(--line)] bg-[var(--surface)] px-5 sm:px-8">
        <div className="mx-auto flex h-16 max-w-[50rem] items-center">
          <Brand href="/" />
        </div>
      </header>
      <main className="mx-auto grid max-w-[50rem] gap-5 px-5 pb-16 pt-8 text-sm sm:px-8">
        <ScreenTitle id="mcp-title" title={<UiText>{"AI 도구에 AIPMS 연결하기"}</UiText>} />
        <p className="-mt-2 leading-6 text-[var(--muted)]">
          <UiText>{"Claude, Codex 같은 AI 도구에 AIPMS 를 연결하면 \"내 프로젝트 마감 알려줘\", \"README 보고 소개 글 채워줘\"처럼 말로 프로젝트를 확인하고 채울 수 있습니다. 부산대 학생, 교수, 관리자 계정이 쓸 수 있고, 프로그램 관리자가 AI 연결을 켠 프로그램만 보입니다."}</UiText>
        </p>

        <section aria-labelledby="mcp-quick" className={section}>
          <h2 id="mcp-quick" className={heading}><UiText>{"가장 쉬운 방법"}</UiText></h2>
          <p className="px-5 pt-1 text-[var(--muted)]"><UiText>{"쓰고 있는 AI 도구에 아래 문장을 그대로 보내세요. 명령을 직접 실행할 수 있는 도구(Claude Code, Codex, Cursor 등)는 이 페이지를 읽고 알아서 설치합니다."}</UiText></p>
          <CopyRow name="AI 에게" text={installPrompt} />
        </section>

        <section aria-labelledby="mcp-tools" className={section}>
          <h2 id="mcp-tools" className={heading}><UiText>{"도구별 설치"}</UiText></h2>
          <div className="px-5 py-3">
            <a href={claudeConnectorLink(MCP_RESOURCE)} target="_blank" rel="noreferrer" className="button-primary button-compact">
              <UiText>{"Claude 앱에 연결"}</UiText>
            </a>
            <p className="mt-2 text-[0.8125rem] text-[var(--muted)]"><UiText>{"Claude 앱과 claude.ai 는 버튼을 누르고 커넥터 창에서 연결을 누르면 됩니다."}</UiText></p>
          </div>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {setups.map((setup) => <CopyRow key={setup.name} name={setup.name} text={setup.text} />)}
            <CopyRow name="Claude Code 플러그인" text={`claude plugin marketplace add ${PLUGIN_MARKETPLACE}\nclaude plugin install aipms@aipms`} />
            <CopyRow name="Codex 플러그인" text={`codex plugin marketplace add ${PLUGIN_MARKETPLACE}\ncodex plugin add aipms@aipms\ncodex mcp login aipms`} />
          </div>
          <p className="px-5 pb-4 pt-1 text-[0.8125rem] text-[var(--muted)]"><UiText>{"플러그인으로 설치하면 연결과 함께 AIPMS 쓰는 법이 들어갑니다. Codex 앱은 플러그인 화면에서 마켓플레이스를 더해도 됩니다. 설정 파일은 Cursor 처럼 mcpServers 를 쓰는 도구에 넣습니다."}</UiText></p>
        </section>

        <section aria-labelledby="mcp-after" className={section}>
          <h2 id="mcp-after" className={heading}><UiText>{"설치한 뒤"}</UiText></h2>
          <ol className="list-decimal space-y-1 px-5 pb-4 pl-10 pt-2 leading-6">
            <li><UiText>{"처음 쓸 때 부산대 Google 로그인 창이 뜹니다. Claude Code 는 /mcp 에서 aipms 를 고르고 Authenticate 를 누르세요."}</UiText></li>
            <li><UiText>{"\"AI 도구 연결을 허용할까요?\" 화면에서 허용을 누릅니다. 10분 안에 눌러야 합니다."}</UiText></li>
            <li><UiText>{"\"AIPMS 내 프로젝트 보여줘\"처럼 물어보세요."}</UiText></li>
          </ol>
          <p className="border-t border-[var(--line)] px-5 py-3 text-[0.8125rem] text-[var(--muted)]"><UiText>{"연결은 AIPMS 내 계정 > AI 연결에서 언제든 끊을 수 있습니다. 끊으면 바로 막힙니다."}</UiText></p>
        </section>

        <section aria-labelledby="mcp-agent" className={section}>
          <h2 id="mcp-agent" className={heading}><UiText>{"AI 도구가 읽는 설치 순서"}</UiText></h2>
          <ol className="list-decimal space-y-1 px-5 pb-4 pl-10 pt-2 leading-6">
            <li><UiText>{"Claude Code 라면 Claude Code 플러그인 명령 두 줄을 터미널에서 실행합니다. 연결과 AIPMS 쓰는 법이 함께 들어갑니다."}</UiText></li>
            <li><UiText>{"Codex 라면 Codex 플러그인 명령 세 줄을 터미널에서 실행합니다."}</UiText></li>
            <li><UiText>{"Claude 앱(claude.ai, 데스크톱)은 스스로 설치할 수 없습니다. 사용자에게 이 페이지의 Claude 앱에 연결 버튼을 누르라고 알려 주세요."}</UiText></li>
            <li><UiText>{"그 밖의 도구는 MCP 설정 파일의 mcpServers 에 설정 파일(JSON) 내용을 더합니다."}</UiText></li>
            <li><UiText>{"인증은 사용자가 브라우저에서 직접 합니다. 설치가 끝나면 사용자에게 로그인하고 허용을 누르라고 알려 주세요."}</UiText></li>
          </ol>
          <p className="border-t border-[var(--line)] px-5 py-3 font-mono text-[0.8125rem] text-[var(--muted)]">{`MCP URL: ${MCP_RESOURCE} (Streamable HTTP, OAuth)`}<br />{`Plugins: https://github.com/${PLUGIN_MARKETPLACE}`}</p>
        </section>
      </main>
    </div>
  );
}
