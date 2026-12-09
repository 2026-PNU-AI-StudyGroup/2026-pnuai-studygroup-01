/** AI 도구마다 AIPMS MCP 를 붙이는 명령. 내 계정 화면과 설치 안내 페이지가 같이 쓴다. */
export function mcpSetups(mcpUrl: string) {
  return [
    { name: "Claude Code", text: `claude mcp add --transport http aipms ${mcpUrl}` },
    { name: "Codex", text: `codex mcp add aipms --url ${mcpUrl}` },
    { name: "설정 파일(JSON)", text: JSON.stringify({ mcpServers: { aipms: { url: mcpUrl } } }, null, 2) },
  ];
}

export function claudeConnectorLink(mcpUrl: string) {
  return `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=AIPMS&connectorUrl=${encodeURIComponent(mcpUrl)}`;
}
